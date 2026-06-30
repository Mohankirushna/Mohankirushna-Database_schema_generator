// Server-side schema builder: given a list of table names, builds a full IR with
// rich columns, PKs, FKs, and relationships. Mirrors offline.js COMMON_FIELDS but
// runs on the server so we can use it after an AI table-name query.

import { EXTRA_FIELDS, EXTRA_LINKS } from './domains.js';

const BASE_FIELDS = {
  // Auth / people
  users:         ['email:varchar(255):unique', 'name:varchar(120)', 'password_hash:varchar(255)', 'role:varchar(40)'],
  customers:     ['email:varchar(255):unique', 'name:varchar(150)', 'phone:varchar(20)'],
  members:       ['email:varchar(255):unique', 'name:varchar(150)', 'phone:varchar(20)'],
  admins:        ['email:varchar(255):unique', 'name:varchar(120)', 'role:varchar(40)'],

  // Commerce
  products:      ['name:varchar(200)', 'description:text', 'price:decimal(10,2)', 'stock:int', 'sku:varchar(60):unique'],
  orders:        ['status:varchar(40)', 'total:decimal(10,2)'],
  order_items:   ['quantity:int', 'unit_price:decimal(10,2)'],
  carts:         ['status:varchar(20)'],
  payments:      ['amount:decimal(10,2)', 'method:varchar(40)', 'status:varchar(40)', 'transaction_id:varchar(100)'],
  invoices:      ['amount:decimal(10,2)', 'status:varchar(40)', 'due_date:date'],
  coupons:       ['code:varchar(40):unique', 'discount:decimal(5,2)', 'expires_at:timestamp'],
  shipments:     ['carrier:varchar(80)', 'tracking_no:varchar(100)', 'shipped_at:timestamp'],
  categories:    ['name:varchar(120)', 'slug:varchar(120):unique', 'description:text'],
  reviews:       ['rating:int', 'comment:text', 'approved:boolean'],

  // Healthcare
  patients:      ['name:varchar(150)', 'date_of_birth:date', 'phone:varchar(20)', 'email:varchar(255)', 'blood_group:varchar(5)'],
  doctors:       ['name:varchar(150)', 'specialization:varchar(100)', 'phone:varchar(20)', 'license_no:varchar(60):unique'],
  nurses:        ['name:varchar(150)', 'license_no:varchar(60)', 'shift:varchar(20)'],
  staff:         ['name:varchar(150)', 'role:varchar(60)', 'email:varchar(255)'],
  departments:   ['name:varchar(150)', 'floor:varchar(20)', 'phone:varchar(20)'],
  appointments:  ['scheduled_at:timestamp', 'status:varchar(40)', 'notes:text', 'duration_minutes:int'],
  prescriptions: ['medication:varchar(150)', 'dosage:varchar(80)', 'duration_days:int', 'notes:text'],
  diagnoses:     ['description:text', 'icd_code:varchar(20)', 'diagnosed_at:date'],
  treatments:    ['description:text', 'start_date:date', 'end_date:date', 'cost:decimal(10,2)'],
  lab_tests:     ['test_name:varchar(150)', 'result:text', 'status:varchar(40)', 'tested_at:timestamp'],
  billings:      ['amount:decimal(10,2)', 'status:varchar(40)', 'paid_at:timestamp'],
  wards:         ['name:varchar(100)', 'capacity:int', 'floor:varchar(20)'],
  beds:          ['room_no:varchar(20)', 'status:varchar(20)'],
  medical_records: ['chief_complaint:text', 'notes:text', 'visit_date:date'],

  // Education
  students:      ['name:varchar(150)', 'email:varchar(255):unique', 'roll_no:varchar(40):unique', 'date_of_birth:date', 'enrollment_date:date', 'grade_level:varchar(20)', 'phone:varchar(20)'],
  teachers:      ['name:varchar(150)', 'email:varchar(255):unique', 'employee_id:varchar(40):unique', 'phone:varchar(20)', 'qualification:varchar(150)'],
  instructors:   ['name:varchar(150)', 'email:varchar(255):unique', 'bio:text'],
  subjects:      ['name:varchar(150)', 'code:varchar(20):unique', 'description:text', 'credits:int'],
  courses:       ['title:varchar(200)', 'description:text', 'credits:int', 'code:varchar(20):unique'],
  classes:       ['name:varchar(100)', 'section:varchar(10)', 'room:varchar(40)', 'academic_year:varchar(20)'],
  enrollments:   ['status:varchar(40)', 'enrolled_at:date'],
  exams:         ['title:varchar(200)', 'exam_date:date', 'duration_minutes:int', 'max_marks:decimal(5,2)', 'type:varchar(40)'],
  marks:         ['marks_obtained:decimal(5,2)', 'max_marks:decimal(5,2)', 'grade:varchar(5)', 'remarks:text'],
  results:       ['total_marks:decimal(6,2)', 'percentage:decimal(5,2)', 'grade:varchar(5)', 'status:varchar(20)', 'published_at:timestamp'],
  assignments:   ['title:varchar(200)', 'description:text', 'due_date:date', 'max_score:decimal(5,2)'],
  grades:        ['score:decimal(5,2)', 'letter:varchar(5)', 'graded_at:date'],
  timetables:    ['day_of_week:varchar(15)', 'start_time:varchar(10)', 'end_time:varchar(10)', 'room:varchar(40)'],
  attendance:    ['date:date', 'status:varchar(20)', 'remarks:text'],
  fees:          ['amount:decimal(10,2)', 'due_date:date', 'paid_at:timestamp', 'status:varchar(40)', 'type:varchar(60)'],
  schools:       ['name:varchar(150)', 'address:varchar(255)', 'phone:varchar(20)', 'email:varchar(255)', 'principal:varchar(150)'],
  classrooms:    ['room_no:varchar(20)', 'capacity:int', 'floor:varchar(20)'],

  // Library
  books:         ['title:varchar(255)', 'isbn:varchar(20):unique', 'copies:int', 'published_year:int'],
  authors:       ['name:varchar(150)', 'bio:text', 'nationality:varchar(80)'],
  borrows:       ['borrowed_at:timestamp', 'due_date:date', 'returned_at:timestamp'],
  loans:         ['borrowed_at:timestamp', 'due_date:date', 'returned_at:timestamp'],
  librarians:    ['name:varchar(150)', 'email:varchar(255):unique'],
  genres:        ['name:varchar(80):unique'],
  publishers:    ['name:varchar(150)', 'country:varchar(80)'],

  // Restaurant / Food
  restaurants:   ['name:varchar(150)', 'address:varchar(255)', 'phone:varchar(20)', 'cuisine:varchar(80)'],
  menus:         ['name:varchar(150)', 'description:text', 'available:boolean'],
  menu_items:    ['name:varchar(150)', 'price:decimal(10,2)', 'category:varchar(80)', 'available:boolean'],
  dishes:        ['name:varchar(150)', 'price:decimal(10,2)', 'description:text'],
  reservations:  ['reserved_at:timestamp', 'party_size:int', 'status:varchar(40)'],

  // Hotel / Travel
  hotels:        ['name:varchar(150)', 'address:varchar(255)', 'stars:int', 'phone:varchar(20)'],
  rooms:         ['number:varchar(20)', 'type:varchar(40)', 'price_per_night:decimal(10,2)', 'status:varchar(20)'],
  bookings:      ['check_in:date', 'check_out:date', 'status:varchar(40)', 'total:decimal(10,2)'],
  guests:        ['name:varchar(150)', 'email:varchar(255)', 'passport_no:varchar(40)', 'phone:varchar(20)'],
  flights:       ['flight_no:varchar(20):unique', 'origin:varchar(4)', 'destination:varchar(4)', 'departs_at:timestamp', 'arrives_at:timestamp'],

  // Content / Blog
  posts:         ['title:varchar(255)', 'body:text', 'published:boolean', 'slug:varchar(255):unique'],
  comments:      ['body:text', 'approved:boolean'],
  tags:          ['name:varchar(80):unique', 'slug:varchar(80):unique'],
  articles:      ['title:varchar(255)', 'body:text', 'published:boolean', 'slug:varchar(255):unique'],
  media:         ['filename:varchar(255)', 'url:text', 'mime_type:varchar(100)', 'size:int'],

  // Project / Task management
  projects:      ['name:varchar(150)', 'description:text', 'status:varchar(40)', 'deadline:date'],
  tasks:         ['title:varchar(200)', 'done:boolean', 'due_date:date', 'priority:varchar(20)', 'description:text'],
  milestones:    ['title:varchar(200)', 'due_date:date', 'completed:boolean'],
  teams:         ['name:varchar(150)', 'description:text'],
  sprints:       ['name:varchar(100)', 'start_date:date', 'end_date:date', 'status:varchar(40)'],
  bugs:          ['title:varchar(200)', 'severity:varchar(20)', 'status:varchar(40)', 'description:text'],

  // SaaS / Multi-tenant
  organizations: ['name:varchar(150)', 'slug:varchar(120):unique', 'plan:varchar(60)'],
  workspaces:    ['name:varchar(150)', 'slug:varchar(120):unique'],
  subscriptions: ['plan:varchar(60)', 'status:varchar(40)', 'expires_at:timestamp'],
  plans:         ['name:varchar(80)', 'price:decimal(10,2)', 'features:json'],

  // Generic
  notifications: ['body:text', 'read:boolean', 'type:varchar(60)'],
  messages:      ['body:text', 'read:boolean'],
  events:        ['title:varchar(200)', 'description:text', 'starts_at:timestamp', 'ends_at:timestamp'],
  tickets:       ['subject:varchar(200)', 'status:varchar(40)', 'priority:varchar(20)', 'body:text'],
  addresses:     ['line1:varchar(200)', 'city:varchar(100)', 'country:varchar(80)', 'zip:varchar(20)'],
  logs:          ['action:varchar(100)', 'ip:varchar(45)', 'details:json'],
  settings:      ['key:varchar(100):unique', 'value:text'],
  roles:         ['name:varchar(80):unique', 'permissions:json'],
  permissions:   ['name:varchar(80):unique', 'resource:varchar(80)', 'action:varchar(40)'],
  files:         ['filename:varchar(255)', 'url:text', 'size:int', 'mime_type:varchar(100)'],
  items:         ['name:varchar(150)', 'description:text', 'price:decimal(10,2)'],
  reports:       ['title:varchar(200)', 'status:varchar(40)', 'data:json'],
  coupons_used:  ['used_at:timestamp'],
  amenities:     ['name:varchar(100)', 'description:text'],
  donor:         ['name:varchar(150)', 'email:varchar(255)', 'phone:varchar(20)'],
  donations:     ['amount:decimal(10,2)', 'donated_at:timestamp', 'method:varchar(40)'],
  campaigns:     ['name:varchar(150)', 'goal:decimal(10,2)', 'raised:decimal(10,2)', 'ends_at:timestamp'],
};

