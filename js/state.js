// Central application state: Schema IR v2, undo/redo, version history, cloud persistence.
// IR v2 adds: indexes[], enums[], column.check, table.comment.

import { ECOMMERCE } from './samples.js';

const STORAGE_KEY = 'db-architect:state:v2';
const API = '/api';

function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
export function uid(prefix = 'id') { return prefix + '_' + Math.random().toString(36).slice(2, 8); }
export function cloneIR(o) { return clone(o); }

class Store {
  constructor() {
    this.ir          = normalizeIR(clone(ECOMMERCE));
    this.versions    = [];
    this.undoStack   = [];
    this.redoStack   = [];
    this.listeners   = new Set();
    this.selected    = null;
    this.projectId   = null;
    this.projectName = null;
    this.dirty       = false;
  }

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  emit(meta = {}) { for (const fn of this.listeners) fn(this.ir, meta); }

  getIR()       { return this.ir; }
  getTable(id)  { return this.ir.tables.find(t => t.id === id) || null; }

  commit(mutator, meta = {}) {
    const before = clone(this.ir);
    const draft  = clone(this.ir);
    mutator(draft);
    this.ir = draft;
    if (meta.record !== false) {
      this.undoStack.push(before);
      this.redoStack = [];
      if (this.undoStack.length > 100) this.undoStack.shift();
    }
    this.dirty = true;
    this._persist();
    this.emit(meta);
    return { before, after: this.ir };
  }

  replaceIR(newIR, meta = {}) {
    const before = clone(this.ir);
    this.ir = normalizeIR(newIR);
    if (meta.record !== false) { this.undoStack.push(before); this.redoStack = []; }
    this.dirty = true;
    this._persist();
    this.emit({ ...meta, replaced: true });
    return { before, after: this.ir };
  }

  undo() {
    if (!this.undoStack.length) return false;
    this.redoStack.push(clone(this.ir));
    this.ir = this.undoStack.pop();
    this.dirty = true; this._persist(); this.emit({ undo: true }); return true;
  }
  redo() {
    if (!this.redoStack.length) return false;
    this.undoStack.push(clone(this.ir));
    this.ir = this.redoStack.pop();
    this.dirty = true; this._persist(); this.emit({ redo: true }); return true;
  }
  canUndo() { return this.undoStack.length > 0; }
  canRedo() { return this.redoStack.length > 0; }

  // ── Version snapshots ────────────────────────────────────────────────────
  snapshot(label) {
    const v = { id: uid('v'), label: label || `v${this.versions.length + 1}`, ir: clone(this.ir), at: new Date().toISOString() };
    this.versions.push(v);
    this._persist();
    this.emit({ snapshot: true });
    if (this.projectId) this._pushVersionToServer(v).catch(() => {});
    return v;
  }

  restoreVersion(id) {
    const v = this.versions.find(x => x.id === id);
    if (!v) return false;
    this.replaceIR(clone(v.ir), { restoredVersion: id });
    return true;
  }

