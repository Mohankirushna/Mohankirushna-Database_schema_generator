// Reverse-engineer a SQL DDL string back into a Schema IR.
// Handles PostgreSQL / MySQL / SQLite dialects.
// Uses parenthesis-counting body extraction so types like VARCHAR(255) don't confuse the parser.

export function parseSQLtoIR(sql, name = 'imported') {
  const tables = [];
  const relationships = [];

  // strip -- comments and /* */ blocks
  let s = sql.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');

  // find each CREATE TABLE … and extract its body via paren-counting
  const createRx = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"']?(\w+)[`"']?\s*\(/gi;
  let m;
  let col = 0;

  while ((m = createRx.exec(s)) !== null) {
    const tname = m[1].toLowerCase();
    // extract balanced body starting just after the opening `(`
    const body = extractBody(s, createRx.lastIndex - 1);
    if (!body) continue;

    const { columns, indexes, fks } = parseBody(body);

    // Add relationships from standalone FK constraints
    fks.forEach((fk, i) => {
      relationships.push({ id: `r_${tname}_${i}`, from: `${tname}.${fk.col}`, to: fk.ref, kind: 'many-to-one' });
    });

    // Also add relationships from inline REFERENCES on columns
    for (const c of columns) {
      if (c.fk) {
        const from = `${tname}.${c.name}`;
        if (!relationships.some(r => r.from === from)) {
          relationships.push({ id: `r_${tname}_${c.name}`, from, to: c.fk, kind: 'many-to-one' });
        }
      }
    }

    tables.push({
      id: tname, name: tname,
      x: 60 + (col % 3) * 360,
      y: 80 + Math.floor(col / 3) * 280,
      columns, indexes, comment: '',
    });
    col++;
  }

  return { name, tables, relationships, enums: [] };
}

// Extract the content between the opening `(` at pos and its matching `)`.
function extractBody(s, openPos) {
  let depth = 0, i = openPos;
  let start = -1;
  while (i < s.length) {
    if (s[i] === '(') { depth++; if (start === -1) start = i + 1; }
    else if (s[i] === ')') { depth--; if (depth === 0) return s.slice(start, i); }
    i++;
  }
  return null; // unbalanced
}

function parseBody(body) {
  const columns = [];
  const indexes = [];
  const fks = [];
  const pks = new Set();

  // find standalone PRIMARY KEY constraints
  const pkRx = /PRIMARY\s+KEY\s*\(([^)]+)\)/gi;
  let pm;
  while ((pm = pkRx.exec(body)) !== null) {
    pm[1].split(',').map(c => c.trim().replace(/[`"']/g, '')).forEach(c => pks.add(c));
  }

  // find standalone FOREIGN KEY constraints
  const fkRx = /FOREIGN\s+KEY\s*\(([^)]+)\)\s+REFERENCES\s+[`"']?(\w+)[`"']?\s*\(([^)]+)\)/gi;
  let fkm;
  while ((fkm = fkRx.exec(body)) !== null) {
    fks.push({
      col: fkm[1].trim().replace(/[`"']/g, ''),
      ref: `${fkm[2].toLowerCase()}.${fkm[3].trim().replace(/[`"']/g, '')}`,
    });
  }

  // split body into individual column/constraint definitions by comma at depth-0
  const lines = splitAtTopComma(body);
  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    if (/^(PRIMARY\s+KEY|UNIQUE\s+(?:KEY|INDEX)|KEY\s+|INDEX\s+|FOREIGN\s+KEY|CONSTRAINT|CHECK)/i.test(t)) {
      const idxRx = /(?:UNIQUE\s+)?(?:KEY|INDEX)\s+[`"']?(\w+)[`"']?\s*\(([^)]+)\)/i;
      const im = idxRx.exec(t);
      if (im) indexes.push({ name: im[1], columns: im[2].split(',').map(c => c.trim().replace(/[`"']/g, '')), unique: /UNIQUE/i.test(t), type: 'btree' });
      continue;
    }
    const col = parseColumn(t, pks);
    if (col) columns.push(col);
  }

  return { columns, indexes, fks };
}

// Split a body string by top-level commas (ignores commas inside parens).
function splitAtTopComma(body) {
  const lines = [];
  let depth = 0, current = '';
  for (const ch of body) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { lines.push(current); current = ''; }
    else current += ch;
  }
  if (current.trim()) lines.push(current);
  return lines;
}

function parseColumn(line, pks) {
  // match: [backtick/quote] name [backtick/quote] TYPE[(args)] rest…
  const m = /^[`"']?(\w+)[`"']?\s+(\w+(?:\s*\([^)]*\))?)(.*)/i.exec(line.trim());
  if (!m) return null;
  const name = m[1];
  const type = normalizeType(m[2] + (m[2].includes('(') ? '' : ''));
  const rest = m[3];

  const pk       = pks.has(name) || /\bPRIMARY\s+KEY\b/i.test(rest);
  const nullable = !/\bNOT\s+NULL\b/i.test(rest) && !pk;
  const unique   = /\bUNIQUE\b/i.test(rest) || pk;
  const defM     = /DEFAULT\s+(\S+)/i.exec(rest);
  const def      = defM ? defM[1].replace(/^'|'$/g, '') : undefined;
  const refM     = /REFERENCES\s+[`"']?(\w+)[`"']?\s*\(([^)]+)\)/i.exec(rest);
  const fk       = refM ? `${refM[1].toLowerCase()}.${refM[2].trim()}` : undefined;

  return {
    name, type, pk, nullable, unique,
    ...(def !== undefined ? { default: def } : {}),
    ...(fk ? { fk } : {}),
  };
}

// Normalise a raw SQL type token (e.g. "VARCHAR(255)" or "TINYINT(1)") to our neutral form.
function normalizeType(raw) {
  const t = raw.trim();
  // extract base and optional args
  const m = /^(\w+)(?:\s*\(([^)]*)\))?/i.exec(t);
  if (!m) return t.toLowerCase();
  const base = m[1].toLowerCase();
  const args = m[2] ? m[2].trim() : null;
  switch (base) {
    case 'int': case 'integer': case 'mediumint': return 'int';
    case 'bigint': return 'bigint';
    case 'smallint': case 'tinyint': {
      if (args === '1') return 'boolean';
      return 'int';
    }
    case 'bool': case 'boolean': return 'boolean';
    case 'varchar': case 'character':
      return args ? `varchar(${args})` : 'varchar(255)';
    case 'char':
      if (args === '36') return 'uuid';
      return args ? `varchar(${args})` : 'varchar(1)';
    case 'text': case 'longtext': case 'mediumtext': case 'tinytext': return 'text';
    case 'decimal': case 'numeric': case 'money':
      return args ? `decimal(${args})` : 'decimal(10,2)';
    case 'float': case 'double': case 'real': return 'float';
    case 'uuid': return 'uuid';
    case 'timestamp': case 'datetime': return 'timestamp';
    case 'date': return 'date';
    case 'time': return 'varchar(8)';
    case 'json': case 'jsonb': return 'json';
    case 'blob': case 'bytea': return 'text';
    default: return base;
  }
}
