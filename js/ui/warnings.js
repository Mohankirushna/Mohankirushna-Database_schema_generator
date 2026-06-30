// Safety dialog: confirms destructive changes and reports foreign-key impact.

import { store } from '../state.js';

let elModal, elBody, resolver;

export function initWarnings({ modal, body }) {
  elModal = modal; elBody = body;
}

// Count relationships that reference a table (incoming FKs).
export function fkImpactForTable(id) {
  const ir = store.getIR();
  const refs = [];
  for (const r of ir.relationships) {
    const [tt] = (r.to || '').split('.');
    const [ft] = (r.from || '').split('.');
    if (tt === id) refs.push({ table: ft, rel: r });
  }
  // also columns with fk -> id
  for (const t of ir.tables) {
    for (const c of t.columns) {
      if (c.fk && c.fk.split('.')[0] === id && !refs.some((x) => x.table === t.id)) {
        refs.push({ table: t.id, rel: null });
      }
    }
  }
  return refs;
}

export function confirmDeleteTable(id) {
  const refs = fkImpactForTable(id);
  const tables = [...new Set(refs.map((r) => r.table))];
  const html = `
    <h3>⚠️ Delete table “${esc(id)}”?</h3>
    ${tables.length
      ? `<p>This table is referenced by:</p>
         <ul>${tables.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
         <p class="warn-strong">Deleting it will break ${refs.length} foreign key${refs.length === 1 ? '' : 's'}.</p>`
      : `<p>No other tables reference it. Safe to delete.</p>`}`;
  return open(html, 'Delete table');
}

export function confirmDeleteColumn(tableId, colName, isFk) {
  const html = `
    <h3>Delete column “${esc(colName)}” from “${esc(tableId)}”?</h3>
    ${isFk ? `<p class="warn-strong">This is a foreign key — its relationship will also be removed.</p>`
            : `<p>This will drop the column and any data it holds.</p>`}`;
  return open(html, 'Delete column');
}

function open(html, confirmLabel) {
  elBody.innerHTML = html +
    `<div class="modal-actions">
       <button class="btn-ghost" id="warn-cancel">Cancel</button>
       <button class="btn-danger" id="warn-ok">${esc(confirmLabel)}</button>
     </div>`;
  elModal.classList.add('open');
  elBody.querySelector('#warn-cancel').onclick = () => close(false);
  elBody.querySelector('#warn-ok').onclick = () => close(true);
  return new Promise((res) => { resolver = res; });
}

function close(result) {
  elModal.classList.remove('open');
  if (resolver) { resolver(result); resolver = null; }
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, (m) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
}
