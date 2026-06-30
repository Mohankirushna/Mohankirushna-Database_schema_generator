// Provider dispatcher — now uses the backend proxy so keys stay server-side.
// Falls back to the offline engine if the server AI route is unreachable.

import { GENERATE_SYSTEM, EDIT_SYSTEM, extractJSON } from './prompts.js';
import { parsePromptToIR, offlineEdit } from './offline.js';
import { normalizeIR } from '../state.js';

const SETTINGS_KEY = 'db-architect:provider:v1';
const API = '/api/ai';

export const PROVIDERS = {
  offline:   { label: 'Offline demo',           needsKey: false, defaultModel: 'rule-based',    defaultUrl: '' },
  ollama:    { label: 'Ollama (local)',          needsKey: false, defaultModel: 'llama3.2:3b', defaultUrl: 'http://localhost:11434' },
  anthropic: { label: 'Anthropic (Claude)',      needsKey: true,  defaultModel: 'claude-opus-4-8', defaultUrl: 'https://api.anthropic.com' },
  openai:    { label: 'OpenAI / compatible',     needsKey: true,  defaultModel: 'gpt-4o-mini',   defaultUrl: 'https://api.openai.com/v1' },
};

const DEFAULT_SETTINGS = { provider: 'offline', baseUrl: '', model: '', apiKey: '' };

class ProviderManager {
  constructor() {
    this.settings     = { ...DEFAULT_SETTINGS };
    this.lastError    = null;
    this.usedFallback = false;
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch {}
  }

  save(partial) {
    this.settings = { ...this.settings, ...partial };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
  }

  current() { return this.settings.provider; }

  effective() {
    const p = PROVIDERS[this.settings.provider] || PROVIDERS.offline;
    return {
      provider: this.settings.provider,
      baseUrl: this.settings.baseUrl || p.defaultUrl,
      model: this.settings.model || p.defaultModel,
      // API keys now go to the server — we still pass them so server can forward them
      apiKey: this.settings.apiKey,
    };
  }

  async ping() {
    if (this.current() === 'offline') return true;
    try {
      const e = this.effective();
      const res = await fetch(`${API}/ping?provider=${e.provider}&baseUrl=${encodeURIComponent(e.baseUrl)}`);
      return res.ok && (await res.json()).ok;
    } catch { return false; }
  }

  // NL → IR via server proxy; falls back to offline parser.
  async generate(prompt) {
    this.lastError = null; this.usedFallback = false;
    if (this.current() === 'offline') return normalizeIR(parsePromptToIR(prompt));
    try {
      const res = await fetch(`${API}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, provider: this.effective() }),
      });
      const data = await res.json();
      if (!res.ok || data.fallback) { this.lastError = data.error; this.usedFallback = true; return normalizeIR(parsePromptToIR(prompt)); }
      return normalizeIR(data.ir);
    } catch (err) {
      this.lastError = err.message; this.usedFallback = true;
      return normalizeIR(parsePromptToIR(prompt));
    }
  }

  // Edit IR via server proxy; falls back to offline edit.
  async edit(currentIR, instruction) {
    this.lastError = null; this.usedFallback = false;
    if (this.current() === 'offline') {
      const r = offlineEdit(currentIR, instruction);
      if (r.action === 'edit') r.ir = normalizeIR(r.ir);
      return r;
    }
    try {
      const res = await fetch(`${API}/edit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentIR, instruction, provider: this.effective() }),
      });
      const data = await res.json();
      if (!res.ok || data.fallback) {
        this.lastError = data.error; this.usedFallback = true;
        const r = offlineEdit(currentIR, instruction);
        if (r.action === 'edit') r.ir = normalizeIR(r.ir);
        return r;
      }
      const parsed = data.result;
      if (parsed?.action === 'edit' && parsed.ir) parsed.ir = normalizeIR(parsed.ir);
      return parsed;
    } catch (err) {
      this.lastError = err.message; this.usedFallback = true;
      const r = offlineEdit(currentIR, instruction);
      if (r.action === 'edit') r.ir = normalizeIR(r.ir);
      return r;
    }
  }
}

export const providers = new ProviderManager();
