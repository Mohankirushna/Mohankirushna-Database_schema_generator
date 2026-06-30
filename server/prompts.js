// Server-side AI prompt contracts.

// Concrete single-line JSON example teaches small models (qwen3, llama) the exact output format.
const EXAMPLE = `{"name":"school_db","tables":[{"id":"students","name":"students","x":60,"y":80,"columns":[{"name":"id","type":"uuid","pk":true,"nullable":false,"unique":true,"default":"gen_random_uuid()"},{"name":"name","type":"varchar(150)","nullable":false},{"name":"email","type":"varchar(255)","nullable":false,"unique":true},{"name":"created_at","type":"timestamp","nullable":false,"default":"now()"}],"indexes":[],"comment":""},{"id":"teachers","name":"teachers","x":420,"y":80,"columns":[{"name":"id","type":"uuid","pk":true,"nullable":false,"unique":true,"default":"gen_random_uuid()"},{"name":"name","type":"varchar(150)","nullable":false},{"name":"email","type":"varchar(255)","nullable":false,"unique":true},{"name":"created_at","type":"timestamp","nullable":false,"default":"now()"}],"indexes":[],"comment":""},{"id":"enrollments","name":"enrollments","x":780,"y":80,"columns":[{"name":"id","type":"uuid","pk":true,"nullable":false,"unique":true,"default":"gen_random_uuid()"},{"name":"student_id","type":"uuid","nullable":false,"fk":"students.id"},{"name":"teacher_id","type":"uuid","nullable":false,"fk":"teachers.id"},{"name":"status","type":"varchar(40)","nullable":true},{"name":"created_at","type":"timestamp","nullable":false,"default":"now()"}],"indexes":[],"comment":""}],"relationships":[{"id":"r1","from":"enrollments.student_id","to":"students.id","kind":"many-to-one"},{"id":"r2","from":"enrollments.teacher_id","to":"teachers.id","kind":"many-to-one"}],"enums":[]}`;

export const GENERATE_SYSTEM =
`You are a senior database architect.
Given an app description, produce a complete production-ready database schema covering ALL tables the domain truly needs.
Do NOT just use tables the user explicitly named — infer everything required.
Examples: "school" → students, teachers, subjects, classes, enrollments, exams, marks, attendance, timetables, fees.
          "hospital" → patients, doctors, departments, appointments, prescriptions, lab_tests, billings, nurses, wards.
          "hotel" → guests, rooms, bookings, payments, hotels, amenities.

Output ONLY raw JSON — no prose, no markdown, no code fences. Start directly with '{'.
Follow this exact structure (example for a school):
${EXAMPLE}

Strict rules:
- Every table needs: id (uuid, pk=true, default=gen_random_uuid()) and created_at (timestamp, default=now())
- FK columns end in _id, type uuid, fk="parentTable.id"
- Types: uuid, varchar(n), text, int, bigint, boolean, timestamp, date, decimal(p,s), json
- Grid layout: x = 60 / 420 / 780, y = 80 first row, +280 per additional row
- Relationships array must list every FK as from="child.col" to="parent.id"
- Include 6-12 tables for a typical domain`;

export const EDIT_SYSTEM =
`You are a senior database architect editing an existing schema.
Receive the current IR JSON and an instruction.
Reply with ONLY raw JSON — no prose, no markdown, no code fences.
If structural change: {"action":"edit","ir":<full updated schema>}
If a question: {"action":"answer","text":"<plain text answer>"}
Same column/table format rules as above.`;

// convertToIR: accept qwen3's natural dict-of-tables format + infer FK relationships
function convertToIR(json) {
  let ir = json;

  // Dict format: { tableName: { columns: [...] } }  or  { tableName: ["col1","col2"] }
  if (!Array.isArray(json.tables)) {
    const tableKeys = Object.keys(json).filter(k => !['name','relationships','enums'].includes(k));
    if (tableKeys.length > 0) {
      const tables = tableKeys.map((tName, i) => {
        const def = json[tName];
        let columns = [];
        if (Array.isArray(def)) {
          columns = def.map(n => typeof n === 'string' ? { name: n, type: 'varchar(150)', nullable: true } : n);
        } else if (def && Array.isArray(def.columns)) {
          columns = def.columns;
        } else if (def && Array.isArray(def.fields)) {
          columns = def.fields;
        }
        return { id: tName, name: tName, x: 60 + (i % 3) * 360, y: 80 + Math.floor(i / 3) * 280, columns, indexes: [], comment: '' };
      });
      ir = { name: json.name || 'database', tables, relationships: json.relationships || [], enums: json.enums || [] };
    }
  }

  // Ensure required top-level fields
  ir.relationships = ir.relationships || [];
  ir.enums = ir.enums || [];

  // Build a set of all table ids/names for FK inference
  const tableIds = new Set(ir.tables.map(t => (t.id || t.name || '').toLowerCase()));
  const plural = n => n.endsWith('s') ? n : n + 's';

  // Infer FK relationships from _id columns not already linked
  const existingRels = new Set(ir.relationships.map(r => r.from));
  let relIdx = ir.relationships.length;

  for (const table of ir.tables) {
    const tId = table.id || table.name;
    for (const col of (table.columns || [])) {
      if (!col.name.endsWith('_id')) continue;
      if (col.fk || col.references || col.foreign_key) continue; // already has FK

      const base = col.name.replace(/_id$/, '');
      // Try plural then singular to find the parent table
      const parentId = tableIds.has(plural(base)) ? plural(base) : (tableIds.has(base) ? base : null);
      if (!parentId) continue;

      // Set the fk property on the column
      col.fk = `${parentId}.id`;

      // Add relationship if not already present
      const fromKey = `${tId}.${col.name}`;
      if (!existingRels.has(fromKey)) {
        ir.relationships.push({
          id: `r${++relIdx}`,
          from: fromKey,
          to: `${parentId}.id`,
          kind: 'many-to-one',
        });
        existingRels.add(fromKey);
      }
    }
  }

  return ir;
}

export function extractJSON(raw) {
  if (!raw) throw new Error('empty response');
  // Strip qwen3 chain-of-thought thinking blocks
  let s = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  // Strip markdown code fences
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const start = s.indexOf('{'), end = s.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('no JSON object found in AI response');
  const parsed = JSON.parse(s.slice(start, end + 1));
  return convertToIR(parsed);
}