// Merge in the extra domain field definitions (banking, fitness, real-estate, events, HR)
const COMMON_FIELDS = { ...BASE_FIELDS, ...EXTRA_FIELDS };

function plural(word) {
  if (!word) return word;
  if (/ies$|ses$|xes$|zes$|ches$|shes$|ss$/.test(word)) return word;
  if (/s$/.test(word)) return word;
  if (/y$/.test(word)) return word.replace(/y$/, 'ies');
  return word + 's';
}

function uid() { return 'r' + Math.random().toString(36).slice(2, 8); }

function makeTable(name, i) {
  const key = name.toLowerCase().replace(/[\s-]+/g, '_').replace(/[^a-z0-9_]/g, '');
  const fields = COMMON_FIELDS[key] || COMMON_FIELDS[plural(key)] || ['name:varchar(150)'];
  const columns = [
    { name: 'id', type: 'uuid', pk: true, nullable: false, unique: true, default: 'gen_random_uuid()' },
  ];
  for (const f of fields) {
    const parts = f.split(':');
    const [fname, ftype, flag] = parts;
    columns.push({ name: fname, type: ftype, pk: false, nullable: flag !== 'unique', unique: flag === 'unique' });
  }
  columns.push({ name: 'created_at', type: 'timestamp', nullable: false, default: 'now()' });
  return {
    id: key, name: key,
    x: 60 + (i % 3) * 360,
    y: 80 + Math.floor(i / 3) * 280,
    columns, indexes: [], comment: '',
  };
}

