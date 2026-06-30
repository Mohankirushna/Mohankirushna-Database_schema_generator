// AI proxy: keeps API keys server-side.
// POST /api/ai/generate   — NL → IR
// POST /api/ai/edit       — IR + instruction → {action, ir?} | {action, text}
// GET  /api/ai/ping       — check provider reachability

import { Router } from 'express';
import { GENERATE_SYSTEM, EDIT_SYSTEM, extractJSON } from '../prompts.js';
import { buildIR, parseTableList, extractNamedEntities } from '../schema-builder.js';
import { classifyDomain } from '../domains.js';

const router = Router();

// Derive a readable schema name from the prompt.
function schemaNameFor(prompt, domain) {
  const m = /\b(hospital|clinic|library|school|class|university|college|restaurant|cafe|hotel|e-?commerce|shop|store|blog|saas|task|project|crm|booking|airline|bank|gym|fitness|real\s?estate|event|hr|payroll)\b/i.exec(prompt);
  if (m) return m[1].replace(/[-\s]/g, '').toLowerCase() + '_db';
  return (domain || 'app') + '_db';
}

// Build a schema from the prompt WITHOUT any AI call — instant.
// Combines semantic domain classification + explicitly-named entities.
function buildFromPrompt(prompt) {
  const domain = classifyDomain(prompt);          // { domain, tables, score } | null
  const named  = extractNamedEntities(prompt);    // user-mentioned table types
  let tables = [];
  if (domain) tables = [...domain.tables];
  // merge in anything the user explicitly named that isn't already there
  for (const n of named) if (!tables.includes(n)) tables.push(n);
  return {
    domain: domain?.domain || null,
    ir: tables.length ? buildIR(tables, schemaNameFor(prompt, domain?.domain)) : null,
  };
}

// ── Ollama helper: streaming, with think:false (harmless on non-reasoning models) ─
async function ollamaFetch(baseUrl, model, messages, timeoutMs) {
  const url = (baseUrl || 'http://localhost:11434') + '/api/chat';
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        model: model || 'llama3.2:3b',
        stream: true,
        think: false,                 // top-level: disable qwen3 thinking phase
        options: { temperature: 0.1 },
        messages,
      }),
    });
    if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let content = '', buf = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n'); buf = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        try { const o = JSON.parse(line); if (o.message?.content) content += o.message.content; }
        catch { /* skip */ }
      }
    }
    return content;
  } finally {
    clearTimeout(t);
  }
}

// ── Ollama generate: classifier-seeded enhancement ────────────────────────────
// 1. Build a guaranteed base schema from the semantic classifier + named entities
// 2. Ask the local model to suggest additional tables (streams, ~3-6s on llama3.2:3b)
// 3. Merge AI additions into the base → richer schema
// If the model is slow/unavailable the base alone is already a complete schema.
async function ollamaGenerate(settings, prompt, base) {
  const { baseUrl, model } = settings;
  const mdl = model || 'llama3.2:3b';
  const baseTables = base?.ir ? base.ir.tables.map(t => t.id) : [];

  const raw = await ollamaFetch(baseUrl, mdl, [
    {
      role: 'system',
      content:
        'You design database schemas. Given an app idea, reply with ONLY a comma-separated ' +
        'list of lowercase table names (snake_case). No prose, no numbers, no markdown.',
    },
    {
      role: 'user',
      content: baseTables.length
        ? `App: ${prompt}\nI already have these tables: ${baseTables.join(',')}\n` +
          `List the COMPLETE set including any important missing tables (comma-separated):`
        : `App: ${prompt}\nList all database tables needed (comma-separated):`,
    },
  ], 60_000);

  const aiNames = parseTableList(raw);
  // Merge base (guaranteed) + AI suggestions
  const merged = [...new Set([...baseTables, ...aiNames])].filter(Boolean);
  if (merged.length === 0) throw new Error('Could not determine tables');

  const domain = base?.domain;
  // generous:true → infer owner/lookup links so novel AI tables don't float unconnected
  return buildIR(merged, schemaNameFor(prompt, domain), { generous: true });
}

