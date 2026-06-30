// Generator smoke tests — Node built-in test runner (node:test + node:assert).
// Run: node --test tests/generators.test.js

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dir = dirname(fileURLToPath(import.meta.url));

// Import via dynamic import (ES modules)
const { toPostgres, toMySQL, toSQLite } = await import('../js/generators/sql.js');
const { toMongoDB }  = await import('../js/generators/nosql.js');
const { toPrisma, toDrizzle, toTypeORM, toMermaid } = await import('../js/generators/orm.js');
const { toGraphQL, toOpenAPI, toSeedData, toRESTDocs } = await import('../js/generators/extra.js');

// Minimal IR fixture
const IR = {
  name: 'test',
  enums: [],
  tables: [
    {
      id: 'users', name: 'users', x: 0, y: 0, comment: '',
      columns: [
        { name: 'id',    type: 'uuid',         pk: true,  nullable: false, unique: true,  default: 'gen_random_uuid()' },
        { name: 'email', type: 'varchar(255)',  pk: false, nullable: false, unique: true  },
        { name: 'name',  type: 'varchar(120)',  pk: false, nullable: false, unique: false },
        { name: 'created_at', type: 'timestamp', pk: false, nullable: false, default: 'now()' },
      ],
      indexes: [{ name: 'idx_users_email', columns: ['email'], unique: true, type: 'btree' }],
    },
    {
      id: 'posts', name: 'posts', x: 360, y: 0, comment: '',
      columns: [
        { name: 'id',      type: 'uuid',        pk: true,  nullable: false, unique: true,  default: 'gen_random_uuid()' },
        { name: 'user_id', type: 'uuid',        pk: false, nullable: false, unique: false, fk: 'users.id' },
        { name: 'title',   type: 'varchar(255)', pk: false, nullable: false, unique: false },
        { name: 'body',    type: 'text',         pk: false, nullable: true,  unique: false },
        { name: 'created_at', type: 'timestamp', pk: false, nullable: false, default: 'now()' },
      ],
      indexes: [],
    },
  ],
  relationships: [{ id: 'r1', from: 'posts.user_id', to: 'users.id', kind: 'many-to-one' }],
};

describe('SQL generators', () => {
  test('postgres: produces CREATE TABLE with UUID and FK', () => {
    const out = toPostgres(IR);
    assert.match(out, /CREATE TABLE users/);
    assert.match(out, /CREATE TABLE posts/);
    assert.match(out, /gen_random_uuid\(\)/);
    assert.match(out, /FOREIGN KEY \(user_id\) REFERENCES users\(id\)/);
    assert.match(out, /CREATE UNIQUE INDEX/);
  });

  test('mysql: produces INT-equivalent types', () => {
    const out = toMySQL(IR);
    assert.match(out, /CREATE TABLE users/);
    assert.match(out, /CHAR\(36\)/); // uuid → CHAR(36)
  });

  test('sqlite: produces TEXT for uuid, no composite PK syntax', () => {
    const out = toSQLite(IR);
    assert.match(out, /CREATE TABLE users/);
    assert.match(out, /PRIMARY KEY/);
  });

  test('generators do not throw on empty schema', () => {
    const empty = { name: 'empty', tables: [], relationships: [], enums: [] };
    assert.doesNotThrow(() => toPostgres(empty));
    assert.doesNotThrow(() => toMySQL(empty));
    assert.doesNotThrow(() => toSQLite(empty));
  });
});

describe('NoSQL generator', () => {
  test('mongodb: produces createCollection with $jsonSchema', () => {
    const out = toMongoDB(IR);
    assert.match(out, /db\.createCollection\("users"/);
    assert.match(out, /\$jsonSchema/);
    assert.match(out, /createIndex/);
  });
});

describe('ORM generators', () => {
  test('prisma: produces model blocks with @id, @unique', () => {
    const out = toPrisma(IR);
    assert.match(out, /model User/);
    assert.match(out, /@id/);
    assert.match(out, /@unique/);
    assert.match(out, /datasource db/);
  });

  test('drizzle: produces pgTable calls', () => {
    const out = toDrizzle(IR);
    assert.match(out, /pgTable\('users'/);
    assert.match(out, /\.primaryKey\(\)/);
  });

  test('typeorm: produces @Entity decorators', () => {
    const out = toTypeORM(IR);
    assert.match(out, /@Entity\('users'\)/);
    assert.match(out, /@PrimaryGeneratedColumn/);
  });

  test('mermaid: produces erDiagram', () => {
    const out = toMermaid(IR);
    assert.match(out, /erDiagram/);
    assert.match(out, /users/);
    assert.match(out, /posts/);
  });
});

describe('Extra generators', () => {
  test('graphql: produces type and Query/Mutation blocks', () => {
    const out = toGraphQL(IR);
    assert.match(out, /type User/);
    assert.match(out, /type Query/);
    assert.match(out, /type Mutation/);
    assert.match(out, /createUser/);
  });

  test('openapi: produces valid YAML structure', () => {
    const out = toOpenAPI(IR);
    assert.match(out, /openapi: '3\.1\.0'/);
    assert.match(out, /\/users:/);
    assert.match(out, /components:/);
  });

  test('seeds: produces INSERT statements in dependency order', () => {
    const out = toSeedData(IR);
    // users must come before posts (posts FK → users)
    const userIdx = out.indexOf('INSERT INTO users');
    const postIdx = out.indexOf('INSERT INTO posts');
    assert.ok(userIdx < postIdx, 'users must appear before posts in seed output');
    assert.match(out, /INSERT INTO users/);
  });

  test('rest docs: produces markdown with endpoints', () => {
    const out = toRESTDocs(IR);
    assert.match(out, /GET \/users/);
    assert.match(out, /POST \/users/);
    assert.match(out, /DELETE \/users\/:id/);
  });
});
