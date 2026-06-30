// Semantic domain classifier.
// Instead of narrow regex, each domain has a rich set of weighted trigger words.
// The classifier scores the prompt against every domain and picks the best match,
// so vague sentences like "a database for my class for the whole year" still map
// to the right domain (education → students, subjects, exams, attendance, ...).

export const DOMAINS = {
  education: {
    // any of these words strongly suggest a school / class / education app
    keywords: ['school','class','classroom','student','pupil','teacher','tutor','lecturer',
      'professor','subject','course','exam','test','grade','mark','score','attendance',
      'enrollment','enroll','semester','term','syllabus','homework','assignment','lesson',
      'timetable','schedule','academic','education','university','college','campus',
      'department','faculty','degree','diploma','curriculum','report card','result'],
    tables: ['students','teachers','subjects','classes','enrollments','exams','marks','attendance','timetables','fees'],
  },
  healthcare: {
    keywords: ['hospital','clinic','patient','doctor','physician','nurse','medical','medicine',
      'health','healthcare','appointment','prescription','diagnosis','treatment','ward',
      'pharmacy','lab','laboratory','test','surgery','surgeon','dental','dentist','clinic',
      'ambulance','emergency','icu','billing','insurance','specialist','radiology'],
    tables: ['patients','doctors','departments','appointments','prescriptions','lab_tests','billings','nurses','wards','medical_records'],
  },
  library: {
    keywords: ['library','librarian','book','borrow','lend','loan','isbn','author','publisher',
      'catalog','catalogue','reading','genre','title','shelf','member','overdue','return'],
    tables: ['members','books','authors','borrows','librarians','genres','publishers'],
  },
  restaurant: {
    keywords: ['restaurant','cafe','café','diner','food','menu','dish','meal','cuisine','chef',
      'kitchen','order','table','reservation','waiter','delivery','takeout','recipe','ingredient'],
    tables: ['customers','menus','menu_items','orders','reservations','payments'],
  },
  hotel: {
    keywords: ['hotel','motel','hostel','resort','inn','lodge','room','guest','booking','reserve',
      'reservation','checkin','check-in','checkout','check-out','accommodation','suite','amenity','stay'],
    tables: ['guests','hotels','rooms','bookings','payments'],
  },
  ecommerce: {
    keywords: ['ecommerce','e-commerce','shop','store','cart','checkout','product','buy','sell',
      'purchase','order','customer','payment','shipping','shipment','delivery','inventory','catalog',
      'sku','warehouse','retail','marketplace','vendor','seller','discount','coupon'],
    tables: ['users','products','orders','order_items','payments','shipments','reviews','categories'],
  },
  blog: {
    keywords: ['blog','cms','article','post','author','comment','content','publish','category',
      'tag','editor','draft','news','magazine','journal','story','writer','reader'],
    tables: ['users','posts','comments','categories','tags','media'],
  },
  saas: {
    keywords: ['saas','tenant','multi-tenant','organization','workspace','subscription','plan',
      'billing','seat','team','dashboard','analytics','api','usage','quota','tier'],
    tables: ['users','organizations','workspaces','subscriptions','plans'],
  },
  project: {
    keywords: ['task','project','todo','to-do','kanban','agile','scrum','sprint','milestone',
      'team','board','ticket','issue','bug','backlog','deadline','assignee','workflow'],
    tables: ['users','projects','tasks','milestones','teams','sprints','bugs'],
  },
  banking: {
    keywords: ['bank','banking','account','transaction','transfer','deposit','withdraw','balance',
      'loan','credit','debit','card','branch','atm','interest','statement','beneficiary','ledger'],
    tables: ['customers','accounts','transactions','cards','loans','branches','beneficiaries'],
  },
  fitness: {
    keywords: ['gym','fitness','workout','exercise','trainer','member','membership','class',
      'session','plan','equipment','muscle','cardio','yoga','wellness'],
    tables: ['members','trainers','memberships','workout_plans','classes','bookings','payments'],
  },
  realestate: {
    keywords: ['real estate','property','rent','rental','lease','tenant','landlord','apartment',
      'house','listing','agent','broker','mortgage','unit','building'],
    tables: ['properties','agents','tenants','landlords','listings','leases','payments'],
  },
  events: {
    keywords: ['event','conference','ticket','venue','attendee','speaker','session','registration',
      'booking','seat','schedule','organizer','sponsor','workshop','meetup','concert'],
    tables: ['events','attendees','tickets','venues','speakers','sessions','registrations'],
  },
  hr: {
    keywords: ['hr','human resource','employee','staff','payroll','salary','leave','department',
      'recruitment','candidate','hiring','interview','performance','attendance','position'],
    tables: ['employees','departments','payrolls','leaves','positions','attendance','candidates'],
  },
};

