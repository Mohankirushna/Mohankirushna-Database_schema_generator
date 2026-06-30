// Rule-based, fully offline NL -> IR engine. No network needed.
// Recognises common entity nouns across 8+ domains, parses "with X, Y, Z" lists,
// and applies domain templates for well-known app types.

import { SAMPLES } from '../samples.js';
import { uid } from '../state.js';

const COMMON_FIELDS = {
  // Auth / people
  users:         ['email:varchar(255):unique', 'name:varchar(120)', 'password_hash:varchar(255)'],
  user:          ['email:varchar(255):unique', 'name:varchar(120)', 'password_hash:varchar(255)'],
  customers:     ['email:varchar(255):unique', 'name:varchar(150)', 'phone:varchar(20)'],
  customer:      ['email:varchar(255):unique', 'name:varchar(150)', 'phone:varchar(20)'],
  members:       ['email:varchar(255):unique', 'name:varchar(150)', 'phone:varchar(20)'],
  member:        ['email:varchar(255):unique', 'name:varchar(150)', 'phone:varchar(20)'],
  admins:        ['email:varchar(255):unique', 'name:varchar(120)', 'role:varchar(40)'],

  // Commerce
  products:      ['name:varchar(200)', 'description:text', 'price:decimal(10,2)', 'stock:int'],
  product:       ['name:varchar(200)', 'description:text', 'price:decimal(10,2)', 'stock:int'],
  orders:        ['status:varchar(40)', 'total:decimal(10,2)'],
  order:         ['status:varchar(40)', 'total:decimal(10,2)'],
  order_items:   ['quantity:int', 'unit_price:decimal(10,2)'],
  carts:         ['status:varchar(20)'],
  payments:      ['amount:decimal(10,2)', 'method:varchar(40)', 'status:varchar(40)'],
  payment:       ['amount:decimal(10,2)', 'method:varchar(40)', 'status:varchar(40)'],
  invoices:      ['amount:decimal(10,2)', 'status:varchar(40)', 'due_date:date'],
  invoice:       ['amount:decimal(10,2)', 'status:varchar(40)', 'due_date:date'],
  coupons:       ['code:varchar(40):unique', 'discount:decimal(5,2)', 'expires_at:timestamp'],
  coupon:        ['code:varchar(40):unique', 'discount:decimal(5,2)', 'expires_at:timestamp'],
  shipments:     ['carrier:varchar(80)', 'tracking_no:varchar(100)', 'shipped_at:timestamp'],

  // Healthcare
  patients:      ['name:varchar(150)', 'date_of_birth:date', 'phone:varchar(20)', 'email:varchar(255)'],
  patient:       ['name:varchar(150)', 'date_of_birth:date', 'phone:varchar(20)', 'email:varchar(255)'],
  doctors:       ['name:varchar(150)', 'specialization:varchar(100)', 'phone:varchar(20)', 'license_no:varchar(60)'],
  doctor:        ['name:varchar(150)', 'specialization:varchar(100)', 'phone:varchar(20)', 'license_no:varchar(60)'],
  nurses:        ['name:varchar(150)', 'license_no:varchar(60)', 'shift:varchar(20)'],
  nurse:         ['name:varchar(150)', 'license_no:varchar(60)', 'shift:varchar(20)'],
  staff:         ['name:varchar(150)', 'role:varchar(60)', 'email:varchar(255)'],
  departments:   ['name:varchar(150)', 'floor:varchar(20)', 'head_doctor_id:uuid'],
  department:    ['name:varchar(150)', 'floor:varchar(20)'],
  appointments:  ['scheduled_at:timestamp', 'status:varchar(40)', 'notes:text', 'duration_minutes:int'],
  appointment:   ['scheduled_at:timestamp', 'status:varchar(40)', 'notes:text'],
  prescriptions: ['medication:varchar(150)', 'dosage:varchar(80)', 'duration_days:int', 'notes:text'],
  prescription:  ['medication:varchar(150)', 'dosage:varchar(80)', 'duration_days:int'],
  diagnoses:     ['description:text', 'icd_code:varchar(20)', 'diagnosed_at:date'],
  diagnosis:     ['description:text', 'icd_code:varchar(20)', 'diagnosed_at:date'],
  treatments:    ['description:text', 'start_date:date', 'end_date:date', 'cost:decimal(10,2)'],
  treatment:     ['description:text', 'start_date:date', 'end_date:date'],
  lab_tests:     ['test_name:varchar(150)', 'result:text', 'status:varchar(40)', 'tested_at:timestamp'],
  tests:         ['name:varchar(150)', 'result:text', 'status:varchar(40)', 'tested_at:timestamp'],
  billings:      ['amount:decimal(10,2)', 'status:varchar(40)', 'paid_at:timestamp'],
  billing:       ['amount:decimal(10,2)', 'status:varchar(40)', 'paid_at:timestamp'],
  wards:         ['name:varchar(100)', 'capacity:int', 'floor:varchar(20)'],
  beds:          ['room_no:varchar(20)', 'ward_id:uuid', 'status:varchar(20)'],
  medical_records: ['chief_complaint:text', 'notes:text', 'visit_date:date'],

  // Education
  students:      ['name:varchar(150)', 'email:varchar(255):unique', 'roll_no:varchar(40):unique', 'date_of_birth:date', 'enrollment_date:date', 'grade_level:varchar(20)', 'phone:varchar(20)'],
  student:       ['name:varchar(150)', 'email:varchar(255):unique', 'roll_no:varchar(40):unique', 'enrollment_date:date'],
  teachers:      ['name:varchar(150)', 'email:varchar(255):unique', 'employee_id:varchar(40):unique', 'phone:varchar(20)', 'qualification:varchar(150)'],
  teacher:       ['name:varchar(150)', 'email:varchar(255):unique', 'employee_id:varchar(40):unique'],
  instructors:   ['name:varchar(150)', 'email:varchar(255):unique', 'bio:text'],
  subjects:      ['name:varchar(150)', 'code:varchar(20):unique', 'description:text', 'credits:int'],
  subject:       ['name:varchar(150)', 'code:varchar(20):unique', 'description:text', 'credits:int'],
  courses:       ['title:varchar(200)', 'description:text', 'credits:int', 'code:varchar(20):unique'],
  course:        ['title:varchar(200)', 'description:text', 'credits:int'],
  classes:       ['name:varchar(100)', 'section:varchar(10)', 'room:varchar(40)', 'academic_year:varchar(20)'],
  class:         ['name:varchar(100)', 'section:varchar(10)', 'room:varchar(40)'],
  enrollments:   ['status:varchar(40)', 'enrolled_at:date'],
  enrollment:    ['status:varchar(40)', 'enrolled_at:date'],
  exams:         ['title:varchar(200)', 'exam_date:date', 'duration_minutes:int', 'max_marks:decimal(5,2)', 'type:varchar(40)'],
  exam:          ['title:varchar(200)', 'exam_date:date', 'duration_minutes:int', 'max_marks:decimal(5,2)'],
  marks:         ['marks_obtained:decimal(5,2)', 'max_marks:decimal(5,2)', 'grade:varchar(5)', 'remarks:text'],
  mark:          ['marks_obtained:decimal(5,2)', 'max_marks:decimal(5,2)', 'grade:varchar(5)'],
  results:       ['total_marks:decimal(6,2)', 'percentage:decimal(5,2)', 'grade:varchar(5)', 'status:varchar(20)', 'published_at:timestamp'],
  result:        ['total_marks:decimal(6,2)', 'percentage:decimal(5,2)', 'grade:varchar(5)', 'status:varchar(20)'],
  assignments:   ['title:varchar(200)', 'description:text', 'due_date:date', 'max_score:decimal(5,2)'],
  assignment:    ['title:varchar(200)', 'description:text', 'due_date:date'],
  grades:        ['score:decimal(5,2)', 'letter:varchar(5)', 'graded_at:date'],
  grade:         ['score:decimal(5,2)', 'letter:varchar(5)'],
  timetables:    ['day_of_week:varchar(15)', 'start_time:varchar(10)', 'end_time:varchar(10)', 'room:varchar(40)'],
  timetable:     ['day_of_week:varchar(15)', 'start_time:varchar(10)', 'end_time:varchar(10)'],
  attendance:    ['date:date', 'status:varchar(20)', 'remarks:text'],
  fees:          ['amount:decimal(10,2)', 'due_date:date', 'paid_at:timestamp', 'status:varchar(40)', 'type:varchar(60)'],
  fee:           ['amount:decimal(10,2)', 'due_date:date', 'paid_at:timestamp', 'status:varchar(40)'],
  schools:       ['name:varchar(150)', 'address:varchar(255)', 'phone:varchar(20)', 'email:varchar(255)', 'principal:varchar(150)'],
  school:        ['name:varchar(150)', 'address:varchar(255)', 'phone:varchar(20)'],
  classrooms:    ['room_no:varchar(20)', 'capacity:int', 'floor:varchar(20)'],

  // Library
  books:         ['title:varchar(255)', 'isbn:varchar(20):unique', 'copies:int', 'published_year:int'],
  book:          ['title:varchar(255)', 'isbn:varchar(20):unique', 'copies:int'],
  authors:       ['name:varchar(150)', 'bio:text', 'nationality:varchar(80)'],
  author:        ['name:varchar(150)', 'bio:text'],
  borrows:       ['borrowed_at:timestamp', 'due_date:date', 'returned_at:timestamp'],
  borrow:        ['borrowed_at:timestamp', 'due_date:date', 'returned_at:timestamp'],
  loans:         ['borrowed_at:timestamp', 'due_date:date', 'returned_at:timestamp'],
  loan:          ['borrowed_at:timestamp', 'due_date:date', 'returned_at:timestamp'],
  librarians:    ['name:varchar(150)', 'email:varchar(255):unique'],
  librarian:     ['name:varchar(150)', 'email:varchar(255):unique'],
  genres:        ['name:varchar(80):unique'],
  genre:         ['name:varchar(80):unique'],
  publishers:    ['name:varchar(150)', 'country:varchar(80)'],

  // Restaurant / Food
  restaurants:   ['name:varchar(150)', 'address:varchar(255)', 'phone:varchar(20)', 'cuisine:varchar(80)'],
  restaurant:    ['name:varchar(150)', 'address:varchar(255)', 'phone:varchar(20)'],
  menus:         ['name:varchar(150)', 'description:text', 'available:boolean'],
  menu:          ['name:varchar(150)', 'description:text'],
  menu_items:    ['name:varchar(150)', 'price:decimal(10,2)', 'category:varchar(80)', 'available:boolean'],
  dishes:        ['name:varchar(150)', 'price:decimal(10,2)', 'description:text'],
  dish:          ['name:varchar(150)', 'price:decimal(10,2)', 'description:text'],
  reservations:  ['reserved_at:timestamp', 'party_size:int', 'status:varchar(40)'],
  reservation:   ['reserved_at:timestamp', 'party_size:int', 'status:varchar(40)'],
  tables:        ['number:int', 'capacity:int', 'status:varchar(20)'],

  // Hotel / Travel
  hotels:        ['name:varchar(150)', 'address:varchar(255)', 'stars:int', 'phone:varchar(20)'],
  rooms:         ['number:varchar(20)', 'type:varchar(40)', 'price_per_night:decimal(10,2)', 'status:varchar(20)'],
  room:          ['number:varchar(20)', 'type:varchar(40)', 'price_per_night:decimal(10,2)'],
  bookings:      ['check_in:date', 'check_out:date', 'status:varchar(40)', 'total:decimal(10,2)'],
  booking:       ['check_in:date', 'check_out:date', 'status:varchar(40)'],
  guests:        ['name:varchar(150)', 'email:varchar(255)', 'passport_no:varchar(40)'],
  guest:         ['name:varchar(150)', 'email:varchar(255)'],
  flights:       ['flight_no:varchar(20):unique', 'origin:varchar(4)', 'destination:varchar(4)', 'departs_at:timestamp', 'arrives_at:timestamp'],
  flight:        ['flight_no:varchar(20):unique', 'origin:varchar(4)', 'destination:varchar(4)'],

  // Content / Blog
  posts:         ['title:varchar(255)', 'body:text', 'published:boolean', 'slug:varchar(255):unique'],
  post:          ['title:varchar(255)', 'body:text', 'published:boolean'],
  comments:      ['body:text', 'approved:boolean'],
  comment:       ['body:text', 'approved:boolean'],
  categories:    ['name:varchar(120)', 'slug:varchar(120):unique'],
  category:      ['name:varchar(120)', 'slug:varchar(120):unique'],
  tags:          ['name:varchar(80):unique', 'slug:varchar(80):unique'],
  tag:           ['name:varchar(80):unique'],
  articles:      ['title:varchar(255)', 'body:text', 'published:boolean', 'slug:varchar(255):unique'],
  article:       ['title:varchar(255)', 'body:text', 'published:boolean'],
  media:         ['filename:varchar(255)', 'url:text', 'mime_type:varchar(100)', 'size:int'],

  // Project / Task management
  projects:      ['name:varchar(150)', 'description:text', 'status:varchar(40)', 'deadline:date'],
  project:       ['name:varchar(150)', 'description:text', 'status:varchar(40)'],
  tasks:         ['title:varchar(200)', 'done:boolean', 'due_date:date', 'priority:varchar(20)'],
  task:          ['title:varchar(200)', 'done:boolean', 'due_date:date'],
  milestones:    ['title:varchar(200)', 'due_date:date', 'completed:boolean'],
  milestone:     ['title:varchar(200)', 'due_date:date', 'completed:boolean'],
  teams:         ['name:varchar(150)', 'description:text'],
  team:          ['name:varchar(150)'],
  sprints:       ['name:varchar(100)', 'start_date:date', 'end_date:date', 'status:varchar(40)'],
  bugs:          ['title:varchar(200)', 'severity:varchar(20)', 'status:varchar(40)', 'description:text'],

  // SaaS / Multi-tenant
  organizations: ['name:varchar(150)', 'slug:varchar(120):unique', 'plan:varchar(60)'],
  organization:  ['name:varchar(150)', 'slug:varchar(120):unique'],
  workspaces:    ['name:varchar(150)', 'slug:varchar(120):unique'],
  workspace:     ['name:varchar(150)', 'slug:varchar(120):unique'],
  subscriptions: ['plan:varchar(60)', 'status:varchar(40)', 'expires_at:timestamp'],
  subscription:  ['plan:varchar(60)', 'status:varchar(40)', 'expires_at:timestamp'],
  plans:         ['name:varchar(80)', 'price:decimal(10,2)', 'features:json'],

  // Generic / shared
  reviews:       ['rating:int', 'comment:text', 'approved:boolean'],
  review:        ['rating:int', 'comment:text'],
  messages:      ['body:text', 'read:boolean'],
  message:       ['body:text', 'read:boolean'],
  notifications: ['body:text', 'read:boolean', 'type:varchar(60)'],
  notification:  ['body:text', 'read:boolean', 'type:varchar(60)'],
  events:        ['title:varchar(200)', 'description:text', 'starts_at:timestamp', 'ends_at:timestamp'],
  event:         ['title:varchar(200)', 'starts_at:timestamp', 'ends_at:timestamp'],
  tickets:       ['subject:varchar(200)', 'status:varchar(40)', 'priority:varchar(20)', 'body:text'],
  ticket:        ['subject:varchar(200)', 'status:varchar(40)', 'priority:varchar(20)'],
  addresses:     ['line1:varchar(200)', 'city:varchar(100)', 'country:varchar(80)', 'zip:varchar(20)'],
  address:       ['line1:varchar(200)', 'city:varchar(100)', 'country:varchar(80)'],
  files:         ['filename:varchar(255)', 'url:text', 'size:int', 'mime_type:varchar(100)'],
  file:          ['filename:varchar(255)', 'url:text', 'size:int'],
  logs:          ['action:varchar(100)', 'ip:varchar(45)', 'details:json'],
  settings:      ['key:varchar(100):unique', 'value:text'],
  reports:       ['title:varchar(200)', 'status:varchar(40)', 'data:json'],
  report:        ['title:varchar(200)', 'status:varchar(40)'],
  items:         ['name:varchar(150)', 'description:text'],
  item:          ['name:varchar(150)', 'description:text'],
  roles:         ['name:varchar(80):unique', 'permissions:json'],
  role:          ['name:varchar(80):unique', 'permissions:json'],
  permissions:   ['name:varchar(80):unique', 'resource:varchar(80)', 'action:varchar(40)'],
  permission:    ['name:varchar(80):unique', 'resource:varchar(80)', 'action:varchar(40)'],
};

