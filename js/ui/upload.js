// SQL file upload panel — drag-drop or click to upload a .sql file.
// Calls POST /api/reverse and replaces the current IR.

import { store } from '../state.js';
import { toast } from './tabs.js';

export function initUpload({ dropZone, fileInput }) {
  dropZone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', e => {
    if (e.target.files[0]) handleFile(e.target.files[0]);
    e.target.value = '';
  });
  dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
  dropZone.addEventListener('drop', e => {
    e.preventDefault(); dropZone.classList.remove('drag-over');
    const f = e.dataTransfer.files[0];
    if (f) handleFile(f);
  });
}

async function handleFile(file) {
  if (!file.name.toLowerCase().endsWith('.sql')) {
    toast('Please upload a .sql file'); return;
  }
  const label = file.name.replace(/\.sql$/i, '');
  toast('Parsing SQL…');
  try {
    const formData = new FormData();
    formData.append('file', file);
    const res  = await fetch('/api/reverse', { method: 'POST', body: formData });
    const data = await res.json();
    if (!res.ok) { toast('Parse error: ' + (data.error || res.statusText)); return; }
    store.snapshot('before SQL import');
    store.replaceIR(data.ir, { source: 'reverse' });
    toast(`Imported "${label}" — ${data.ir.tables.length} tables`);
  } catch (e) {
    toast('Upload failed: ' + e.message);
  }
}