// Known parent→child relationships: linkTo(child, parent)
const KNOWN_LINKS = [
  // Healthcare
  ['appointments','patients'],['appointments','doctors'],
  ['prescriptions','patients'],['prescriptions','doctors'],
  ['diagnoses','patients'],['billings','patients'],
  ['treatments','patients'],['lab_tests','patients'],
  ['medical_records','patients'],['beds','wards'],
  ['doctors','departments'],['nurses','departments'],['wards','departments'],
  ['appointments','departments'],['lab_tests','doctors'],
  // Education
  ['enrollments','students'],['enrollments','courses'],
  ['enrollments','classes'],['enrollments','subjects'],
  ['marks','students'],['marks','exams'],['marks','subjects'],
  ['results','students'],['results','exams'],
  ['grades','students'],['grades','subjects'],
  ['assignments','subjects'],['assignments','courses'],
  ['exams','subjects'],['exams','classes'],
  ['courses','teachers'],['subjects','teachers'],
  ['classes','teachers'],
  ['timetables','classes'],['timetables','subjects'],['timetables','teachers'],
  ['attendance','students'],['attendance','classes'],
  ['fees','students'],
  ['students','schools'],['teachers','schools'],['classes','schools'],['departments','schools'],
  // Library
  ['borrows','members'],['borrows','books'],
  ['loans','members'],['loans','books'],
  ['books','authors'],['books','genres'],
  // Restaurant
  ['orders','customers'],['orders','menus'],
  ['menu_items','menus'],['dishes','menus'],
  ['reservations','customers'],['reservations','guests'],
  // Hotel
  ['rooms','hotels'],
  ['bookings','guests'],['bookings','rooms'],['bookings','hotels'],
  ['reservations','rooms'],['reservations','hotels'],
  ['payments','bookings'],['payments','reservations'],
  ['payments','orders'],
  // Commerce
  ['orders','users'],['orders','customers'],
  ['order_items','orders'],['order_items','products'],
  ['reviews','users'],['reviews','products'],
  ['shipments','orders'],['invoices','orders'],
  ['carts','users'],['products','categories'],
  // Project
  ['tasks','projects'],['tasks','users'],
  ['milestones','projects'],['sprints','projects'],
  ['bugs','projects'],['bugs','users'],
  // SaaS
  ['workspaces','organizations'],['subscriptions','organizations'],
  // Content
  ['comments','posts'],['comments','users'],['comments','articles'],
  ['posts','users'],['articles','users'],
  // Generic
  ['notifications','users'],['messages','users'],
  ['tickets','users'],['files','users'],
  ['addresses','users'],['addresses','customers'],
  // Donations
  ['donations','donor'],['donations','campaigns'],
];

