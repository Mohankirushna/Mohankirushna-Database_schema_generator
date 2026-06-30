// Bootstrap — wires all UI modules together.

import { store } from './state.js';
import { SAMPLES, EXAMPLE_PROMPTS } from './samples.js';
import { providers } from './ai/provider.js';
import { initCanvas, clearSelection } from './ui/canvas.js';
import { initTabs, toast } from './ui/tabs.js';
import { initChat } from './ui/chat.js';
import { initSettings, updatePill } from './ui/settings.js';
import { initWarnings, confirmDeleteTable, confirmDeleteColumn } from './ui/warnings.js';
import { initProjects } from './ui/projects.js';
import { initLinter } from './ui/linter.js';
import { initUpload } from './ui/upload.js';
import { initSimulator } from './ui/simulator.js';
import { allFiles } from './generators/index.js';

const $ = id => document.getElementById(id);

async function boot() {
  store.load();

  // ── Canvas + inspector ──────────────────────────────────────────────────
  initCanvas({
    canvas: $('canvas'),
    svg: $('rel-svg'),
    inspector: $('inspector'),
    hooks: {
      async requestDeleteTable(id) {
        const ok = await confirmDeleteTable(id);
        if (!ok) return;
        store.commit(ir => {
          ir.tables = ir.tables.filter(t => t.id !== id);
          ir.relationships = ir.relationships.filter(r =>
            r.from.split('.')[0] !== id && r.to.split('.')[0] !== id);
        }, { delete: 'table' });
        if (store.selected === id) clearSelection();
        toast(`Deleted "${id}"`);
      },
      async requestDeleteColumn(tableId, i) {
        const t = store.getTable(tableId);
        const col = t.columns[i];
        const ok = await confirmDeleteColumn(tableId, col.name, !!col.fk);
        if (!ok) return;
        store.commit(ir => {
          const tb = ir.tables.find(x => x.id === tableId);
          const removed = tb.columns.splice(i, 1)[0];
          if (removed.fk) ir.relationships = ir.relationships.filter(r => r.from !== `${tableId}.${removed.name}`);
        }, { delete: 'column' });
      },
    },
  });

  initTabs({ tabsBar: $('tabs-bar'), tabBody: $('tab-body') });
  initChat({ log: $('chat-log'), input: $('chat-input'), send: $('chat-send') });
  initWarnings({ modal: $('warn-modal'), body: $('warn-body') });
  initSettings({
    modal: $('settings-modal'), body: $('settings-body'), pill: $('provider-pill'),
    openBtn: $('btn-settings'), closeOnBackdrop: true, onChange: () => updatePill(),
  });

  initProjects({
    panel: $('projects-panel'), list: $('proj-list'),
    nameInput: $('proj-name'), saveBtn: $('btn-save-project'), newBtn: $('btn-new-project'),
  });

  initLinter({ panel: $('lint-panel'), badge: $('lint-badge') });

  initUpload({ dropZone: $('upload-zone'), fileInput: $('upload-file') });

  initSimulator({ container: $('sim-panel') });

  // deselect on canvas background click
  $('canvas-wrap').addEventListener('click', () => clearSelection());

  // ── Prompt bar ────────────────────────────────────────────────────────────
  const promptInput = $('prompt-input');
  const runPrompt = async () => {
    const text = promptInput.value.trim();
    if (!text) return;
    const usingAI = providers.current() !== 'offline';
    setBusy(true, usingAI);
    try {
      store.snapshot('before prompt');
      const ir = await providers.generate(text);
      store.replaceIR(ir, { source: 'prompt' });
      if (providers.usedFallback) {
        const reason = providers.lastError ? ` — ${providers.lastError}` : '';
        toast(`AI unavailable${reason}. Used offline engine.`, 4000);
      } else {
        toast('Schema generated ✓');
      }
    } catch (e) { toast('Error: ' + e.message, 4000); }
    finally { setBusy(false); }
  };
  $('btn-generate').addEventListener('click', runPrompt);
  promptInput.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) runPrompt(); });

  // example chips
  const chips = $('example-chips');
  EXAMPLE_PROMPTS.forEach(p => {
    const c = document.createElement('button');
    c.className = 'chip';
    c.textContent = p.length > 52 ? p.slice(0, 50) + '…' : p;
    c.title = p;
    c.onclick = () => { promptInput.value = p; runPrompt(); };
    chips.appendChild(c);
  });

  // ── Toolbar ───────────────────────────────────────────────────────────────
  $('btn-undo').addEventListener('click', () => store.undo());
  $('btn-redo').addEventListener('click', () => store.redo());
  $('btn-snapshot').addEventListener('click', () => { store.snapshot(); toast('Snapshot saved'); });
  $('btn-reset').addEventListener('click', () => { if (confirm('Reset to sample e-commerce schema?')) { store.reset(); clearSelection(); } });
  $('sample-select').addEventListener('change', e => {
    const s = SAMPLES[e.target.value];
    if (s) { store.snapshot('before sample'); store.replaceIR(JSON.parse(JSON.stringify(s)), { sample: true }); }
    e.target.value = '';
  });

  // Export all as zip (using native API, no dependency)
  $('btn-export-zip').addEventListener('click', exportZip);

  // toggle sidebar panels
  $('btn-projects').addEventListener('click', () => togglePanel('projects-sidebar'));
  $('btn-linter').addEventListener('click', () => togglePanel('lint-sidebar'));
  $('btn-upload').addEventListener('click', () => togglePanel('upload-sidebar'));

  // keep toolbar buttons synced
  store.subscribe(() => {
    $('btn-undo').disabled = !store.canUndo();
    $('btn-redo').disabled = !store.canRedo();
    $('stat-tables').textContent = store.getIR().tables.length;
    $('stat-rels').textContent   = store.getIR().relationships.length;
  });

  store.emit({ init: true });
  updatePill();
  checkServerHealth();
}

function togglePanel(id) {
  const el = $(id);
  if (!el) return;
  el.classList.toggle('open');
}

let _busyToastTimer = null;
function setBusy(b, isAI = false) {
  const el = $('btn-generate');
  el.disabled = b;
  if (!b) {
    el.textContent = 'Generate';
    clearTimeout(_busyToastTimer);
    return;
  }
  el.textContent = isAI ? 'Generating with AI…' : 'Generating…';
  if (isAI) {
    // Show persistent notice — local Ollama models can take 2-3 minutes
    toast('Asking AI to design your schema… Local Ollama may take 1–3 min. Please wait.', 200000);
  }
}

async function checkServerHealth() {
  try {
    const res = await fetch('/api/health');
    if (res.ok) toast('Server connected ✓', 1200);
  } catch { /* server offline — offline mode works fine */ }
}

async function exportZip() {
  // Build a simple concatenated archive as a single tar-like text bundle.
  // For a real zip we'd use a library; this creates a .txt "bundle" with file boundaries.
  const files = allFiles(store.getIR());
  const name  = store.ir.name || 'schema';
  const parts = Object.entries(files).map(([fname, content]) =>
    `${'='.repeat(60)}\n${fname}\n${'='.repeat(60)}\n${content}`
  );
  const bundle = parts.join('\n\n');
  const blob   = new Blob([bundle], { type: 'text/plain' });
  const a      = document.createElement('a');
  a.href       = URL.createObjectURL(blob);
  a.download   = `${name}-schemas.txt`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast('All schemas exported');
}

document.addEventListener('DOMContentLoaded', boot);
