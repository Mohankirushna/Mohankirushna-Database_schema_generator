// Migration diff tests

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

// Note: migrations.js imports sql.js which has no Node-specific deps — safe to import
const { diff, formatMigration } = await import('../js/generators/migrations.js');

const base = {
  name: 'app', enums: [],
  tables: [{
    id: 'users', name: 'users', x: 0, y: 0, comment: '', indexes: [],
    columns: [
      { name: 'id',    type: 'uuid',        pk: true,  nullable: false, unique: true  },
      { name: 'email', type: 'varchar(255)', pk: false, nullable: false, unique: true  },
    ],
  }],
  relationships: [],
};

describe('Migration diff', () => {
  test('no changes → empty diff', () => {
    const d = diff(base, base);
    assert.equal(d.up.length, 0);
    assert.equal(d.down.length, 0);
    assert.equal(d.impact.length, 0);
  });

  test('add a table → CREATE TABLE in up, DROP in down', () => {
    const newIR = {
      ...base,
      tables: [...base.tables, {
        id: 'posts', name: 'posts', x: 0, y: 0, comment: '', indexes: [],
        columns: [{ name: 'id', type: 'uuid', pk: true, nullable: false, unique: true }],
      }],
    };
    const d = diff(base, newIR);
    assert.ok(d.up.some(s => /CREATE TABLE posts/.test(s)));
    assert.ok(d.down.some(s => /DROP TABLE posts/.test(s)));
    assert.ok(d.impact.some(s => /Added table/.test(s)));
  });

  test('drop a table → DROP TABLE in up, CREATE in down', () => {
    const newIR = { ...base, tables: [] };
    const d = diff(base, newIR);
    assert.ok(d.up.some(s => /DROP TABLE users/.test(s)));
    assert.ok(d.down.some(s => /CREATE TABLE users/.test(s)));
  });

  test('add column → ALTER TABLE ADD COLUMN', () => {
    const newIR = {
      ...base,
      tables: [{ ...base.tables[0],
        columns: [...base.tables[0].columns, { name: 'phone', type: 'varchar(60)', nullable: true }] }],
    };
    const d = diff(base, newIR);
    assert.ok(d.up.some(s => /ALTER TABLE users ADD COLUMN phone/.test(s)));
    assert.ok(d.down.some(s => /ALTER TABLE users DROP COLUMN phone/.test(s)));
  });

  test('remove column → ALTER TABLE DROP COLUMN', () => {
    const newIR = { ...base, tables: [{ ...base.tables[0], columns: [base.tables[0].columns[0]] }] };
    const d = diff(base, newIR);
    assert.ok(d.up.some(s => /DROP COLUMN email/.test(s)));
  });

  test('formatMigration includes UP/DOWN/IMPACT headers', () => {
    const d = { up: ['DROP TABLE x;'], down: ['CREATE TABLE x (id INTEGER);'], impact: ['Removed table "x"'] };
    const out = formatMigration(d);
    assert.match(out, /===== UP =====/);
    assert.match(out, /===== DOWN/);
    assert.match(out, /===== IMPACT/);
  });
});
