// Provider settings modal: choose provider, base URL, model, API key; shows a status pill.

import { providers, PROVIDERS } from '../ai/provider.js';

let elModal, elBody, elPill, onChange;

export function initSettings({ modal, body, pill, openBtn, closeOnBackdrop, onChange: cb }) {
  elModal = modal; elBody = body; elPill = pill; onChange = cb;
  openBtn.addEventListener('click', open);
  if (closeOnBackdrop) elModal.addEventListener('click', (e) => { if (e.target === elModal) close(); });
  updatePill();
}

function open() {
  const s = providers.settings;
  const provOpts = Object.entries(PROVIDERS).map(([k, v]) =>
    `<option value="${k}" ${k === s.provider ? 'selected' : ''}>${v.label}</option>`).join('');
  const meta = PROVIDERS[s.provider];
  elBody.innerHTML = `
    <h3>AI Provider</h3>
    <p class="modal-note">Default is the offline demo engine. Switch to Ollama (local) or add your own API.
       Keys are stored in your browser — for local/personal use only.</p>
    <label class="field"><span>Provider</span>
      <select id="set-provider">${provOpts}</select></label>
    <label class="field"><span>Base URL</span>
      <input id="set-url" placeholder="${meta.defaultUrl || '(not needed)'}" value="${esc(s.baseUrl)}"/></label>
    <label class="field"><span>Model</span>
      <input id="set-model" placeholder="${meta.defaultModel}" value="${esc(s.model)}"/></label>
    <label class="field" id="key-field"><span>API Key</span>
      <input id="set-key" type="password" placeholder="${meta.needsKey ? 'required' : '(not needed)'}" value="${esc(s.apiKey)}"/></label>
    <div class="modal-actions">
      <button class="btn-ghost" id="set-test">Test connection</button>
      <button class="btn-ghost" id="set-cancel">Cancel</button>
      <button class="btn-primary" id="set-save">Save</button>
    </div>
    <div id="set-status" class="set-status"></div>`;
  elModal.classList.add('open');

  const provSel = elBody.querySelector('#set-provider');
  const urlInp = elBody.querySelector('#set-url');
  const modelInp = elBody.querySelector('#set-model');
  provSel.onchange = () => {
    const m = PROVIDERS[provSel.value];
    urlInp.placeholder = m.defaultUrl || '(not needed)';
    modelInp.placeholder = m.defaultModel;
    elBody.querySelector('#key-field').style.opacity = m.needsKey ? '1' : '.5';
  };
  elBody.querySelector('#set-cancel').onclick = close;
  elBody.querySelector('#set-save').onclick = () => {
    providers.save({
      provider: provSel.value,
      baseUrl: urlInp.value.trim(),
      model: modelInp.value.trim(),
      apiKey: elBody.querySelector('#set-key').value.trim(),
    });
    updatePill();
    onChange && onChange();
    close();
  };
  elBody.querySelector('#set-test').onclick = async () => {
    const st = elBody.querySelector('#set-status');
    st.textContent = 'Testing…';
    providers.save({
      provider: provSel.value, baseUrl: urlInp.value.trim(),
      model: modelInp.value.trim(), apiKey: elBody.querySelector('#set-key').value.trim(),
    });
    const ok = await providers.ping();
    st.textContent = ok ? '✓ Reachable' : '✕ Not reachable — will fall back to offline engine';
    st.className = 'set-status ' + (ok ? 'ok' : 'bad');
    updatePill();
  };
}

function close() { elModal.classList.remove('open'); }

export async function updatePill() {
  if (!elPill) return;
  const p = PROVIDERS[providers.current()];
  elPill.textContent = p ? p.label : 'offline';
  elPill.className = 'pill ' + (providers.current() === 'offline' ? 'pill-demo' : 'pill-live');
  if (providers.current() !== 'offline') {
    const ok = await providers.ping();
    elPill.textContent = p.label + (ok ? ' · connected' : ' · offline fallback');
    elPill.className = 'pill ' + (ok ? 'pill-live' : 'pill-demo');
  }
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, (m) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
}