function plural(word) {
  if (!word) return word;
  if (/ies$|ses$|xes$|zes$|ches$|shes$/.test(word)) return word;
  if (/s$/.test(word)) return word;
  if (/y$/.test(word)) return word.replace(/y$/, 'ies');
  return word + 's';
}

function makeTable(name, i) {
  const key = name.toLowerCase().replace(/\s+/g, '_');
  const cols = [
    { name: 'id', type: 'uuid', pk: true, nullable: false, unique: true, default: 'gen_random_uuid()' },
  ];
  const fields = COMMON_FIELDS[key] || COMMON_FIELDS[plural(key)] || ['name:varchar(150)'];
  for (const f of fields) {
    const [fname, ftype, flag] = f.split(':');
    cols.push({
      name: fname, type: ftype, pk: false,
      nullable: !(flag === 'unique'),
      unique: flag === 'unique',
    });
  }
  cols.push({ name: 'created_at', type: 'timestamp', nullable: false, default: 'now()' });
  return {
    id: key,
    name: key,
    x: 60 + (i % 3) * 360,
    y: 80 + Math.floor(i / 3) * 280,
    columns: cols,
    indexes: [],
    comment: '',
  };
}

// Extract nouns from "with X, Y, laboratory tests, and Z" patterns
function extractListEntities(text) {
  const m = /(?:with|including|has|have|having|containing|consists of|covering)\s+([^.]+)/i.exec(text);
  if (!m) return [];
  return m[1]
    .split(/,\s*(?:and\s+)?|\s+and\s+/)
    .map(item => {
      const cleaned = item.trim().toLowerCase()
        .replace(/^(a|an|the|multiple|many|various|several)\s+/, '')
        .replace(/\s+/g, '_')
        .trim();
      return cleaned;
    })
    .filter(n => n.length >= 3 && !/^(and|the|with|for|each|every|they|also|where|can|will|should)$/.test(n));
}

