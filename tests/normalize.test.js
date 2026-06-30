import { test, describe } from 'node:test';
import assert from 'node:assert';
import { normalizeIR } from '../js/state.js';
import { parsePromptToIR } from '../js/ai/offline.js';

describe('normalizeIR robustness', () => {
  test('should handle is_primary_key and references', () => {
    const input = {
      tables: [
        {
          name: 'users',
          columns: [
            { name: 'id', type: 'uuid', is_primary_key: true },
            { name: 'name', type: 'varchar(255)' }
          ]
        },
        {
          name: 'posts',
          columns: [
            { name: 'id', type: 'uuid', is_primary_key: true },
            { name: 'author_id', type: 'uuid', is_foreign_key: true, references: 'users.id' }
          ]
        }
      ]
    };

    const result = normalizeIR(input);
    
    // Check tables and columns
    assert.strictEqual(result.tables[0].columns[0].pk, true);
    assert.strictEqual(result.tables[1].columns[0].pk, true);
    assert.strictEqual(result.tables[1].columns[1].fk, 'users.id');

    // Check relationship derivation
    assert.strictEqual(result.relationships.length, 1);
    assert.strictEqual(result.relationships[0].from, 'posts.author_id');
    assert.strictEqual(result.relationships[0].to, 'users.id');
    assert.strictEqual(result.relationships[0].kind, 'many-to-one');
  });

  test('should resolve table-only relationships', () => {
    const input = {
      tables: [
        {
          name: 'campaigns',
          columns: [
            { name: 'id', type: 'uuid', pk: true },
            { name: 'title', type: 'varchar(255)' }
          ]
        },
        {
          name: 'volunteers',
          columns: [
            { name: 'id', type: 'uuid', pk: true },
            { name: 'campaign_id', type: 'uuid', fk: 'campaigns.id' }
          ]
        }
      ],
      relationships: [
        {
          from: 'volunteers',
          to: 'campaigns',
          type: 'one-to-many'
        }
      ]
    };

    const result = normalizeIR(input);

    assert.strictEqual(result.relationships.length, 1);
    assert.strictEqual(result.relationships[0].from, 'volunteers.campaign_id');
    assert.strictEqual(result.relationships[0].to, 'campaigns.id');
    assert.strictEqual(result.relationships[0].kind, 'many-to-one');
  });

  test('should handle casing mismatch in relationships and column FKs', () => {
    const input = {
      tables: [
        {
          name: 'Students',
          columns: [
            { name: 'id', type: 'uuid', pk: true },
            { name: 'name', type: 'varchar(255)' }
          ]
        },
        {
          name: 'Enrollments',
          columns: [
            { name: 'id', type: 'uuid', pk: true },
            { name: 'student_id', type: 'uuid', references: 'Students.id' }
          ]
        }
      ],
      relationships: [
        {
          from: 'Enrollments.student_id',
          to: 'Students.id',
          kind: 'many-to-one'
        }
      ]
    };

    const result = normalizeIR(input);

    assert.strictEqual(result.tables[0].id, 'students');
    assert.strictEqual(result.tables[1].id, 'enrollments');
    assert.strictEqual(result.tables[1].columns[1].fk, 'students.id');
    assert.strictEqual(result.relationships.length, 1);
    assert.strictEqual(result.relationships[0].from, 'enrollments.student_id');
    assert.strictEqual(result.relationships[0].to, 'students.id');
  });

  test('offline parser should run without syntax errors', () => {
    const ir = parsePromptToIR("A school database with Students and Courses.");
    assert.ok(ir.tables.length > 0);
  });
});
