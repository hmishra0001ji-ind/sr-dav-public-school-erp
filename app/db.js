import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const dataDir = path.join(import.meta.dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'erp.db');
export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');

export function now() { return new Date().toISOString(); }
export function id(prefix='') { return prefix + crypto.randomUUID(); }
export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}
export function verifyPassword(password, stored) {
  const [algo, salt, hash] = String(stored||'').split(':');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const out = crypto.scryptSync(password, salt, 64).toString('hex');
  try { return crypto.timingSafeEqual(Buffer.from(hash,'hex'), Buffer.from(out,'hex')); } catch { return false; }
}

function hasColumn(table, col){ return q(`PRAGMA table_info(${table})`).some(r => r.name === col); }
function ensureColumn(table, col, ddl){ if(!hasColumn(table,col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`); }

export function initDb() {
  db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL,
    password_hash TEXT NOT NULL, email TEXT, phone TEXT, status TEXT NOT NULL DEFAULT 'active',
    must_change_password INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), csrf TEXT NOT NULL,
    created_at TEXT NOT NULL, expires_at TEXT NOT NULL, ip TEXT, ua TEXT
  );
  CREATE TABLE IF NOT EXISTS audit_log (
    id TEXT PRIMARY KEY, actor_user_id TEXT, actor_name TEXT, action TEXT NOT NULL,
    entity_type TEXT, entity_id TEXT, old_value TEXT, new_value TEXT, reason TEXT, ip TEXT, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY, admission_no TEXT UNIQUE NOT NULL, name TEXT NOT NULL, class_name TEXT NOT NULL,
    section TEXT NOT NULL, dob TEXT, guardian_name TEXT, guardian_phone TEXT, address TEXT,
    status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE IF NOT EXISTS teachers (
    id TEXT PRIMARY KEY, user_id TEXT UNIQUE REFERENCES users(id), name TEXT NOT NULL, subject_specialty TEXT, phone TEXT, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS subjects (
    id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL
  );
  CREATE TABLE IF NOT EXISTS teacher_assignments (
    id TEXT PRIMARY KEY, teacher_id TEXT NOT NULL REFERENCES teachers(id), class_name TEXT NOT NULL, section TEXT NOT NULL,
    subject_id TEXT NOT NULL REFERENCES subjects(id), period_name TEXT, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS attendance (
    id TEXT PRIMARY KEY, student_id TEXT NOT NULL REFERENCES students(id), date TEXT NOT NULL,
    status TEXT NOT NULL, remark TEXT, marked_by TEXT, created_at TEXT NOT NULL,
    UNIQUE(student_id, date)
  );
  CREATE TABLE IF NOT EXISTS attendance_sessions (
    id TEXT PRIMARY KEY, date TEXT NOT NULL, class_name TEXT NOT NULL, section TEXT NOT NULL, subject_id TEXT NOT NULL REFERENCES subjects(id),
    period_name TEXT, teacher_id TEXT REFERENCES teachers(id), teacher_name TEXT, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS attendance_entries (
    id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES attendance_sessions(id), student_id TEXT NOT NULL REFERENCES students(id),
    status TEXT NOT NULL, remark TEXT, created_at TEXT NOT NULL,
    UNIQUE(session_id, student_id)
  );
  CREATE TABLE IF NOT EXISTS absence_cases (
    id TEXT PRIMARY KEY, attendance_entry_id TEXT NOT NULL REFERENCES attendance_entries(id), student_id TEXT NOT NULL REFERENCES students(id),
    date TEXT NOT NULL, class_name TEXT NOT NULL, section TEXT NOT NULL, subject_name TEXT, reason TEXT NOT NULL,
    details TEXT, bus_status TEXT, parent_phone TEXT, status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS homework (
    id TEXT PRIMARY KEY, class_name TEXT NOT NULL, section TEXT NOT NULL, subject_id TEXT NOT NULL REFERENCES subjects(id),
    teacher_id TEXT REFERENCES teachers(id), teacher_name TEXT, type TEXT NOT NULL, title TEXT NOT NULL, description TEXT,
    due_date TEXT, status TEXT NOT NULL DEFAULT 'published', created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY, channel TEXT NOT NULL, recipient_type TEXT NOT NULL, recipient TEXT, student_id TEXT, message TEXT NOT NULL,
    ref_type TEXT, ref_id TEXT, status TEXT NOT NULL DEFAULT 'queued', created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS bus_routes (
    id TEXT PRIMARY KEY, route_name TEXT NOT NULL, bus_no TEXT, driver_name TEXT, status TEXT NOT NULL DEFAULT 'active'
  );
  CREATE TABLE IF NOT EXISTS bus_trips (
    id TEXT PRIMARY KEY, route_id TEXT NOT NULL REFERENCES bus_routes(id), trip_date TEXT NOT NULL, direction TEXT NOT NULL,
    status TEXT NOT NULL, delay_minutes INTEGER DEFAULT 0, reason TEXT, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS student_transport (
    id TEXT PRIMARY KEY, student_id TEXT NOT NULL REFERENCES students(id), route_id TEXT NOT NULL REFERENCES bus_routes(id), stop_name TEXT
  );
  CREATE TABLE IF NOT EXISTS fee_invoices (
    id TEXT PRIMARY KEY, invoice_no TEXT UNIQUE NOT NULL, student_id TEXT NOT NULL REFERENCES students(id),
    session_name TEXT NOT NULL, month_name TEXT NOT NULL, due_date TEXT, amount_due REAL NOT NULL,
    discount REAL NOT NULL DEFAULT 0, net_amount REAL NOT NULL, status TEXT NOT NULL DEFAULT 'issued',
    created_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY, receipt_no TEXT UNIQUE NOT NULL, invoice_id TEXT NOT NULL REFERENCES fee_invoices(id),
    student_id TEXT NOT NULL REFERENCES students(id), amount REAL NOT NULL, mode TEXT NOT NULL,
    reference TEXT, idempotency_key TEXT UNIQUE, status TEXT NOT NULL DEFAULT 'success',
    received_by TEXT, received_at TEXT NOT NULL, notes TEXT
  );
  CREATE TABLE IF NOT EXISTS tickets (
    id TEXT PRIMARY KEY, ticket_no TEXT UNIQUE NOT NULL, category TEXT NOT NULL, location TEXT NOT NULL,
    asset_tag TEXT, title TEXT NOT NULL, description TEXT, priority TEXT NOT NULL DEFAULT 'medium',
    status TEXT NOT NULL DEFAULT 'reported', reported_by TEXT, assigned_to TEXT, resolution TEXT,
    verified_by TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, closed_at TEXT, deleted_at TEXT
  );
  CREATE TABLE IF NOT EXISTS notices (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, audience TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'published', published_at TEXT NOT NULL, created_by TEXT
  );
  CREATE TABLE IF NOT EXISTS admissions (
    id TEXT PRIMARY KEY, inquiry_no TEXT UNIQUE NOT NULL, student_name TEXT NOT NULL, class_applied TEXT NOT NULL,
    guardian_name TEXT, phone TEXT, address TEXT, previous_school TEXT, status TEXT NOT NULL DEFAULT 'inquiry',
    notes TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS user_student_map (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), student_id TEXT NOT NULL REFERENCES students(id),
    relation TEXT NOT NULL DEFAULT 'parent', created_at TEXT NOT NULL, UNIQUE(user_id,student_id)
  );

  CREATE TABLE IF NOT EXISTS contact_messages (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, message TEXT NOT NULL,
    source TEXT DEFAULT 'website', status TEXT DEFAULT 'new', created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS staff (
    id TEXT PRIMARY KEY, user_id TEXT, name TEXT NOT NULL, role TEXT, phone TEXT, email TEXT,
    qualification TEXT, status TEXT DEFAULT 'active', created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS classes (
    id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, sort_order INTEGER DEFAULT 0, status TEXT DEFAULT 'active'
  );
  CREATE TABLE IF NOT EXISTS sections (
    id TEXT PRIMARY KEY, class_name TEXT NOT NULL, name TEXT NOT NULL, status TEXT DEFAULT 'active', UNIQUE(class_name,name)
  );
  CREATE TABLE IF NOT EXISTS timetable (
    id TEXT PRIMARY KEY, class_name TEXT NOT NULL, section TEXT NOT NULL, day_of_week TEXT NOT NULL,
    period_name TEXT, subject_id TEXT, teacher_id TEXT, start_time TEXT, end_time TEXT, room TEXT
  );
  CREATE TABLE IF NOT EXISTS exams (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, session_name TEXT, class_name TEXT, term TEXT, status TEXT DEFAULT 'draft', created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS exam_marks (
    id TEXT PRIMARY KEY, exam_id TEXT NOT NULL, student_id TEXT NOT NULL, subject_id TEXT, marks_obtained REAL, max_marks REAL, grade TEXT, remarks TEXT,
    UNIQUE(exam_id,student_id,subject_id)
  );
  CREATE TABLE IF NOT EXISTS certificates (
    id TEXT PRIMARY KEY, student_id TEXT, cert_type TEXT NOT NULL, cert_no TEXT NOT NULL UNIQUE, issue_date TEXT, status TEXT DEFAULT 'issued', remarks TEXT, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS books (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, author TEXT, isbn TEXT, copies_total INTEGER DEFAULT 1, copies_available INTEGER DEFAULT 1, status TEXT DEFAULT 'active', created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS book_issues (
    id TEXT PRIMARY KEY, book_id TEXT NOT NULL, student_id TEXT, staff_id TEXT, issued_on TEXT NOT NULL, due_on TEXT, returned_on TEXT, fine_amount REAL DEFAULT 0, status TEXT DEFAULT 'issued'
  );
  CREATE TABLE IF NOT EXISTS assets (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT, location TEXT, quantity INTEGER DEFAULT 1, condition_status TEXT DEFAULT 'ok', status TEXT DEFAULT 'active', created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS leave_requests (
    id TEXT PRIMARY KEY, user_id TEXT, role TEXT, name TEXT, from_date TEXT, to_date TEXT, reason TEXT, status TEXT DEFAULT 'pending', created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS fee_heads (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, amount REAL NOT NULL DEFAULT 0, frequency TEXT DEFAULT 'monthly', class_name TEXT, session_name TEXT, status TEXT DEFAULT 'active'
  );
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);

  ensureColumn('users','must_change_password','must_change_password INTEGER NOT NULL DEFAULT 0');

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
    CREATE INDEX IF NOT EXISTS idx_sessions_user_expires ON sessions(user_id, expires_at);
    CREATE INDEX IF NOT EXISTS idx_students_admission ON students(admission_no);
    CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON attendance(student_id,date);
    CREATE INDEX IF NOT EXISTS idx_att_entries_session ON attendance_entries(session_id);
    CREATE INDEX IF NOT EXISTS idx_absence_student_date ON absence_cases(student_id,date);
    CREATE INDEX IF NOT EXISTS idx_homework_class ON homework(class_name,section);
    CREATE INDEX IF NOT EXISTS idx_notifications_student ON notifications(student_id);
    CREATE INDEX IF NOT EXISTS idx_invoices_student ON fee_invoices(student_id);
    CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at);
    CREATE TRIGGER IF NOT EXISTS trg_audit_no_update BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT,'audit_log is append-only'); END;
    CREATE TRIGGER IF NOT EXISTS trg_audit_no_delete BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT,'audit_log is append-only'); END;
  `);

  const count = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  if (count === 0) seed();
  seedPaperlessData();
  cleanupExpiredSessions();
}

function seed() {
  const t = now();
  const users = [
    ['admin','System Admin','admin','admin@dav.local','9264431294'],
    ['principal','Dr. Tapas Ghosh','principal','srdavpundag@yahoo.in','9431772415'],
    ['accounts','Accounts Office','accountant','accounts@dav.local',''],
    ['teacher','Sunita Kumari (Hindi)','teacher','teacher@dav.local','9000000099'],
    ['guard','Gate Guard','guard','guard@dav.local',''],
  ];
  const stmt = db.prepare(`INSERT INTO users (id,username,name,role,password_hash,email,phone,status,must_change_password,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  for (const [username,name,role,email,phone] of users) {
    stmt.run(id('usr_'), username, name, role, hashPassword('Dav@12345'), email, phone, 'active', 1, t, t);
  }
  const nstmt = db.prepare(`INSERT INTO notices (id,title,body,audience,status,published_at,created_by) VALUES (?,?,?,?,?,?,?)`);
  nstmt.run(id('ntc_'),'Welcome to S.R. DAV Public School, Pundag','Official school website and ERP portal are active. Please contact the school office for admissions and support.','all','published',t,'system');
  nstmt.run(id('ntc_'),'Attendance & Homework Live','Teachers can mark class attendance and post homework/notes. Parents get notification logs.','all','published',t,'system');
  const sstmt = db.prepare(`INSERT INTO students (id,admission_no,name,class_name,section,dob,guardian_name,guardian_phone,address,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  sstmt.run(id('stu_'),'SRD-2026-0001','Aarav Kumar','VIII','A','2012-05-10','Ramesh Kumar','9000000001','Pundag, Ranchi','active',t,t);
  sstmt.run(id('stu_'),'SRD-2026-0002','Priya Singh','VIII','A','2012-08-21','Suman Singh','9000000002','Ranchi','active',t,t);
  sstmt.run(id('stu_'),'SRD-2026-0003','Rahul Das','IX','B','2011-03-15','Mohan Das','9000000003','Ranchi','active',t,t);
  db.prepare(`INSERT OR REPLACE INTO settings(key,value) VALUES ('school_name','S.R. DAV Public School, Pundag, Ranchi')`).run();
}

function seedPaperlessData() {
  const t = now();
  if (get(`SELECT COUNT(*) c FROM subjects`).c === 0) {
    for (const name of ['Hindi','English','Maths','Science','Social Science']) {
      run(`INSERT INTO subjects (id,name) VALUES (?,?)`, id('sub_'), name);
    }
  }
  const teacherUser = get(`SELECT id,name FROM users WHERE username='teacher'`);
  if (teacherUser && !get(`SELECT id FROM teachers WHERE user_id=?`, teacherUser.id)) {
    run(`INSERT INTO teachers (id,user_id,name,subject_specialty,phone,status,created_at) VALUES (?,?,?,?,?,?,?)`,
      id('tch_'), teacherUser.id, teacherUser.name, 'Hindi', '9000000099', 'active', t);
  }
  const teacher = get(`SELECT * FROM teachers LIMIT 1`);
  const hindi = get(`SELECT * FROM subjects WHERE name='Hindi'`);
  const eng = get(`SELECT * FROM subjects WHERE name='English'`);
  if (teacher && hindi && get(`SELECT COUNT(*) c FROM teacher_assignments`).c === 0) {
    run(`INSERT INTO teacher_assignments (id,teacher_id,class_name,section,subject_id,period_name,created_at) VALUES (?,?,?,?,?,?,?)`, id('ta_'), teacher.id,'VIII','A',hindi.id,'Period 1',t);
    run(`INSERT INTO teacher_assignments (id,teacher_id,class_name,section,subject_id,period_name,created_at) VALUES (?,?,?,?,?,?,?)`, id('ta_'), teacher.id,'IX','B',hindi.id,'Period 2',t);
  }
  if (teacher && eng && !get(`SELECT id FROM teacher_assignments WHERE subject_id=? AND class_name='IX'`, eng.id)) {
    // keep demo minimal
  }
  if (get(`SELECT COUNT(*) c FROM bus_routes`).c === 0) {
    const r1 = id('bus_'); const r2 = id('bus_');
    run(`INSERT INTO bus_routes (id,route_name,bus_no,driver_name,status) VALUES (?,?,?,?,?)`, r1,'Route 1 - Pundag','JH-01-1001','Raju Driver','active');
    run(`INSERT INTO bus_routes (id,route_name,bus_no,driver_name,status) VALUES (?,?,?,?,?)`, r2,'Route 2 - Ranchi City','JH-01-1002','Amit Driver','active');
    const s1=get(`SELECT id FROM students WHERE admission_no='SRD-2026-0001'`);
    if(s1) run(`INSERT INTO student_transport (id,student_id,route_id,stop_name) VALUES (?,?,?,?)`, id('st_'), s1.id, r1, 'Pundag Gate');
    run(`INSERT INTO bus_trips (id,route_id,trip_date,direction,status,delay_minutes,reason,updated_at) VALUES (?,?,?,?,?,?,?,?)`, id('trip_'), r1, now().slice(0,10),'Morning','Delayed',20,'Traffic near Pundag road',now());
  }
  if (get(`SELECT COUNT(*) c FROM homework`).c === 0 && teacher && hindi) {
    run(`INSERT INTO homework (id,class_name,section,subject_id,teacher_id,teacher_name,type,title,description,due_date,status,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      id('hw_'),'VIII','A',hindi.id,teacher.id,teacher.name,'Homework','Hindi Chapter 3 - प्रश्न उत्तर','पाठ 3 के प्रश्न 1-10 लिखें।', new Date(Date.now()+2*86400000).toISOString().slice(0,10),'published',t);
  }
}

export function cleanupExpiredSessions(){ try { run(`DELETE FROM sessions WHERE expires_at < ?`, now()); } catch {} }
export function audit({actor, action, entityType, entityId, oldValue, newValue, reason, ip}) {
  db.prepare(`INSERT INTO audit_log (id,actor_user_id,actor_name,action,entity_type,entity_id,old_value,new_value,reason,ip,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(
    id('aud_'), actor?.id||null, actor?.name||actor?.username||'system', action, entityType||null, entityId||null,
    oldValue ? JSON.stringify(oldValue) : null, newValue ? JSON.stringify(newValue) : null, reason||null, ip||null, now()
  );
}
export function q(sql, ...params){ return db.prepare(sql).all(...params); }
export function get(sql, ...params){ return db.prepare(sql).get(...params); }
export function run(sql, ...params){ return db.prepare(sql).run(...params); }
