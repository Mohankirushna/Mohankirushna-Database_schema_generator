// SQLite persistence using Node 22.5+ built-in node:sqlite.
// Tables: projects, versions, rate_log.

import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dir = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dir, '../data');
if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(join(DATA_DIR, 'db-architect.sqlite'));

db.exec(`
  CREATE TABLE IF NOT EXISTS projects (
    id       TEXT PRIMARY KEY,
    name     TEXT NOT NULL,
    ir       TEXT NOT NULL,
    created  TEXT NOT NULL DEFAULT (datetime('now')),
    updated  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS versions (
    id         TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    label      TEXT NOT NULL,
    ir         TEXT NOT NULL,
    created    TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// ── Project CRUD ─────────────────────────────────────────────────────────────

export function listProjects() {
  return db.prepare(`SELECT id, name, created, updated,
    json_extract(ir,'$.tables') as tables_json
    FROM projects ORDER BY updated DESC`).all()
    .map(r => ({
      id: r.id, name: r.name, created: r.created, updated: r.updated,
      tableCount: JSON.parse(r.tables_json || '[]').length,
    }));
}

export function getProject(id) {
  const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  if (!row) return null;
  return { ...row, ir: JSON.parse(row.ir) };
}

export function upsertProject({ id, name, ir }) {
  const irStr = JSON.stringify(ir);
  const exists = db.prepare('SELECT 1 FROM projects WHERE id = ?').get(id);
  if (exists) {
    db.prepare(`UPDATE projects SET name=?,ir=?,updated=datetime('now') WHERE id=?`).run(name, irStr, id);
  } else {
    db.prepare(`INSERT INTO projects(id,name,ir) VALUES(?,?,?)`).run(id, name, irStr);
  }
  return getProject(id);
}

export function deleteProject(id) {
  db.prepare('DELETE FROM projects WHERE id = ?').run(id);
}

// ── Version snapshots ─────────────────────────────────────────────────────────

export function getVersions(projectId) {
  return db.prepare('SELECT * FROM versions WHERE project_id=? ORDER BY created DESC').all(projectId)
    .map(r => ({ ...r, ir: JSON.parse(r.ir) }));
}

export function addVersion({ id, projectId, label, ir }) {
  db.prepare(`INSERT INTO versions(id,project_id,label,ir) VALUES(?,?,?,?)`).run(id, projectId, label, JSON.stringify(ir));
}

export default db;
