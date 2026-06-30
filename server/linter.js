// Schema linter: validates an IR and returns an array of { level, code, message, table?, column? }.
// Pure function — no I/O.

const SQL_RESERVED = new Set([
  'select','from','where','table','column','index','order','group','by','join',
  'inner','outer','left','right','on','as','and','or','not','null','true','false',
  'insert','update','delete','create','drop','alter','add','set','values','into',
  'primary','key','foreign','references','unique','default','constraint','check',
  'with','having','union','all','distinct','case','when','then','else','end',
  'limit','offset','like','in','between','is','exists','count','sum','max','min','avg',
]);

export function lint(ir) {
  const issues = [];
  const w = (code, message, table, column) => issues.push({ level: 'warning', code, message, table, column });
  const e = (code, message, table, column) => issues.push({ level: 'error', code, message, table, column });
  const i = (code, message, table, column) => issues.push({ level: 'info', code, message, table, column });

  const tableIds = new Set(ir.tables.map(t => t.id));
  const tableNames = new Set(ir.tables.map(t => t.name));

  // ── Table-level checks ───────────────────────────────────────────────────
  for (const t of ir.tables) {
    // reserved name
    if (SQL_RESERVED.has(t.name.toLowerCase())) {
      e('RESERVED_TABLE_NAME', `"${t.name}" is a reserved SQL keyword — rename it.`, t.id);
    }

    // no primary key
    if (!t.columns.some(c => c.pk)) {
      e('NO_PRIMARY_KEY', `Table "${t.name}" has no primary key.`, t.id);
    }

    // no columns
    if (!t.columns.length) {
      e('EMPTY_TABLE', `Table "${t.name}" has no columns.`, t.id);
    }

    // too wide (> 30 cols suggests denormalization)
    if (t.columns.length > 30) {
      w('WIDE_TABLE', `Table "${t.name}" has ${t.columns.length} columns — consider normalizing.`, t.id);
    }

    // missing created_at
    if (!t.columns.some(c => c.name === 'created_at')) {
      i('NO_CREATED_AT', `Table "${t.name}" has no "created_at" timestamp column.`, t.id);
    }

    const colNames = new Set();
    for (const c of t.columns) {
      // duplicate column names
      if (colNames.has(c.name)) {
        e('DUPLICATE_COLUMN', `Duplicate column "${c.name}" in "${t.name}".`, t.id, c.name);
      }
      colNames.add(c.name);

      // reserved column name
      if (SQL_RESERVED.has(c.name.toLowerCase())) {
        e('RESERVED_COLUMN_NAME', `"${t.name}.${c.name}" is a reserved SQL keyword.`, t.id, c.name);
      }

      // FK points to unknown table
      if (c.fk) {
        const [refTable] = c.fk.split('.');
        if (!tableIds.has(refTable)) {
          e('BROKEN_FK', `"${t.name}.${c.name}" references unknown table "${refTable}".`, t.id, c.name);
        }
        // FK col not indexed
        const hasIndex = (t.indexes || []).some(ix => ix.columns[0] === c.name);
        if (!hasIndex) {
          w('UNINDEXED_FK', `Foreign key "${t.name}.${c.name}" has no index — add one for JOIN performance.`, t.id, c.name);
        }
      }

      // nullable PK
      if (c.pk && c.nullable) {
        e('NULLABLE_PK', `Primary key "${t.name}.${c.name}" should not be nullable.`, t.id, c.name);
      }

      // uuid pk without auto-generation
      if (c.pk && c.type === 'uuid' && !c.default) {
        w('UUID_NO_DEFAULT', `"${t.name}.${c.name}" is a UUID PK with no default — add gen_random_uuid() or similar.`, t.id, c.name);
      }

      // email col without unique
      if (c.name === 'email' && !c.unique) {
        w('EMAIL_NOT_UNIQUE', `"${t.name}.email" is not marked UNIQUE — is that intentional?`, t.id, c.name);
      }

      // storing password in plaintext-sounding column
      if (/^password$/.test(c.name.toLowerCase())) {
        w('PLAIN_PASSWORD_COL', `Column "${t.name}.password" — ensure you store a hash, not a plaintext password.`, t.id, c.name);
      }
    }
  }

  // ── Relationship checks ──────────────────────────────────────────────────
  for (const r of ir.relationships) {
    const [ft] = (r.from || '').split('.');
    const [tt] = (r.to || '').split('.');
    if (!tableIds.has(ft)) e('BROKEN_REL', `Relationship "from" references unknown table "${ft}".`);
    if (!tableIds.has(tt)) e('BROKEN_REL', `Relationship "to" references unknown table "${tt}".`);
  }

  // ── Global checks ────────────────────────────────────────────────────────
  if (ir.tables.length > 50) {
    w('LARGE_SCHEMA', `Schema has ${ir.tables.length} tables — consider splitting into microservice schemas.`);
  }

  // missing indexes on high-cardinality text lookups (heuristic: 'name','title','code' cols not indexed)
  for (const t of ir.tables) {
    const highCard = t.columns.filter(c =>
      ['name','title','code','slug','username'].includes(c.name) && !c.unique &&
      !(t.indexes || []).some(ix => ix.columns.includes(c.name)));
    for (const c of highCard) {
      i('CONSIDER_INDEX', `"${t.name}.${c.name}" is often filtered/sorted — consider adding an index.`, t.id, c.name);
    }
  }

  return issues;
}