// ── Cloud provider call (Anthropic / OpenAI) ──────────────────────────────────
async function callCloud(settings, system, user) {
  const { provider, baseUrl, model, apiKey } = settings;

  if (provider === 'anthropic') {
    const res = await fetch((baseUrl || 'https://api.anthropic.com') + '/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: model || 'claude-opus-4-8', max_tokens: 4096, system, messages: [{ role: 'user', content: user }] }),
    });
    if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
    const d = await res.json();
    return (d.content || []).map(b => b.text || '').join('');
  }

  if (provider === 'openai') {
    const res = await fetch((baseUrl || 'https://api.openai.com/v1') + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
      body: JSON.stringify({ model: model || 'gpt-4o-mini', temperature: 0.2, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
    });
    if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
    return (await res.json()).choices?.[0]?.message?.content || '';
  }

  throw new Error(`Unknown provider: ${provider}`);
}

// ── Routes ────────────────────────────────────────────────────────────────────

// POST /api/ai/generate
router.post('/generate', async (req, res) => {
  const { prompt, provider } = req.body;
  if (!prompt) return res.status(400).json({ error: 'prompt required' });
  try {
    if (provider?.provider === 'ollama') {
      // Instant base schema from the semantic classifier + named entities
      const base = buildFromPrompt(prompt);

      // If the classifier confidently understood the domain, return INSTANTLY.
      // No point waiting on the model when we already have a complete, correct schema.
      if (base.ir && base.ir.tables.length >= 3) {
        return res.json({ ir: base.ir, fallback: false, source: 'classifier' });
      }

      // Novel/unknown domain → let the model genuinely reason about it.
      // Fall back to whatever base we have if it fails.
      try {
        const ir = await ollamaGenerate(provider, prompt, base);
        return res.json({ ir, fallback: false, source: 'ollama' });
      } catch (ollamaErr) {
        console.log('[Ollama failed for novel domain]', ollamaErr.message);
        if (base.ir) return res.json({ ir: base.ir, fallback: false, source: 'classifier' });
        throw ollamaErr;
      }
    }
    // Cloud providers: full IR JSON generation
    const raw = await callCloud(provider, GENERATE_SYSTEM, prompt);
    const ir = extractJSON(raw);
    res.json({ ir, fallback: false, source: 'cloud' });
  } catch (err) {
    console.error('[AI generate error]', err.name, err.message);
    res.status(502).json({ error: err.message, fallback: true });
  }
});

// POST /api/ai/edit
router.post('/edit', async (req, res) => {
  const { currentIR, instruction, provider } = req.body;
  if (!instruction) return res.status(400).json({ error: 'instruction required' });
  try {
    let raw;
    if (provider?.provider === 'ollama') {
      raw = await ollamaFetch(
        provider.baseUrl, provider.model || 'llama3.2:3b',
        [{ role: 'system', content: EDIT_SYSTEM },
         { role: 'user', content: `Current schema:\n${JSON.stringify(currentIR)}\n\nInstruction: ${instruction}` }],
        120_000,
      );
    } else {
      raw = await callCloud(provider, EDIT_SYSTEM, `Current schema IR:\n${JSON.stringify(currentIR)}\n\nInstruction: ${instruction}`);
    }
    const parsed = extractJSON(raw);
    res.json({ result: parsed, fallback: false });
  } catch (err) {
    console.error('[AI edit error]', err.name, err.message);
    res.status(502).json({ error: err.message, fallback: true });
  }
});

// GET /api/ai/ping
router.get('/ping', async (req, res) => {
  const provider = req.query.provider || 'ollama';
  const baseUrl  = req.query.baseUrl || 'http://localhost:11434';
  try {
    if (provider === 'ollama') {
      const r = await fetch(baseUrl + '/api/tags');
      return res.json({ ok: r.ok });
    }
    res.json({ ok: false, note: 'ping not supported for this provider' });
  } catch {
    res.json({ ok: false });
  }
});

export default router;