// Add some domain-specific table definitions used by buildIR/COMMON_FIELDS but not
// in offline.js — exported so the schema builder knows their columns.
export const EXTRA_FIELDS = {
  accounts:      ['account_no:varchar(40):unique', 'type:varchar(40)', 'balance:decimal(14,2)', 'status:varchar(20)'],
  transactions:  ['amount:decimal(14,2)', 'type:varchar(20)', 'description:varchar(200)', 'occurred_at:timestamp'],
  cards:         ['card_no:varchar(20):unique', 'type:varchar(20)', 'expiry:varchar(7)', 'status:varchar(20)'],
  loans:         ['amount:decimal(14,2)', 'interest_rate:decimal(5,2)', 'term_months:int', 'status:varchar(40)'],
  branches:      ['name:varchar(150)', 'code:varchar(20):unique', 'address:varchar(255)'],
  beneficiaries: ['name:varchar(150)', 'account_no:varchar(40)', 'bank:varchar(120)'],
  workout_plans: ['name:varchar(150)', 'description:text', 'duration_weeks:int', 'level:varchar(40)'],
  memberships:   ['type:varchar(60)', 'start_date:date', 'end_date:date', 'status:varchar(40)', 'price:decimal(10,2)'],
  trainers:      ['name:varchar(150)', 'email:varchar(255):unique', 'specialization:varchar(120)', 'phone:varchar(20)'],
  properties:    ['title:varchar(200)', 'address:varchar(255)', 'price:decimal(14,2)', 'bedrooms:int', 'area_sqft:int', 'status:varchar(40)'],
  agents:        ['name:varchar(150)', 'email:varchar(255):unique', 'phone:varchar(20)', 'license_no:varchar(60)'],
  tenants:       ['name:varchar(150)', 'email:varchar(255)', 'phone:varchar(20)'],
  landlords:     ['name:varchar(150)', 'email:varchar(255)', 'phone:varchar(20)'],
  listings:      ['title:varchar(200)', 'price:decimal(14,2)', 'status:varchar(40)', 'listed_at:timestamp'],
  leases:        ['start_date:date', 'end_date:date', 'monthly_rent:decimal(10,2)', 'status:varchar(40)'],
  attendees:     ['name:varchar(150)', 'email:varchar(255)', 'phone:varchar(20)'],
  venues:        ['name:varchar(150)', 'address:varchar(255)', 'capacity:int'],
  speakers:      ['name:varchar(150)', 'bio:text', 'email:varchar(255)'],
  sessions:      ['title:varchar(200)', 'starts_at:timestamp', 'ends_at:timestamp', 'room:varchar(60)'],
  registrations: ['status:varchar(40)', 'registered_at:timestamp'],
  employees:     ['name:varchar(150)', 'email:varchar(255):unique', 'employee_id:varchar(40):unique', 'phone:varchar(20)', 'hire_date:date', 'salary:decimal(12,2)'],
  payrolls:      ['period:varchar(20)', 'gross:decimal(12,2)', 'net:decimal(12,2)', 'paid_at:date'],
  leaves:        ['type:varchar(40)', 'start_date:date', 'end_date:date', 'status:varchar(40)'],
  positions:     ['title:varchar(120)', 'level:varchar(40)', 'description:text'],
  candidates:    ['name:varchar(150)', 'email:varchar(255)', 'phone:varchar(20)', 'status:varchar(40)'],
};

// Extra parent→child links for the new domains
export const EXTRA_LINKS = [
  // Banking
  ['accounts','customers'],['transactions','accounts'],['cards','accounts'],
  ['loans','customers'],['accounts','branches'],['beneficiaries','customers'],
  // Fitness
  ['memberships','members'],['bookings','members'],['bookings','classes'],
  ['classes','trainers'],['workout_plans','trainers'],
  // Real estate
  ['listings','properties'],['listings','agents'],['leases','properties'],
  ['leases','tenants'],['properties','landlords'],['payments','leases'],
  // Events
  ['tickets','events'],['registrations','attendees'],['registrations','events'],
  ['sessions','events'],['sessions','speakers'],['tickets','attendees'],
  // HR
  ['payrolls','employees'],['leaves','employees'],['employees','departments'],
  ['employees','positions'],['attendance','employees'],['candidates','positions'],
];

// Score the prompt against each domain. Returns { domain, tables, score, matched }.
export function classifyDomain(prompt) {
  const text = ' ' + prompt.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ') + ' ';
  let best = null;

  for (const [name, def] of Object.entries(DOMAINS)) {
    let score = 0;
    const matched = [];
    for (const kw of def.keywords) {
      // word-boundary match (handles multi-word keywords too)
      if (text.includes(' ' + kw + ' ') || text.includes(' ' + kw + 's ') ||
          new RegExp('\\b' + kw.replace(/[-\s]/g, '[-\\s]?') + 's?\\b').test(text)) {
        score++;
        matched.push(kw);
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { domain: name, tables: def.tables, score, matched };
    }
  }
  return best; // null if nothing matched
}
