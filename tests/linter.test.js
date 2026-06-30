// Schema linter tests

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

const { lint } = await import('../server/linter.js');

const goodIR = {
  name: 'app', enums: [],
  tables: [{
    id: 'users', name: 'users', x: 0, y: 0, comment: '', indexes: [],
    columns: [
      { name: 'id',         type: 'uuid',         pk: true,  nullable: false, unique: true,  default: 'gen_random_uuid()' },
      { name: 'email',      type: 'varchar(255)',  pk: false, nullable: false, unique: true  },
      { name: 'created_at', type: 'timestamp',     pk: false, nullable: false, default: 'now()' },
    ],
  }],
  relationships: [],
};

describe('Linter', () => {
  test('clean schema → no errors', () => {
    const issues = lint(goodIR);
    assert.ok(!issues.some(i => i.level === 'error'), 'should have no errors');
  });

  test('table with no primary key → error NO_PRIMARY_KEY', () => {
    const ir = { ...goodIR, tables: [{ ...goodIR.tables[0], columns: [{ name: 'name', type: 'text', nullable: true }] }] };
    const issues = lint(ir);
    assert.ok(issues.some(i => i.code === 'NO_PRIMARY_KEY'));
  });

  test('reserved word as table name → error RESERVED_TABLE_NAME', () => {
    const ir = { ...goodIR, tables: [{ ...goodIR.tables[0], id: 'select', name: 'select' }] };
    const issues = lint(ir);
    assert.ok(issues.some(i => i.code === 'RESERVED_TABLE_NAME'));
  });

  test('email column not unique → warning', () => {
    const ir = { ...goodIR, tables: [{ ...goodIR.tables[0],
      columns: [
        { name: 'id', type: 'uuid', pk: true, nullable: false, unique: true, default: 'gen_random_uuid()' },
        { name: 'email', type: 'varchar(255)', nullable: false, unique: false },
        { name: 'created_at', type: 'timestamp', nullable: false },
      ] }] };
    const issues = lint(ir);
    assert.ok(issues.some(i => i.code === 'EMAIL_NOT_UNIQUE'));
  });

  test('broken FK (ref unknown table) → error BROKEN_FK', () => {
    const ir = { ...goodIR, tables: [{ ...goodIR.tables[0],
      columns: [
        ...goodIR.tables[0].columns,
        { name: 'org_id', type: 'uuid', nullable: false, fk: 'organisations.id' },
      ],
    }] };
    const issues = lint(ir);
    assert.ok(issues.some(i => i.code === 'BROKEN_FK'));
  });

  test('FK without index → warning UNINDEXED_FK', () => {
    const ir = {
      ...goodIR,
      tables: [
        ...goodIR.tables,
        {
          id: 'posts', name: 'posts', x: 0, y: 0, comment: '', indexes: [],
          columns: [
            { name: 'id',      type: 'uuid', pk: true, nullable: false, unique: true },
            { name: 'user_id', type: 'uuid', nullable: false, fk: 'users.id' },
            { name: 'created_at', type: 'timestamp', nullable: false },
          ],
        },
      ],
    };
    const issues = lint(ir);
    assert.ok(issues.some(i => i.code === 'UNINDEXED_FK' && i.table === 'posts'));
  });

  test('nullable primary key → error NULLABLE_PK', () => {
    const ir = { ...goodIR, tables: [{ ...goodIR.tables[0],
      columns: [{ name: 'id', type: 'uuid', pk: true, nullable: true }] }] };
    const issues = lint(ir);
    assert.ok(issues.some(i => i.code === 'NULLABLE_PK'));
  });

  test('password column (not hash) → warning', () => {
    const ir = { ...goodIR, tables: [{ ...goodIR.tables[0],
      columns: [
        ...goodIR.tables[0].columns,
        { name: 'password', type: 'varchar(255)', nullable: false },
      ] }] };
    const issues = lint(ir);
    assert.ok(issues.some(i => i.code === 'PLAIN_PASSWORD_COL'));
  });
});