export function buildIR(tableNames, schemaName = 'database', opts = {}) {
  // Normalise and dedup
  const seen = new Set();
  const names = [];
  for (const raw of tableNames) {
    const key = raw.toLowerCase().replace(/[\s-]+/g, '_').replace(/[^a-z0-9_]/g, '').trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    names.push(key);
  }

  const tables = names.map((n, i) => makeTable(n, i));
  const ids = new Set(tables.map(t => t.id));
  const rels = [];

  const addedLinks = new Set();
  function linkTo(childId, parentId) {
    if (!ids.has(childId) || !ids.has(parentId)) return;
    const key = `${childId}→${parentId}`;
    if (addedLinks.has(key)) return;
    addedLinks.add(key);

    const child = tables.find(t => t.id === childId);
    const parentSingular = parentId.replace(/ies$/, 'y').replace(/s$/, '');
    const fkName = parentSingular + '_id';

    if (!child.columns.some(c => c.name === fkName)) {
      // Insert FK after id column
      child.columns.splice(1, 0, { name: fkName, type: 'uuid', nullable: false, fk: `${parentId}.id` });
      rels.push({ id: uid(), from: `${childId}.${fkName}`, to: `${parentId}.id`, kind: 'many-to-one' });
    }
  }

  // Apply all known domain links
  for (const [child, parent] of [...KNOWN_LINKS, ...EXTRA_LINKS]) linkTo(child, parent);

  // Generic: anything with users / customers as owner
  for (const t of tables) {
    if (t.id === 'users' || t.id === 'customers') continue;
    if (/review|comment|post|article|task|invoice|ticket|message|notification|file|address|subscription/.test(t.id)) {
      if (ids.has('users')) linkTo(t.id, 'users');
    }
  }

  // ── Generic name-based inference (for novel AI-generated tables) ──────────────
  // If table B's name contains another table A's singular form, B belongs to A.
  // e.g. plants + plant_history → plant_history.plant_id → plants.id
  //      plants + watering_schedule (no match) stays unlinked unless a child-suffix
  //      table is detected below.
  const singularOf = id => id.replace(/ies$/, 'y').replace(/s$/, '');
  for (const child of tables) {
    for (const parent of tables) {
      if (child.id === parent.id) continue;
      const ps = singularOf(parent.id);
      if (ps.length < 3) continue;
      // child name contains parent singular as a whole word/segment
      const re = new RegExp(`(^|_)${ps}(_|$)`);
      if (re.test(child.id)) linkTo(child.id, parent.id);
    }
  }

  // Child-suffix tables (_log, _history, _record, _schedule, _item, _detail) with
  // no parent yet → link to the most likely "main" entity (first non-user table).
  const OWNER_TABLES = ['users','user','customers','customer','members','member',
    'accounts','account','owners','owner','clients','client'];
  // Prefix match so "category"/"categories", "tags", "statuses", "types" all count.
  const LOOKUP_RE = /^(categor|genre|tag|label|status|type|brand|kind)/;
  const mainEntity = tables.find(t => !OWNER_TABLES.includes(t.id) && !LOOKUP_RE.test(t.id))
    || tables.find(t => !OWNER_TABLES.includes(t.id));
  if (mainEntity) {
    for (const t of tables) {
      if (t.id === mainEntity.id) continue;
      const hasFk = t.columns.some(c => c.fk);
      if (!hasFk && /(_log|_logs|_history|_record|_records|_schedule|_item|_items|_detail|_details|_entry|_entries)$/.test(t.id)) {
        linkTo(t.id, mainEntity.id);
      }
    }
  }

  // ── Generous linking (novel AI domains only) ─────────────────────────────────
  // Known domains already have rich KNOWN_LINKS, so we only do this for AI-built
  // schemas where owner/lookup tables (user, category, tag) would otherwise float.
  const isParent = id => rels.some(r => r.to.startsWith(id + '.'));
  if (opts.generous) {
    const ownerTable  = tables.find(t => OWNER_TABLES.includes(t.id));
    const lookupTables = tables.filter(t => LOOKUP_RE.test(t.id));

    // Primary entities (the main table + anything already referenced as a parent)
    // get an owner FK and a FK to each lookup table.
    for (const t of tables) {
      if (OWNER_TABLES.includes(t.id) || LOOKUP_RE.test(t.id)) continue;
      const isPrimary = t.id === mainEntity?.id || isParent(t.id);
      if (!isPrimary) continue;
      if (ownerTable) linkTo(t.id, ownerTable.id);
      for (const lk of lookupTables) linkTo(t.id, lk.id);
    }
  }

  // ── Always-on floater connector (direction-aware) ────────────────────────────
  // Any table still with no relationship at all gets connected. "Container" and
  // "lookup" tables (school, department, category, …) become PARENTS — the main
  // entity links to them; everything else is treated as a child of the main entity.
  const CONTAINER_RE = /^(school|college|university|organi[sz]ation|company|department|branch|store|shop|ward|hotel|restaurant|library|clinic|campus|office|team|club|group|warehouse|venue)s?$/;
  if (mainEntity) {
    for (const t of tables) {
      if (t.id === mainEntity.id) continue;
      const connected = t.columns.some(c => c.fk) || isParent(t.id);
      if (connected) continue;
      if (LOOKUP_RE.test(t.id) || CONTAINER_RE.test(t.id)) {
        linkTo(mainEntity.id, t.id);   // container/lookup is the PARENT
      } else {
        linkTo(t.id, mainEntity.id);   // otherwise it's a child of the main entity
      }
    }
  }

  return { name: schemaName, tables, relationships: rels, enums: [] };
}

