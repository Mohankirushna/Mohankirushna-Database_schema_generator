// Prompt contracts shared by every live provider. The model's only job is NL <-> IR.

export const IR_SPEC = `You output ONLY a JSON object (no prose, no markdown fences) matching:
{
  "name": string,
  "tables": [
    { "id": string, "name": string, "x": number, "y": number,
      "columns": [
        { "name": string, "type": string, "pk"?: boolean, "nullable"?: boolean,
          "unique"?: boolean, "default"?: string, "fk"?: "table.column" }
      ] }
  ],
  "relationships": [
    { "id": string, "from": "table.column", "to": "table.column",
      "kind": "many-to-one"|"one-to-one"|"many-to-many" }
  ]
}
Rules:
- Use dialect-neutral types: uuid, varchar(n), text, int, bigint, boolean, timestamp, date, decimal(p,s), json.
- Every table has a primary key "id" of type uuid with default "gen_random_uuid()".
- Add "created_at" timestamp default "now()" where sensible.
- Foreign key columns end in "_id" and set "fk" to "parentTable.id".
- Lay tables out on a grid (x: 60,430,800; y rows of 280) so they don't overlap.`;

export const GENERATE_SYSTEM = `You are a senior database architect. Convert the user's description of an application into a database schema.\n${IR_SPEC}`;

export const EDIT_SYSTEM = `You are a senior database architect editing an existing schema.
You receive the current schema IR and an instruction.
Decide if the instruction changes the structure or just asks a question.
Respond with ONLY a JSON object (no fences):
{ "action": "edit", "ir": <full updated IR> }   // for structural changes
OR
{ "action": "answer", "text": <string> }          // for questions
${IR_SPEC}`;

// Robustly pull a JSON object out of a model response that may contain prose/fences.
export function extractJSON(raw) {
  if (!raw) throw new Error('empty response');
  let s = raw.trim();
  // strip ```json fences
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('no JSON object found');
  const slice = s.slice(start, end + 1);
  return JSON.parse(slice);
}
