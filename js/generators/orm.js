// ORM schema generators: Prisma, Drizzle (pg), TypeORM entities.

function pascal(s) {
  return s.replace(/(^|_|\s)(\w)/g, (_, __, c) => c.toUpperCase());
}
function singular(s) {
  if (/ies$/.test(s)) return s.replace(/ies$/, 'y');
  if (/ses$/.test(s)) return s.replace(/es$/, '');
  if (/s$/.test(s)) return s.replace(/s$/, '');
  return s;
}
function modelName(table) { return pascal(singular(table.name)); }

// ---- Prisma ---------------------------------------------------------------
const PRISMA_TYPE = (t) => {
  const base = (t || '').split('(')[0].toLowerCase();
  switch (base) {
    case 'int': case 'integer': return 'Int';
    case 'bigint': return 'BigInt';
    case 'decimal': case 'numeric': return 'Decimal';
    case 'float': case 'double': return 'Float';
    case 'boolean': case 'bool': return 'Boolean';
    case 'timestamp': case 'datetime': case 'date': return 'DateTime';
    case 'json': case 'jsonb': return 'Json';
    case 'uuid': case 'varchar': case 'string': case 'text': default: return 'String';
  }
};

export function toPrisma(ir) {
  const header =
`// Prisma schema for "${ir.name}"
generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql"; url = env("DATABASE_URL") }
`;
  const byId = Object.fromEntries(ir.tables.map((t) => [t.id, t]));
  const models = ir.tables.map((t) => {
    const lines = t.columns.map((c) => {
      let attr = '';
      if (c.pk) attr += ' @id';
      if (c.default && /gen_random_uuid|uuid/i.test(String(c.default))) attr += ' @default(uuid())';
      else if (c.default && /now\(\)/i.test(String(c.default))) attr += ' @default(now())';
      else if (c.default != null && !c.pk) attr += ` @default(${/^['"]/.test(String(c.default)) ? JSON.stringify(String(c.default).replace(/^['"]|['"]$/g, '')) : c.default})`;
      if (c.unique && !c.pk) attr += ' @unique';
      const opt = c.nullable && !c.pk ? '?' : '';
      return `  ${c.name} ${PRISMA_TYPE(c.type)}${opt}${attr}`;
    });
    // relation fields from fk columns
    for (const c of t.columns) {
      if (c.fk) {
        const [rt, rc] = c.fk.split('.');
        const target = byId[rt];
        if (target) {
          const rel = singular(rt);
          lines.push(`  ${rel} ${modelName(target)} @relation(fields: [${c.name}], references: [${rc}])`);
        }
      }
    }
    return `model ${modelName(t)} {\n${lines.join('\n')}\n}`;
  });
  return header + '\n' + models.join('\n\n') + '\n';
}

// ---- Drizzle (postgres) ---------------------------------------------------
const DRIZZLE_COL = (c) => {
  const base = (c.type || '').split('(')[0].toLowerCase();
  const argMatch = /\(([^)]+)\)/.exec(c.type || '');
  const len = argMatch ? argMatch[1] : null;
  let expr;
  switch (base) {
    case 'int': case 'integer': expr = `integer('${c.name}')`; break;
    case 'bigint': expr = `bigint('${c.name}', { mode: 'number' })`; break;
    case 'decimal': case 'numeric': expr = `numeric('${c.name}'${len ? `, { precision: ${len.split(',')[0]}, scale: ${len.split(',')[1] || 0} }` : ''})`; break;
    case 'boolean': case 'bool': expr = `boolean('${c.name}')`; break;
    case 'timestamp': case 'datetime': expr = `timestamp('${c.name}')`; break;
    case 'date': expr = `date('${c.name}')`; break;
    case 'json': case 'jsonb': expr = `jsonb('${c.name}')`; break;
    case 'uuid': expr = `uuid('${c.name}')`; break;
    case 'text': expr = `text('${c.name}')`; break;
    default: expr = `varchar('${c.name}'${len ? `, { length: ${len} }` : ''})`;
  }
  if (c.pk) expr += '.primaryKey()';
  if (!c.nullable && !c.pk) expr += '.notNull()';
  if (c.unique && !c.pk) expr += '.unique()';
  if (c.default && /gen_random_uuid/i.test(String(c.default))) expr += '.defaultRandom()';
  else if (c.default && /now\(\)/i.test(String(c.default))) expr += '.defaultNow()';
  return `  ${c.name}: ${expr},`;
};

export function toDrizzle(ir) {
  const imports = `import { pgTable, varchar, text, integer, bigint, boolean, timestamp, date, numeric, jsonb, uuid } from 'drizzle-orm/pg-core';\n`;
  const tables = ir.tables.map((t) => {
    const cols = t.columns.map(DRIZZLE_COL).join('\n');
    return `export const ${t.id} = pgTable('${t.name}', {\n${cols}\n});`;
  });
  return `// Drizzle ORM schema for "${ir.name}"\n` + imports + '\n' + tables.join('\n\n') + '\n';
}

// ---- TypeORM --------------------------------------------------------------
const TS_TYPE = (t) => {
  const base = (t || '').split('(')[0].toLowerCase();
  if (['int', 'integer', 'bigint', 'decimal', 'numeric', 'float', 'double'].includes(base)) return 'number';
  if (['boolean', 'bool'].includes(base)) return 'boolean';
  if (['timestamp', 'datetime', 'date'].includes(base)) return 'Date';
  return 'string';
};

export function toTypeORM(ir) {
  const blocks = ir.tables.map((t) => {
    const lines = [];
    for (const c of t.columns) {
      if (c.pk) {
        const strat = /uuid/i.test(c.type) ? "'uuid'" : "'increment'";
        lines.push(`  @PrimaryGeneratedColumn(${strat})\n  ${c.name}: ${TS_TYPE(c.type)};`);
      } else {
        const opts = [];
        if (c.nullable) opts.push('nullable: true');
        if (c.unique) opts.push('unique: true');
        const optStr = opts.length ? `{ ${opts.join(', ')} }` : '';
        lines.push(`  @Column(${optStr})\n  ${c.name}: ${TS_TYPE(c.type)};`);
      }
    }
    return `@Entity('${t.name}')\nexport class ${modelName(t)} {\n${lines.join('\n\n')}\n}`;
  });
  const imports = `import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';\n`;
  return `// TypeORM entities for "${ir.name}"\n` + imports + '\n' + blocks.join('\n\n') + '\n';
}

// ---- Mermaid ER diagram (text export) ------------------------------------
export function toMermaid(ir) {
  const lines = ['erDiagram'];
  for (const t of ir.tables) {
    lines.push(`  ${t.name} {`);
    for (const c of t.columns) {
      const key = c.pk ? 'PK' : (c.fk ? 'FK' : '');
      lines.push(`    ${(c.type || '').split('(')[0]} ${c.name} ${key}`.trimEnd());
    }
    lines.push('  }');
  }
  for (const r of ir.relationships) {
    const [ft] = (r.from || '').split('.');
    const [tt] = (r.to || '').split('.');
    if (ft && tt) lines.push(`  ${tt} ||--o{ ${ft} : has`);
  }
  return lines.join('\n') + '\n';
}
