// Output panel: one tab per generator + a Migration tab + a Versions tab.
// Re-renders whenever the store changes so SQL/ORM stay synced with the diagram.

import { store } from '../state.js';
import { GENERATORS, generateAll } from '../generators/index.js';
import { diff, formatMigration } from '../generators/migrations.js';

let elTabsBar, elTabBody, elDialectSel;
let active = 'postgres';
let migrationDialect = 'postgres';

export function initTabs({ tabsBar, tabBody }) {
  elTabsBar = tabsBar;
  elTabBody = tabBody;
  renderTabsBar();
  store.subscribe(() => renderBody());
  renderBody();
}

function renderTabsBar() {
  const items = GENERATORS.map((g) =>
    `<button class="tab ${g.id === active ? 'active' : ''}" data-id="${g.id}">${g.label}</button>`).join('');
  elTabsBar.innerHTML = items +
    `<button class="tab ${active === 'migration' ? 'active' : ''}" data-id="migration">Migration</button>` +
    `<button class="tab ${active === 'versions' ? 'active' : ''}" data-id="versions">Versions</button>`;
  [...elTabsBar.querySelectorAll('.tab')].forEach((b) =>
    b.addEventListener('click', () => { active = b.dataset.id; renderTabsBar(); renderBody(); }));
}

function renderBody() {
  const ir = store.getIR();
  if (active === 'versions') return renderVersions();
  if (active === 'migration') return renderMigration(ir);

  const gen = GENERATORS.find((g) => g.id === active);
  const code = gen ? gen.run(ir) : '';
  elTabBody.innerHTML = `
    <div class="out-toolbar">
      <span class="out-file">${gen ? gen.file : ''}</span>
      <div class="out-actions">
        <button class="btn-mini" id="btn-copy">Copy</button>
        <button class="btn-mini" id="btn-download">Download</button>
      </div>
    </div>
    <pre class="code"><code>${esc(code)}</code></pre>`;
  elTabBody.querySelector('#btn-copy').onclick = () => copy(code);
  elTabBody.querySelector('#btn-download').onclick = () => download(gen.file, code);
}

function renderMigration(ir) {
  // diff current IR against the most recent version snapshot (or empty schema)
  const base = store.versions.length
    ? store.versions[store.versions.length - 1].ir
    : { name: ir.name, tables: [], relationships: [] };
  const d = diff(base, ir, migrationDialect);
  const text = formatMigration(d);
  const opts = ['postgres', 'mysql', 'sqlite'].map((dl) =>
    `<option ${dl === migrationDialect ? 'selected' : ''}>${dl}</option>`).join('');
  elTabBody.innerHTML = `
    <div class="out-toolbar">
      <span class="out-file">migration vs ${store.versions.length ? 'last snapshot' : 'empty'} </span>
      <div class="out-actions">
        <select id="mig-dialect">${opts}</select>
        <button class="btn-mini" id="btn-copy">Copy</button>
        <button class="btn-mini" id="btn-snap">Snapshot now</button>
      </div>
    </div>
    <pre class="code"><code>${esc(text)}</code></pre>`;
  elTabBody.querySelector('#mig-dialect').onchange = (e) => { migrationDialect = e.target.value; renderBody(); };
  elTabBody.querySelector('#btn-copy').onclick = () => copy(text);
  elTabBody.querySelector('#btn-snap').onclick = () => store.snapshot();
}

function renderVersions() {
  const vs = store.versions;
  const list = vs.length ? vs.map((v) => `
    <div class="ver-row">
      <span class="ver-label">${esc(v.label)}</span>
      <span class="ver-meta">${v.ir.tables.length} tables · ${new Date(v.at).toLocaleTimeString()}</span>
      <button class="btn-mini" data-id="${v.id}">Rollback</button>
    </div>`).join('')
    : `<div class="insp-empty">No snapshots yet. Use “Snapshot” to capture a version.</div>`;
  elTabBody.innerHTML = `
    <div class="out-toolbar">
      <span class="out-file">version history</span>
      <div class="out-actions"><button class="btn-mini" id="btn-snap2">Snapshot now</button></div>
    </div>
    <div class="ver-list">${list}</div>`;
  elTabBody.querySelector('#btn-snap2').onclick = () => store.snapshot();
  [...elTabBody.querySelectorAll('.ver-row .btn-mini')].forEach((b) =>
    b.onclick = () => store.restoreVersion(b.dataset.id));
}

function copy(text) {
  navigator.clipboard?.writeText(text).then(
    () => toast('Copied to clipboard'),
    () => toast('Copy failed'));
}
function download(name, text) {
  const blob = new Blob([text], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}
function toast(msg, duration = 1600) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), duration);
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
}

export { toast };