// All known entity names (singular and plural) for hint matching
const ENTITY_HINTS = new Set(Object.keys(COMMON_FIELDS));

export function parsePromptToIR(prompt) {
  const text = (prompt || '').toLowerCase();

  // 1) Match well-known domain templates first
  if (/\be-?commerce\b|shop|store|cart|checkout/.test(text)) return clone(SAMPLES.ecommerce);
  if (/\bblog\b|article.*comment|cms/.test(text)) return clone(SAMPLES.blog);

  const found = new Map(); // name -> true (dedup by key)

  // 2) Extract entities from "with X, Y, Z" lists in the prompt
  for (const raw of extractListEntities(text)) {
    const singular = raw.replace(/_?s$/, '').replace(/ies$/, 'y');
    // try plural first then singular
    for (const candidate of [plural(raw), raw, plural(singular), singular]) {
      if (COMMON_FIELDS[candidate]) {
        if (!found.has(candidate)) found.set(candidate, true);
        break;
      }
    }
    // If no known key, still include the raw entity (makeTable will use generic 'name' field)
    if (!found.has(raw) && !found.has(plural(raw))) {
      const key = plural(raw);
      found.set(key, true);
    }
  }

  // 3) Scan for hint words anywhere in the text — only when the list gave us fewer than 3 entities
  //    (avoids verbs like "book", "order", "reserve" being treated as entity nouns)
  if (found.size < 3) {
    for (const hint of ENTITY_HINTS) {
      if (new RegExp(`\\b${hint.replace(/_/g, '_?')}s?\\b`).test(text)) {
        const norm = COMMON_FIELDS[plural(hint)] ? plural(hint) : hint;
        if (!found.has(norm)) found.set(norm, true);
      }
    }
  }

  // 4) Domain-keyword fallbacks
  if (!found.size) {
    if (/hospital|clinic|medical|health|healthcare/.test(text)) {
      ['patients', 'doctors', 'departments', 'appointments', 'billings'].forEach(t => found.set(t, true));
    } else if (/library|librarian|borrow|isbn/.test(text)) {
      ['members', 'books', 'borrows', 'librarians'].forEach(t => found.set(t, true));
    } else if (/school|university|college|campus/.test(text)) {
      ['students', 'teachers', 'subjects', 'classes', 'enrollments', 'exams', 'marks', 'attendance', 'fees'].forEach(t => found.set(t, true));
    } else if (/restaurant|food|menu|chef|cuisine/.test(text)) {
      ['customers', 'menus', 'orders', 'reservations'].forEach(t => found.set(t, true));
    } else if (/hotel|hostel|motel|resort|room/.test(text)) {
      ['guests', 'rooms', 'bookings', 'hotels'].forEach(t => found.set(t, true));
    } else {
      found.set('users', true);
      found.set('items', true);
    }
  }

  const tableNames = [...found.keys()].slice(0, 9);
  const tables = tableNames.map((n, i) => makeTable(n, i));

  // 5) Auto-link common parent-child pairs
  const rels = [];
  const ids = new Set(tables.map(t => t.id));

  const linkTo = (childId, parentId) => {
    if (!ids.has(childId) || !ids.has(parentId)) return;
    const child = tables.find(t => t.id === childId);
    const fkName = parentId.replace(/s$/, '').replace(/ies$/, 'y') + '_id';
    if (!child.columns.some(c => c.name === fkName)) {
      child.columns.splice(1, 0, { name: fkName, type: 'uuid', nullable: false, fk: `${parentId}.id` });
      rels.push({ id: uid('r'), from: `${childId}.${fkName}`, to: `${parentId}.id`, kind: 'many-to-one' });
    }
  };

  // Healthcare links
  linkTo('appointments', 'patients');
  linkTo('appointments', 'doctors');
  linkTo('prescriptions', 'patients');
  linkTo('prescriptions', 'doctors');
  linkTo('diagnoses', 'patients');
  linkTo('diagnoses', 'doctors');
  linkTo('billings', 'patients');
  linkTo('treatments', 'patients');
  linkTo('lab_tests', 'patients');
  linkTo('tests', 'patients');
  if (ids.has('doctors') && ids.has('departments')) linkTo('doctors', 'departments');
  // Non-profit / Charity
  linkTo('donations', 'donors');
  linkTo('donations', 'campaigns');
  linkTo('donations', 'beneficiaries');
  linkTo('volunteers', 'campaigns');
  // Library
  linkTo('borrows', 'members');
  linkTo('borrows', 'books');
  linkTo('loans', 'members');
  linkTo('loans', 'books');
  // Education
  linkTo('enrollments', 'students');
  linkTo('enrollments', 'courses');
  linkTo('enrollments', 'classes');
  linkTo('enrollments', 'subjects');
  linkTo('grades', 'students');
  linkTo('grades', 'subjects');
  linkTo('assignments', 'courses');
  linkTo('assignments', 'subjects');
  linkTo('courses', 'teachers');
  linkTo('subjects', 'teachers');
  linkTo('classes', 'teachers');
  linkTo('timetables', 'classes');
  linkTo('timetables', 'subjects');
  linkTo('timetables', 'teachers');
  linkTo('marks', 'students');
  linkTo('marks', 'exams');
  linkTo('marks', 'subjects');
  linkTo('exams', 'subjects');
  linkTo('exams', 'classes');
  linkTo('results', 'students');
  linkTo('results', 'exams');
  linkTo('attendance', 'students');
  linkTo('attendance', 'classes');
  linkTo('fees', 'students');
  // Hotel / Travel
  linkTo('rooms', 'hotels');
  linkTo('bookings', 'guests');
  linkTo('bookings', 'rooms');
  linkTo('reservations', 'guests');
  linkTo('reservations', 'rooms');
  linkTo('reservations', 'hotels');
  linkTo('payments', 'bookings');
  linkTo('payments', 'reservations');
  linkTo('flights', 'guests');
  // Restaurant
  linkTo('orders', 'customers');
  linkTo('orders', 'menus');
  linkTo('reservations', 'customers');
  linkTo('menu_items', 'menus');
  linkTo('dishes', 'menus');
  // Commerce
  linkTo('orders', 'users');
  linkTo('order_items', 'orders');
  linkTo('payments', 'orders');
  linkTo('reviews', 'users');
  linkTo('shipments', 'orders');
  // Project management
  linkTo('tasks', 'projects');
  linkTo('tasks', 'users');
  linkTo('milestones', 'projects');
  linkTo('sprints', 'projects');
  linkTo('bugs', 'projects');
  // SaaS
  linkTo('workspaces', 'organizations');
  linkTo('subscriptions', 'organizations');
  // Content
  linkTo('comments', 'posts');
  linkTo('comments', 'users');
  linkTo('posts', 'users');
  linkTo('articles', 'users');
  // Education / Library already covered above
  // Heuristic relationship extraction from prompt sentences
  const sentences = text.split(/[.;]+/);
  const transactionRegex = /sale|order|item|prescription|donation|enrollment|appointment|booking|borrow|loan|billing|treatment|test|ticket|message|notification|log|review|comment|bug|task|event|inventory/i;
  const relVerbRegex = /contain|verif|participat|fund|link|lead|writ|teach|own|belong|has|have|run|manag|creat|use|giv|made|place|make|purchas|buy|sell|track/i;

  for (const sentence of sentences) {
    if (!sentence.trim() || !relVerbRegex.test(sentence)) continue;
    
    // Find all table IDs mentioned in this sentence, preserving their order of appearance
    const mentioned = [];
    for (const t of tables) {
      const singular = t.id.replace(/s$/, '').replace(/ies$/, 'y');
      const regex = new RegExp(`\\b(${t.id}|${singular})\\b`, 'i');
      const match = regex.exec(sentence);
      if (match) {
        mentioned.push({ id: t.id, index: match.index });
      }
    }
    
    mentioned.sort((a, b) => a.index - b.index);
    const mentionedIds = mentioned.map(m => m.id);

    // Link pairs of mentioned tables if at least one is a transaction table
    if (mentionedIds.length >= 2) {
      for (let idx1 = 0; idx1 < mentionedIds.length; idx1++) {
        for (let idx2 = idx1 + 1; idx2 < mentionedIds.length; idx2++) {
          const t1 = mentionedIds[idx1];
          const t2 = mentionedIds[idx2];
          
          const isT1Trans = transactionRegex.test(t1);
          const isT2Trans = transactionRegex.test(t2);

          if (isT1Trans && !isT2Trans) {
            linkTo(t1, t2);
          } else if (isT2Trans && !isT1Trans) {
            linkTo(t2, t1);
          } else if (isT1Trans && isT2Trans) {
            linkTo(t2, t1);
          }
        }
      }
    }
  }

  // Generic user-owned entities
  for (const t of tables) {
    if (t.id !== 'users' && ids.has('users') &&
        /review|comment|post|article|task|invoice|payment|address|subscription|ticket|message|notification/.test(t.id)) {
      linkTo(t.id, 'users');
    }
  }

  return { name: deriveName(text), tables, relationships: rels, enums: [] };
}