// Parse a comma/newline/bullet list of table names from AI output.
// Handles qwen3 rambling: takes content after the last </think> tag, and if the
// model wrote prose, grabs the last line that looks like a comma-separated list.
export function parseTableList(raw) {
  let s = raw || '';
  // qwen3 often closes its reasoning with </think> then gives the real answer
  if (s.includes('</think>')) s = s.split('</think>').pop();
  // If there are multiple lines, prefer the last line containing commas (the answer)
  const commaLines = s.split('\n').map(l => l.trim()).filter(l => l.includes(',') && !/[.:?]$/.test(l));
  if (commaLines.length) s = commaLines[commaLines.length - 1];

  return s
    .split(/[\n,;•|\/]+/)
    .map(x => x.trim().toLowerCase()
      .replace(/^[-*\d.\s]+/, '')         // strip leading bullets/numbers
      .replace(/[^a-z0-9_\s]/g, '')
      .replace(/\s+/g, '_')
      .replace(/\b(?:table|entity|model|and|the|a|an)\b/g, '')
      .replace(/_+/g, '_').replace(/^_|_$/g, '')
      .trim())
    .filter(x => x.length >= 2 && x.length <= 40 && !/^\d+$/.test(x));
}

// Pull explicitly-named entities out of the user's sentence, e.g.
// "...with teachers, subjects and marks" → ['teachers','subjects','marks'].
// Only returns words that are known table types (in COMMON_FIELDS), to avoid noise.
export function extractNamedEntities(prompt) {
  const text = ' ' + prompt.toLowerCase() + ' ';
  const found = [];
  for (const key of Object.keys(COMMON_FIELDS)) {
    const singular = key.replace(/ies$/, 'y').replace(/s$/, '');
    const re = new RegExp(`\\b(${key}|${singular})s?\\b`);
    if (re.test(text)) found.push(key);
  }
  return [...new Set(found)];
}
