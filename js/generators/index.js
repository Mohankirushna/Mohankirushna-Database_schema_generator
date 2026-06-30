// Generator registry. One entry per output tab.
// Adding a new dialect = one push() here.

import { toPostgres, toMySQL, toMariaDB, toSQLite } from './sql.js';
import { toMongoDB } from './nosql.js';
import { toPrisma, toDrizzle, toTypeORM, toMermaid } from './orm.js';
import { toGraphQL, toOpenAPI, toSeedData, toRESTDocs } from './extra.js';

export const GENERATORS = [
  { id: 'postgres', label: 'PostgreSQL', lang: 'sql',      file: 'schema.sql',        run: toPostgres },
  { id: 'mysql',    label: 'MySQL',      lang: 'sql',      file: 'schema.mysql.sql',  run: toMySQL    },
  { id: 'mariadb',  label: 'MariaDB',    lang: 'sql',      file: 'schema.mariadb.sql',run: toMariaDB  },
  { id: 'sqlite',   label: 'SQLite',     lang: 'sql',      file: 'schema.sqlite.sql', run: toSQLite   },
  { id: 'mongodb',  label: 'MongoDB',    lang: 'js',       file: 'schema.mongo.js',   run: toMongoDB  },
  { id: 'prisma',   label: 'Prisma',     lang: 'prisma',   file: 'schema.prisma',     run: toPrisma   },
  { id: 'drizzle',  label: 'Drizzle',    lang: 'ts',       file: 'schema.ts',         run: toDrizzle  },
  { id: 'typeorm',  label: 'TypeORM',    lang: 'ts',       file: 'entities.ts',       run: toTypeORM  },
  { id: 'graphql',  label: 'GraphQL',    lang: 'graphql',  file: 'schema.graphql',    run: toGraphQL  },
  { id: 'openapi',  label: 'OpenAPI',    lang: 'yaml',     file: 'openapi.yaml',      run: toOpenAPI  },
  { id: 'seeds',    label: 'Seed Data',  lang: 'sql',      file: 'seeds.sql',         run: toSeedData },
  { id: 'restdocs', label: 'REST Docs',  lang: 'markdown', file: 'api-docs.md',       run: toRESTDocs },
  { id: 'mermaid',  label: 'Mermaid',    lang: 'text',     file: 'diagram.mmd',       run: toMermaid  },
];

export function generateAll(ir) {
  const out = {};
  for (const g of GENERATORS) {
    try { out[g.id] = g.run(ir); }
    catch (e) { out[g.id] = `/* generation error: ${e.message} */`; }
  }
  return out;
}

// Return all generated outputs as a flat object { filename: content } suitable for zip.
export function allFiles(ir) {
  return Object.fromEntries(GENERATORS.map(g => {
    try { return [g.file, g.run(ir)]; }
    catch (e) { return [g.file, `/* error: ${e.message} */`]; }
  }));
}