function deriveName(text) {
  const m = /\b(hospital|clinic|library|school|university|restaurant|hotel|e-?commerce|blog|saas|shop|store|task|project|crm|inventory|booking)\b/.exec(text);
  return (m ? m[1].replace(/[-\s]/g, '') : 'app') + '_db';
}

// Offline "chat": interprets an edit instruction against the current IR.
// Returns { action:'edit', ir } or { action:'answer', text }.
export function offlineEdit(currentIR, instruction) {
  const ir = clone(currentIR);
  const text = instruction.toLowerCase().trim();

  // questions -> textual answers
  if (/^(why|what|which|is |are |how |explain|should)/.test(text) || text.includes('?')) {
    return { action: 'answer', text: answer(ir, text) };
  }

  // add <entity>
  let m = /add (?:a |an )?(\w+)(?: table)?/.exec(text);
  if (m && !/column|field|phone|address|to /.test(text)) {
    const name = plural(m[1]);
    if (!ir.tables.some(t => t.id === name)) {
      ir.tables.push(makeTable(name, ir.tables.length));
      return { action: 'edit', ir, note: `Added "${name}" table.` };
    }
  }

  // add <field> to <table>
  m = /add (\w+)(?: number| address)? to (\w+)/.exec(text);
  if (m) {
    const field = m[1];
    const tableName = m[2];
    const t = ir.tables.find(x => x.id === tableName || x.id === plural(tableName));
    if (t && !t.columns.some(c => c.name === field)) {
      const type = /phone|name|code|title|email/.test(field) ? 'varchar(60)'
        : /price|amount|total|cost/.test(field) ? 'decimal(10,2)'
        : /age|count|qty|quantity|stock|score/.test(field) ? 'int'
        : /date|_at$/.test(field) ? 'timestamp'
        : /json|data|config/.test(field) ? 'json'
        : 'varchar(120)';
      const insertAt = Math.max(1, t.columns.length - 1);
      t.columns.splice(insertAt, 0, { name: field, type, nullable: true });
      return { action: 'edit', ir, note: `Added "${field}" to "${t.id}".` };
    }
  }

  // every/each X has many Y  -> add fk on Y
  m = /(?:every|each) (\w+).*(?:have|has) (?:multiple|many) (\w+)/.exec(text);
  if (m) {
    const parent = plural(m[1]);
    const child  = plural(m[2]);
    ensureTable(ir, parent);
    ensureTable(ir, child);
    const c = ir.tables.find(t => t.id === child);
    const fk = parent.replace(/s$/, '') + '_id';
    if (!c.columns.some(x => x.name === fk)) {
      c.columns.splice(1, 0, { name: fk, type: 'uuid', nullable: false, fk: `${parent}.id` });
      ir.relationships.push({ id: uid('r'), from: `${child}.${fk}`, to: `${parent}.id`, kind: 'many-to-one' });
      return { action: 'edit', ir, note: `Linked ${child} → ${parent} (many-to-one).` };
    }
  }

  // fallback
  return { action: 'answer', text:
    "Offline engine: I can 'add <table>', 'add <field> to <table>', or 'each X has many Y'. " +
    "Connect Ollama or an API in Settings for full natural-language editing." };
}