  // ── Cloud project sync ───────────────────────────────────────────────────
  async saveToServer(name) {
    const id = this.projectId || uid('proj');
    this.projectId   = id;
    this.projectName = name || this.ir.name;
    const res = await fetch(`${API}/projects/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: this.projectName, ir: this.ir }),
    });
    if (!res.ok) throw new Error(`Save failed: ${res.statusText}`);
    this.dirty = false;
    this._persist();
    return await res.json();
  }

  async loadFromServer(id) {
    const res = await fetch(`${API}/projects/${id}`);
    if (!res.ok) throw new Error('Project not found');
    const p = await res.json();
    this.projectId   = p.id;
    this.projectName = p.name;
    this.replaceIR(p.ir, { loaded: true });
    const vRes = await fetch(`${API}/projects/${id}/versions`);
    if (vRes.ok) this.versions = await vRes.json();
    this.dirty = false;
    this._persist();
  }

  async listProjects() {
    const res = await fetch(`${API}/projects`);
    return res.ok ? res.json() : [];
  }

  async deleteProject(id) {
    await fetch(`${API}/projects/${id}`, { method: 'DELETE' });
    if (this.projectId === id) { this.projectId = null; this.projectName = null; }
  }

  async _pushVersionToServer(v) {
    await fetch(`${API}/projects/${this.projectId}/versions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: v.label, ir: v.ir }),
    });
  }

  // ── Linting (calls server) ────────────────────────────────────────────────
  async lint() {
    const res = await fetch(`${API}/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ir: this.ir }),
    });
    return res.ok ? (await res.json()).issues : [];
  }

  // ── Persistence ───────────────────────────────────────────────────────────
  _persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        ir: this.ir, versions: this.versions,
        projectId: this.projectId, projectName: this.projectName,
      }));
    } catch {}
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (d.ir) this.ir = normalizeIR(d.ir);
      if (Array.isArray(d.versions)) this.versions = d.versions;
      if (d.projectId) { this.projectId = d.projectId; this.projectName = d.projectName; }
      return true;
    } catch { return false; }
  }

  reset() {
    this.ir = normalizeIR(clone(ECOMMERCE));
    this.versions = []; this.undoStack = []; this.redoStack = [];
    this.projectId = null; this.projectName = null; this.dirty = false;
    this._persist(); this.emit({ reset: true });
  }
}

// Normalise an IR to IR v2 spec (adds indexes:[], enums:[] if missing).
// Also provides robustness against common LLM deviations (e.g. is_primary_key, references, one-to-many type, table-only relationships, and case mismatch).
export function normalizeIR(ir) {
  const out = { name: ir.name || 'database', tables: [], relationships: [], enums: ir.enums || [] };
  (ir.tables || []).forEach((t, i) => {
    const id = t.id || (t.name || 'table').toLowerCase().replace(/\s+/g, '_');
    out.tables.push({
      id, name: t.name || id,
      x: typeof t.x === 'number' ? t.x : 60 + (i % 3) * 360,
      y: typeof t.y === 'number' ? t.y : 80 + Math.floor(i / 3) * 280,
      comment: t.comment || '',
      columns: (t.columns || []).map(c => {
        const pk = !!(c.pk || c.is_primary_key || c.primary_key || c.primaryKey || c.isPrimaryKey);
        let fk = c.fk || c.references || c.reference || c.foreignKey || c.foreign_key;
        if (fk && typeof fk === 'string') {
          if (!fk.includes('.')) {
            fk = `${fk}.id`;
          }
        } else if ((c.is_foreign_key || c.foreignKey || c.foreign_key) && !fk) {
          const parentTable = c.name.replace(/_id$/, '');
          fk = `${parentTable}.id`;
        }
        return {
          name: c.name,
          type: c.type || 'varchar(255)',
          pk,
          nullable: c.nullable != null ? !!c.nullable : (c.is_nullable != null ? !!c.is_nullable : !pk),
          unique: !!(c.unique || c.is_unique || c.isUnique),
          default: c.default,
          fk,
          check: c.check,
        };
      }),
      indexes: (t.indexes || []),
    });
  });

  // Helper to find table ID by name/ID (case-insensitive)
  const findTableId = (nameOrId) => {
    if (!nameOrId) return nameOrId;
    const clean = nameOrId.toLowerCase().trim();
    const found = out.tables.find(t => t.id.toLowerCase() === clean || t.name.toLowerCase() === clean);
    return found ? found.id : clean;
  };

  // Normalize column foreign keys casing to match target table IDs
  for (const t of out.tables) {
    for (const c of t.columns) {
      if (c.fk && typeof c.fk === 'string') {
        const parts = c.fk.split('.');
        parts[0] = findTableId(parts[0]);
        c.fk = parts.join('.');
      }
    }
  }

  (ir.relationships || []).forEach((r, i) => {
    let from = r.from;
    let to = r.to;
    let kind = r.kind || r.type || 'many-to-one';

    if (kind === 'one-to-many') {
      kind = 'many-to-one';
    }

    if (typeof from === 'string' && typeof to === 'string') {
      // Resolve table-only relationships to table.column if they don't have dots
      if (!from.includes('.') && !to.includes('.')) {
        const fromTable = out.tables.find(t => t.id.toLowerCase() === from.toLowerCase() || t.name.toLowerCase() === from.toLowerCase());
        const toTable = out.tables.find(t => t.id.toLowerCase() === to.toLowerCase() || t.name.toLowerCase() === to.toLowerCase());
        if (fromTable && toTable) {
          // Look for FK in fromTable pointing to toTable
          const fkColInFrom = fromTable.columns.find(c => {
            const f = c.fk || '';
            return f.toLowerCase().startsWith(toTable.id.toLowerCase() + '.') || f.toLowerCase().startsWith(toTable.name.toLowerCase() + '.');
          }) || fromTable.columns.find(c => c.name.toLowerCase() === `${toTable.id.replace(/s$/, '').toLowerCase()}_id` || c.name.toLowerCase() === `${toTable.name.replace(/s$/, '').toLowerCase()}_id`);

          // Look for FK in toTable pointing to fromTable
          const fkColInTo = toTable.columns.find(c => {
            const f = c.fk || '';
            return f.toLowerCase().startsWith(fromTable.id.toLowerCase() + '.') || f.toLowerCase().startsWith(fromTable.name.toLowerCase() + '.');
          }) || toTable.columns.find(c => c.name.toLowerCase() === `${fromTable.id.replace(/s$/, '').toLowerCase()}_id` || c.name.toLowerCase() === `${fromTable.name.replace(/s$/, '').toLowerCase()}_id`);

          if (fkColInFrom) {
            from = `${fromTable.id}.${fkColInFrom.name}`;
            to = fkColInFrom.fk || `${toTable.id}.id`;
          } else if (fkColInTo) {
            from = `${toTable.id}.${fkColInTo.name}`;
            to = fkColInTo.fk || `${fromTable.id}.id`;
          } else {
            // Default fallback guestimate
            from = `${fromTable.id}.${toTable.id.replace(/s$/, '')}_id`;
            to = `${toTable.id}.id`;
          }
        }
      } else {
        // If it does have dots, normalize the table name casing to match actual table IDs
        const fromParts = from.split('.');
        fromParts[0] = findTableId(fromParts[0]);
        from = fromParts.join('.');

        const toParts = to.split('.');
        toParts[0] = findTableId(toParts[0]);
        to = toParts.join('.');
      }
      out.relationships.push({ id: r.id || uid('r'), from, to, kind });
    }
  });

  // derive any FK-implied relationships not yet listed
  for (const t of out.tables) {
    for (const c of t.columns) {
      if (c.fk) {
        const from = `${t.id}.${c.name}`;
        if (!out.relationships.some(r => r.from === from)) {
          out.relationships.push({ id: uid('r'), from, to: c.fk, kind: 'many-to-one' });
        }
      }
    }
  }
  return out;
}

export { clone };
export const store = new Store();
