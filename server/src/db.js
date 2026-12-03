import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProduction = process.env.NODE_ENV === 'production';
const dataDir = process.env.SQLITE_DATA_DIR
  ? path.resolve(process.env.SQLITE_DATA_DIR)
  : path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const uploadsDir = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'attendance.db');
const db = new DatabaseSync(dbPath);

// Enable WAL mode & foreign keys for optimal performance and safety
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT DEFAULT 'admin',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      email TEXT UNIQUE,
      phone TEXT,
      department TEXT NOT NULL,
      designation TEXT NOT NULL,
      face_embedding TEXT,
      profile_image TEXT,
      status TEXT DEFAULT 'active',
      shift_start_time TEXT DEFAULT '09:30',
      shift_end_time TEXT DEFAULT '18:30',
      late_threshold_time TEXT DEFAULT '09:45',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      check_in TEXT,
      check_out TEXT,
      status TEXT NOT NULL,
      recognition_confidence REAL,
      notes TEXT,
      overtime_minutes INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, date)
    );

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      company_name TEXT DEFAULT 'VisionCorp Technologies',
      office_start_time TEXT DEFAULT '09:30',
      late_threshold_time TEXT DEFAULT '09:45',
      office_end_time TEXT DEFAULT '18:30',
      working_days TEXT DEFAULT 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday',
      face_match_threshold REAL DEFAULT 0.50,
      departments TEXT DEFAULT 'Engineering,Marketing,Sales,Human Resources,Finance,Operations,Design',
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS advances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      date TEXT NOT NULL,
      note TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS login_locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER REFERENCES admins(id) ON DELETE CASCADE,
      email TEXT,
      role TEXT,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      accuracy REAL,
      distance_meters REAL,
      within_geofence INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const ensureColumns = (table, definitions) => {
    const existing = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name));
    for (const [colName, colDef] of definitions) {
      if (!existing.has(colName)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${colName} ${colDef};`);
      }
    }
  };

  ensureColumns('settings', [
    ['office_latitude', 'REAL'],
    ['office_longitude', 'REAL'],
    ['office_location_name', 'TEXT'],
    ['office_map_url', 'TEXT'],
    ['geofence_radius_meters', 'INTEGER DEFAULT 1000'],
  ]);

  ensureColumns('attendance', [
    ['check_in_lat', 'REAL'],
    ['check_in_lng', 'REAL'],
    ['check_out_lat', 'REAL'],
    ['check_out_lng', 'REAL'],
    ['location_distance_meters', 'REAL'],
    ['check_out_distance_meters', 'REAL'],
    ['target_latitude', 'REAL'],
    ['target_longitude', 'REAL'],
    ['target_location_name', 'TEXT'],
    ['location_verified', 'INTEGER DEFAULT 0'],
    ['overtime_minutes', 'INTEGER DEFAULT 0'],
  ]);

  // Migrate existing users table so email is optional (nullable) without losing FK children
  const userCols = db.prepare('PRAGMA table_info(users)').all();
  const emailCol = userCols.find(c => c.name === 'email');
  if (emailCol && emailCol.notnull === 1) {
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      db.exec(`
        BEGIN TRANSACTION;
        CREATE TABLE users_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          employee_id TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          email TEXT UNIQUE,
          phone TEXT,
          department TEXT NOT NULL,
          designation TEXT NOT NULL,
          face_embedding TEXT,
          profile_image TEXT,
          status TEXT DEFAULT 'active',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        INSERT INTO users_new (id, employee_id, name, email, phone, department, designation, face_embedding, profile_image, status, created_at, updated_at)
        SELECT id, employee_id, name, NULLIF(TRIM(email), ''), phone, department, designation, face_embedding, profile_image, status, created_at, updated_at
        FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
        COMMIT;
      `);
      console.log('Migrated users table to allow optional email');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  ensureColumns('users', [
    ['work_location_name', 'TEXT'],
    ['work_latitude', 'REAL'],
    ['work_longitude', 'REAL'],
    ['work_map_url', 'TEXT'],
    ['geofence_radius_meters', 'INTEGER DEFAULT 1000'],
    ['shift_start_time', 'TEXT DEFAULT "09:30"'],
    ['shift_end_time', 'TEXT DEFAULT "18:30"'],
    ['late_threshold_time', 'TEXT DEFAULT "09:45"'],
  ]);

  // Bootstrap the first administrator from deployment secrets; demo credentials are development-only.
  const adminCheck = db.prepare('SELECT COUNT(*) as count FROM admins WHERE role = ?').get('admin');
  if (adminCheck.count === 0) {
    const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase()
      || (!isProduction ? 'admin@attendance.com' : '');
    const password = process.env.INITIAL_ADMIN_PASSWORD
      || (!isProduction ? 'admin123' : '');

    if (!email || !password) {
      throw new Error('Set INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD to create the first administrator.');
    }
    if (isProduction && password.length < 12) {
      throw new Error('INITIAL_ADMIN_PASSWORD must be at least 12 characters in production.');
    }

    const salt = bcrypt.genSaltSync(12);
    const hash = bcrypt.hashSync(password, salt);
    db.prepare(`
      INSERT INTO admins (name, email, password_hash, role)
      VALUES (?, ?, ?, ?)
    `).run('System Administrator', email, hash, 'admin');
    console.log(`Seeded initial administrator account: ${email}`);
  }

  // Shared kiosk login is demo-only; production accounts must be created by an administrator.
  if (!isProduction) {
    const employeeLogin = db.prepare('SELECT id FROM admins WHERE email = ?').get('employee@attendance.com');
    if (!employeeLogin) {
      const employeeSalt = bcrypt.genSaltSync(10);
      const employeeHash = bcrypt.hashSync('employee123', employeeSalt);
      db.prepare(`
        INSERT INTO admins (name, email, password_hash, role)
        VALUES (?, ?, ?, ?)
      `).run('Employee Kiosk', 'employee@attendance.com', employeeHash, 'employee');
      console.log('Seeded development employee kiosk login');
    }
  }

  // Seed settings if none exists
  const settingsCheck = db.prepare('SELECT COUNT(*) as count FROM settings').get();
  if (settingsCheck.count === 0) {
    db.prepare(`
      INSERT INTO settings (id, company_name, office_start_time, late_threshold_time, office_end_time, working_days, face_match_threshold, departments)
      VALUES (1, 'VisionCorp Technologies', '09:30', '09:45', '18:30', 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday', 0.50, 'Engineering,Marketing,Sales,Human Resources,Finance,Operations,Design')
    `).run();
    console.log('Initialized system settings');
  }

  // Seed demo employees if users table is empty
  const userCheck = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (userCheck.count === 0 && !isProduction) {
    const seedEmployees = [
      {
        employee_id: 'EMP001',
        name: 'Rahul Sharma',
        email: 'rahul.sharma@example.com',
        phone: '+91 98765 43210',
        department: 'Engineering',
        designation: 'Senior Full Stack Engineer',
        status: 'active'
      },
      {
        employee_id: 'EMP002',
        name: 'Amit Kumar',
        email: 'amit.kumar@example.com',
        phone: '+91 98765 43211',
        department: 'Human Resources',
        designation: 'HR Lead',
        status: 'active'
      },
      {
        employee_id: 'EMP003',
        name: 'Priya Patel',
        email: 'priya.patel@example.com',
        phone: '+91 98765 43212',
        department: 'Design',
        designation: 'Product Designer',
        status: 'active'
      },
      {
        employee_id: 'EMP004',
        name: 'Neha Gupta',
        email: 'neha.gupta@example.com',
        phone: '+91 98765 43213',
        department: 'Marketing',
        designation: 'Growth Specialist',
        status: 'active'
      },
      {
        employee_id: 'EMP005',
        name: 'Vikram Singh',
        email: 'vikram.singh@example.com',
        phone: '+91 98765 43214',
        department: 'Sales',
        designation: 'Account Executive',
        status: 'active'
      }
    ];

    const insertUser = db.prepare(`
      INSERT INTO users (employee_id, name, email, phone, department, designation, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const emp of seedEmployees) {
      insertUser.run(emp.employee_id, emp.name, emp.email, emp.phone, emp.department, emp.designation, emp.status);
    }
    console.log('Seeded initial employees');

    // Seed recent attendance for testing history and charts
    const today = new Date().toISOString().split('T')[0];
    const insertAtt = db.prepare(`
      INSERT INTO attendance (user_id, date, check_in, check_out, status, recognition_confidence, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    // Rahul: checked in on time today
    insertAtt.run(1, today, '09:24 AM', null, 'Present', 0.96, 'Face recognized accurately');
    // Amit: checked in late today
    insertAtt.run(2, today, '10:05 AM', null, 'Late', 0.92, 'Late arrival threshold exceeded');
    // Priya: checked in yesterday
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    insertAtt.run(1, yesterday, '09:15 AM', '06:30 PM', 'Present', 0.95, null);
    insertAtt.run(2, yesterday, '09:20 AM', '06:15 PM', 'Present', 0.94, null);
    insertAtt.run(3, yesterday, '09:10 AM', '06:40 PM', 'Present', 0.97, null);
    insertAtt.run(4, yesterday, '10:12 AM', '06:20 PM', 'Late', 0.91, null);
    console.log('Seeded initial attendance records');
  }
}

export default db;
