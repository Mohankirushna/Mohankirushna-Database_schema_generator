// SQL DDL parser tests (reverse-engineering)

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

const { parseSQLtoIR } = await import('../server/sqlParser.js');

describe('SQL Parser', () => {
  test('parses a simple CREATE TABLE', () => {
    const sql = `
      CREATE TABLE users (
        id   UUID NOT NULL PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        name  VARCHAR(120)
      );`;
    const ir = parseSQLtoIR(sql, 'test');
    assert.equal(ir.tables.length, 1);
    const t = ir.tables[0];
    assert.equal(t.name, 'users');
    assert.equal(t.columns.length, 3);
    assert.ok(t.columns.find(c => c.name === 'id')?.pk);
    assert.ok(t.columns.find(c => c.name === 'email')?.unique);
  });

  test('parses multiple tables', () => {
    const sql = `
      CREATE TABLE authors (id UUID PRIMARY KEY, name VARCHAR(100) NOT NULL);
      CREATE TABLE posts   (id UUID PRIMARY KEY, author_id UUID NOT NULL REFERENCES authors(id), title TEXT);
    `;
    const ir = parseSQLtoIR(sql, 'blog');
    assert.equal(ir.tables.length, 2);
    assert.equal(ir.relationships.length, 1);
    assert.equal(ir.relationships[0].from, 'posts.author_id');
    assert.equal(ir.relationships[0].to, 'authors.id');
  });

  test('parses standalone FOREIGN KEY constraint', () => {
    const sql = `
      CREATE TABLE orders (
        id      UUID    PRIMARY KEY,
        user_id UUID    NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id)
      );`;
    const ir = parseSQLtoIR(sql, 'test');
    assert.ok(ir.relationships.some(r => r.from === 'orders.user_id'));
  });

  test('strips SQL comments before parsing', () => {
    const sql = `
      -- this is a comment
      CREATE TABLE things (
        id INT PRIMARY KEY /* inline comment */
      );`;
    const ir = parseSQLtoIR(sql);
    assert.equal(ir.tables.length, 1);
  });

  test('handles IF NOT EXISTS', () => {
    const sql = `CREATE TABLE IF NOT EXISTS items (id INT PRIMARY KEY, name TEXT);`;
    const ir = parseSQLtoIR(sql);
    assert.equal(ir.tables[0].name, 'items');
  });

  test('returns empty tables for no CREATE TABLE input', () => {
    const ir = parseSQLtoIR('SELECT 1; INSERT INTO foo VALUES (1);');
    assert.equal(ir.tables.length, 0);
  });

  test('normalizes types', () => {
    const sql = `CREATE TABLE t (a INT, b TINYINT(1), c CHAR(36), d BIGINT, e TEXT);`;
    const ir = parseSQLtoIR(sql);
    const cols = Object.fromEntries(ir.tables[0].columns.map(c => [c.name, c.type]));
    assert.equal(cols.a, 'int');
    assert.equal(cols.b, 'boolean');
    assert.equal(cols.c, 'uuid');
    assert.equal(cols.d, 'bigint');
    assert.equal(cols.e, 'text');
  });
});
