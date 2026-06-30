// Projects panel — save, load, delete cloud projects via the backend API.

import { store } from '../state.js';
import { toast } from './tabs.js';

let elPanel, elList, elNameInp, elSaveBtn, elNewBtn;

export function initProjects({ panel, list, nameInput, saveBtn, newBtn }) {
  elPanel = panel; elList = list; elNameInp = nameInput; elSaveBtn = saveBtn; elNewBtn = newBtn;

  saveBtn.addEventListener('click', save);
  newBtn.addEventListener('click', () => { store.reset(); elNameInp.value = ''; refresh(); });

  store.subscribe(() => {
    elNameInp.value = store.projectName || store.ir.name || '';
    saveBtn.textContent = store.dirty ? 'Save*' : 'Saved';
  });

  refresh();
}

async function refresh() {
  elList.innerHTML = '<div class="proj-loading">Loading…</div>';
  try {
    const projects = await store.listProjects();
    if (!projects.length) { elList.innerHTML = '<div class="proj-empty">No saved projects.</div>'; return; }
    elList.innerHTML = '';
    for (const p of projects) {
      const row = document.createElement('div');
      row.className = 'proj-row' + (p.id === store.projectId ? ' active' : '');
      row.innerHTML = `
        <div class="proj-info" data-id="${esc(p.id)}">
          <strong>${esc(p.name)}</strong>
          <small>${p.tableCount} tables · ${new Date(p.updated).toLocaleDateString()}</small>
        </div>
        <button class="btn-icon proj-del" data-id="${esc(p.id)}" title="Delete">×</button>`;
      row.querySelector('.proj-info').onclick = () => load(p.id);
      row.querySelector('.proj-del').onclick = async e => {
        e.stopPropagation();
        if (!confirm(`Delete "${p.name}"?`)) return;
        await store.deleteProject(p.id);
        toast(`Deleted "${p.name}"`); refresh();
      };
      elList.appendChild(row);
    }
  } catch { elList.innerHTML = '<div class="proj-empty">Could not load projects (server offline?).</div>'; }
}

async function save() {
  const name = elNameInp.value.trim() || store.ir.name || 'Untitled';
  try {
    elSaveBtn.disabled = true; elSaveBtn.textContent = 'Saving…';
    await store.saveToServer(name);
    toast('Project saved'); refresh();
  } catch (e) { toast('Save failed: ' + e.message); }
  finally { elSaveBtn.disabled = false; elSaveBtn.textContent = 'Saved'; }
}

async function load(id) {
  try {
    await store.loadFromServer(id);
    toast('Project loaded'); refresh();
  } catch (e) { toast('Load failed: ' + e.message); }
}

function esc(s) {
  return String(s || '').replace(/[&<>"]/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[m]));
}