function ensureTable(ir, name) {
  if (!ir.tables.some(t => t.id === name)) ir.tables.push(makeTable(name, ir.tables.length));
}

function answer(ir, text) {
  if (/normal/.test(text)) {
    const wide = ir.tables.find(t => t.columns.length > 8);
    return wide
      ? `"${wide.name}" has ${wide.columns.length} columns — consider splitting repeating groups into a related table for 3NF.`
      : 'Schema looks reasonably normalized — each table has a single-purpose set of columns and FK links.';
  }
  if (/index/.test(text)) {
    const fks = ir.tables.flatMap(t => t.columns.filter(c => c.fk).map(c => `${t.name}.${c.name}`));
    return fks.length
      ? `Add indexes on foreign keys: ${fks.join(', ')}. Also index any column used in WHERE/JOIN frequently (e.g. email).`
      : 'No foreign keys detected yet; index columns you filter or join on.';
  }
  if (/slow|performance|latency/.test(text)) {
    return 'Common causes: missing indexes on JOIN/WHERE columns, SELECT *, and N+1 query patterns. Index FKs and frequently filtered columns first.';
  }
  return `The "${ir.name}" schema has ${ir.tables.length} tables and ${ir.relationships.length} relationships.`;
}

function clone(o) { return JSON.parse(JSON.stringify(o)); }
