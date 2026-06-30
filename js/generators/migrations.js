// Migration generator: diff two IR snapshots into up/down SQL plus a plain-English impact report.

import { SQL_MAPS } from './sql.js';

function indexBy(arr, key) {
  return Object.fromEntries(arr.map((x) => [x[key], x]));
}

function colDDL(c, map) {
  let s = `${c.name} ${map(c.type)}`;
  if (!c.nullable) s += ' NOT NULL';
  if (c.unique && !c.pk) s += ' UNIQUE';
  if (c.default != null) s += ` DEFAULT ${c.default}`;
  return s;
}

// Returns { up:[], down:[], impact:[] }
export function diff(oldIR, newIR, dialect = 'postgres') {
  const map = SQL_MAPS[dialect] || SQL_MAPS.postgres;
  const up = [], down = [], impact = [];
  const oldT = indexBy(oldIR.tables, 'id');
  const newT = indexBy(newIR.tables, 'id');

  // dropped tables
  for (const id in oldT) {
    if (!newT[id]) {
      const t = oldT[id];
      up.push(`DROP TABLE ${t.name};`);
      down.push(buildCreate(t, map));
      impact.push(`Removed table "${t.name}".`);
    }
  }
  // added tables
  for (const id in newT) {
    if (!oldT[id]) {
      const t = newT[id];
      up.push(buildCreate(t, map));
      down.push(`DROP TABLE ${t.name};`);
      impact.push(`Added table "${t.name}" with ${t.columns.length} columns.`);
    }
  }
  // modified tables -> column diffs
  for (const id in newT) {
    if (!oldT[id]) continue;
    const a = oldT[id], b = newT[id];
    const aCols = indexBy(a.columns, 'name');
    const bCols = indexBy(b.columns, 'name');
    for (const name in bCols) {
      if (!aCols[name]) {
        up.push(`ALTER TABLE ${b.name} ADD COLUMN ${colDDL(bCols[name], map)};`);
        down.push(`ALTER TABLE ${b.name} DROP COLUMN ${name};`);
        impact.push(`Added column "${name}" to "${b.name}".`);
      } else if (aCols[name].type !== bCols[name].type) {
        up.push(`ALTER TABLE ${b.name} ALTER COLUMN ${name} TYPE ${map(bCols[name].type)};`);
        down.push(`ALTER TABLE ${b.name} ALTER COLUMN ${name} TYPE ${map(aCols[name].type)};`);
        impact.push(`Changed type of "${b.name}.${name}" (${aCols[name].type} → ${bCols[name].type}).`);
      }
    }
    for (const name in aCols) {
      if (!bCols[name]) {
        up.push(`ALTER TABLE ${b.name} DROP COLUMN ${name};`);
        down.push(`ALTER TABLE ${b.name} ADD COLUMN ${colDDL(aCols[name], map)};`);
        impact.push(`Dropped column "${name}" from "${b.name}".`);
      }
    }
  }
  return { up, down, impact };
}

function buildCreate(t, map) {
  const lines = t.columns.map((c) => {
    let l = `  ${colDDL(c, map)}`;
    if (c.pk) l += ' PRIMARY KEY';
    return l;
  });
  return `CREATE TABLE ${t.name} (\n${lines.join(',\n')}\n);`;
}

export function formatMigration(d) {
  if (!d.up.length && !d.down.length) return '-- No schema changes detected.\n';
  return [
    '-- ===== UP =====',
    ...d.up,
    '',
    '-- ===== DOWN (rollback) =====',
    ...d.down,
    '',
    '-- ===== IMPACT =====',
    ...d.impact.map((i) => '-- ' + i),
  ].join('\n') + '\n';
}
