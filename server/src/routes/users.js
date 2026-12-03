import express from 'express';
import db from '../db.js';
import { authenticateAdmin } from '../middleware/auth.js';
import { parseConfiguredLocationInput } from '../utils/location.js';
import { getTodayDateString, getISTParts, normalizeShiftTime } from '../utils/time.js';

const router = express.Router();

// GET /api/users - Get all users with filters and summary
router.get('/', (req, res) => {
  try {
    const { department, status, search } = req.query;
    let query = `
      SELECT 
        u.id, 
        u.employee_id, 
        u.name, 
        u.email, 
        u.phone, 
        u.department, 
        u.designation, 
        u.profile_image, 
        u.status, 
        u.work_location_name,
        u.work_latitude,
        u.work_longitude,
        u.work_map_url,
        u.geofence_radius_meters,
        u.shift_start_time,
        u.shift_end_time,
        u.late_threshold_time,
        u.created_at,
        u.updated_at,
        (CASE WHEN u.face_embedding IS NOT NULL THEN 1 ELSE 0 END) AS face_registered,
        COUNT(a.id) AS total_attendance_marked
      FROM users u
      LEFT JOIN attendance a ON u.id = a.user_id
      WHERE 1=1
    `;
    const params = [];

    if (department && department !== 'All') {
      query += ` AND u.department = ?`;
      params.push(department);
    }
    if (status && status !== 'All') {
      query += ` AND u.status = ?`;
      params.push(status);
    }
    if (search) {
      query += ` AND (u.name LIKE ? OR u.employee_id LIKE ? OR u.email LIKE ?)`;
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }

    query += ` GROUP BY u.id ORDER BY u.employee_id ASC`;

    const users = db.prepare(query).all(...params);
    return res.json({ success: true, count: users.length, users });
  } catch (error) {
    console.error('Error fetching users:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch employees' });
  }
});

// Helper to generate next Employee ID (EMP001, EMP002, ...)
router.get('/next-id', (req, res) => {
  try {
    const lastUser = db.prepare(`
      SELECT employee_id FROM users 
      WHERE employee_id LIKE 'EMP%' 
      ORDER BY id DESC LIMIT 1
    `).get();

    let nextId = 'EMP001';
    if (lastUser && lastUser.employee_id) {
      const match = lastUser.employee_id.match(/EMP(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10) + 1;
        nextId = `EMP${String(num).padStart(3, '0')}`;
      }
    }
    return res.json({ success: true, nextId });
  } catch (error) {
    return res.json({ success: true, nextId: 'EMP001' });
  }
});

// GET /api/users/:id - Get single user with detailed attendance stats
router.get('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const user = db.prepare(`
      SELECT 
        id, employee_id, name, email, phone, department, designation, 
        profile_image, status, work_location_name, work_latitude, work_longitude, work_map_url, geofence_radius_meters,
        shift_start_time, shift_end_time, late_threshold_time,
        created_at, updated_at,
        (CASE WHEN face_embedding IS NOT NULL THEN 1 ELSE 0 END) AS face_registered
      FROM users WHERE id = ?
    `).get(id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    // Attendance summary covers the same current-month period shown by the calendar in IST.
    const { year, month, day: todayDate } = getISTParts();
    const monthStart = `${year}-${String(month).padStart(2, '0')}-01`;
    const today = getTodayDateString();

    const stats = db.prepare(`
      SELECT 
        COUNT(*) AS total_records,
        SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present_count,
        SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late_count,
        SUM(CASE WHEN status = 'Half-Day' THEN 1 ELSE 0 END) AS half_day_count
      FROM attendance
      WHERE user_id = ? AND date >= ? AND date <= ?
    `).get(id, monthStart, today);

    // Attendance history records across months
    const records = db.prepare(`
      SELECT id, date, check_in, check_out, status, recognition_confidence, notes, created_at
      FROM attendance
      WHERE user_id = ?
      ORDER BY date DESC
      LIMIT 365
    `).all(id);

    // --- Correct attendance % calculation ---
    // Get the working days config from settings (e.g. ["Monday","Tuesday",...])
    const settingsRow = db.prepare(`SELECT working_days FROM settings WHERE id = 1`).get();
    const workingDayNames = settingsRow
      ? settingsRow.working_days.split(',').map(d => d.trim().toLowerCase())
      : ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

    const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

    // Count working days from day 1 up to today (don't count future days)
    let elapsedWorkingDays = 0;
    for (let d = 1; d <= todayDate; d++) {
      const dayOfWeek = new Date(Date.UTC(year, month - 1, d, 12, 0, 0)).getUTCDay(); // 0=Sun..6=Sat
      if (workingDayNames.includes(DAY_NAMES[dayOfWeek])) {
        elapsedWorkingDays++;
      }
    }

    const attended = (stats.present_count || 0) + (stats.late_count || 0) + (stats.half_day_count || 0);
    const absent   = Math.max(0, elapsedWorkingDays - attended);
    const attendancePercentage = elapsedWorkingDays > 0
      ? Number(((attended / elapsedWorkingDays) * 100).toFixed(1))
      : 0;

    return res.json({
      success: true,
      user,
      summary: {
        totalDays: elapsedWorkingDays,
        present: stats.present_count || 0,
        late: stats.late_count || 0,
        absent,
        halfDay: stats.half_day_count || 0,
        attendancePercentage
      },
      records
    });
  } catch (error) {
    console.error('Error fetching user details:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch employee details' });
  }
});

// POST /api/users - Register a new employee
router.post('/', authenticateAdmin, (req, res) => {
  try {
    let {
      employee_id,
      name,
      email,
      phone,
      department,
      designation,
      profile_image,
      shift_start_time,
      shift_end_time,
      late_threshold_time
    } = req.body;

    if (!name || !name.trim() || !department || !department.trim() || !designation || !designation.trim()) {
      return res.status(400).json({ success: false, message: 'Name, department, and designation are required' });
    }

    const normalizedEmail = email && email.trim() ? email.trim().toLowerCase() : null;

    // If employee_id is not given, auto-generate it
    if (!employee_id || !employee_id.trim()) {
      const lastUser = db.prepare(`
        SELECT employee_id FROM users 
        WHERE employee_id LIKE 'EMP%' 
        ORDER BY id DESC LIMIT 1
      `).get();

      let nextNum = 1;
      if (lastUser && lastUser.employee_id) {
        const match = lastUser.employee_id.match(/EMP(\d+)/);
        if (match) nextNum = parseInt(match[1], 10) + 1;
      }
      employee_id = `EMP${String(nextNum).padStart(3, '0')}`;
    }

    const normalizedEmpId = employee_id.trim().toUpperCase();

    // Check duplicate employee_id (and email only if provided)
    const existingById = db.prepare('SELECT id FROM users WHERE employee_id = ?').get(normalizedEmpId);
    if (existingById) {
      return res.status(409).json({ success: false, message: `Employee ID "${normalizedEmpId}" is already in use.` });
    }
    if (normalizedEmail) {
      const existingByEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
      if (existingByEmail) {
        return res.status(409).json({ success: false, message: `Email "${email}" is already registered to another employee.` });
      }
    }

    const loc = parseConfiguredLocationInput(req.body, {});
    if (loc.error) {
      return res.status(400).json({ success: false, message: loc.error });
    }

    const stmt = db.prepare(`
      INSERT INTO users (
        employee_id, name, email, phone, department, designation, profile_image, status,
        work_location_name, work_latitude, work_longitude, work_map_url, geofence_radius_meters,
        shift_start_time, shift_end_time, late_threshold_time
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(
      normalizedEmpId,
      name.trim(),
      normalizedEmail,
      phone && phone.trim() ? phone.trim() : null,
      department.trim(),
      designation.trim(),
      profile_image || null,
      loc.work_location_name,
      loc.work_latitude,
      loc.work_longitude,
      loc.work_map_url,
      loc.geofence_radius_meters,
      shift_start_time ? normalizeShiftTime(shift_start_time, false) : '09:30',
      shift_end_time ? normalizeShiftTime(shift_end_time, true) : '18:30',
      late_threshold_time ? normalizeShiftTime(late_threshold_time, false) : '09:45'
    );

    const newUser = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);

    return res.status(201).json({
      success: true,
      message: 'Employee registered successfully',
      user: newUser
    });
  } catch (error) {
    console.error('Error creating user:', error);
    return res.status(500).json({ success: false, message: error.message || 'Failed to create employee' });
  }
});

// PUT /api/users/:id - Update employee
router.put('/:id', authenticateAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const {
      employee_id,
      name,
      email,
      phone,
      department,
      designation,
      status,
      profile_image,
      shift_start_time,
      shift_end_time,
      late_threshold_time
    } = req.body;

    const existingUser = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!existingUser) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    const normalizedEmail = email !== undefined
      ? (email && email.trim() ? email.trim().toLowerCase() : null)
      : undefined;

    // Check for email collision with other users
    if (normalizedEmail && normalizedEmail !== (existingUser.email || '').toLowerCase()) {
      const emailCollision = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(normalizedEmail, id);
      if (emailCollision) {
        return res.status(409).json({ success: false, message: `Email "${email}" is already registered to another employee.` });
      }
    }

    // Check for employee_id collision
    if (employee_id && employee_id.toUpperCase() !== existingUser.employee_id.toUpperCase()) {
      const idCollision = db.prepare('SELECT id FROM users WHERE employee_id = ? AND id != ?').get(employee_id.toUpperCase(), id);
      if (idCollision) {
        return res.status(409).json({ success: false, message: `Employee ID "${employee_id}" is already in use.` });
      }
    }

    const nextEmail = normalizedEmail !== undefined ? normalizedEmail : existingUser.email;

    const loc = parseConfiguredLocationInput(req.body, existingUser);
    if (loc.error) {
      return res.status(400).json({ success: false, message: loc.error });
    }

    db.prepare(`
      UPDATE users SET
        employee_id = COALESCE(?, employee_id),
        name = COALESCE(?, name),
        email = ?,
        phone = COALESCE(?, phone),
        department = COALESCE(?, department),
        designation = COALESCE(?, designation),
        status = COALESCE(?, status),
        profile_image = COALESCE(?, profile_image),
        work_location_name = ?,
        work_latitude = ?,
        work_longitude = ?,
        work_map_url = ?,
        geofence_radius_meters = ?,
        shift_start_time = COALESCE(?, shift_start_time),
        shift_end_time = COALESCE(?, shift_end_time),
        late_threshold_time = COALESCE(?, late_threshold_time),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      employee_id ? employee_id.trim().toUpperCase() : null,
      name ? name.trim() : null,
      nextEmail,
      phone !== undefined ? phone : null,
      department ? department.trim() : null,
      designation ? designation.trim() : null,
      status || null,
      profile_image || null,
      loc.work_location_name,
      loc.work_latitude,
      loc.work_longitude,
      loc.work_map_url,
      loc.geofence_radius_meters,
      shift_start_time !== undefined ? (shift_start_time ? normalizeShiftTime(shift_start_time, false) : '09:30') : null,
      shift_end_time !== undefined ? (shift_end_time ? normalizeShiftTime(shift_end_time, true) : '18:30') : null,
      late_threshold_time !== undefined ? (late_threshold_time ? normalizeShiftTime(late_threshold_time, false) : '09:45') : null,
      id
    );

    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    return res.json({ success: true, message: 'Employee updated successfully', user: updatedUser });
  } catch (error) {
    console.error('Error updating user:', error);
    return res.status(500).json({ success: false, message: 'Failed to update employee' });
  }
});

// DELETE /api/users/:id - Delete employee
router.delete('/:id', authenticateAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const existingUser = db.prepare('SELECT id, name FROM users WHERE id = ?').get(id);
    if (!existingUser) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    db.prepare('DELETE FROM attendance WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM users WHERE id = ?').run(id);

    return res.json({ success: true, message: `Employee "${existingUser.name}" and associated records removed successfully.` });
  } catch (error) {
    console.error('Error deleting user:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete employee' });
  }
});

// PATCH /api/users/:id/status - Toggle active/inactive
router.patch('/:id/status', authenticateAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    if (!['active', 'inactive'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Status must be active or inactive' });
    }

    db.prepare('UPDATE users SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(status, id);
    return res.json({ success: true, message: `Employee status changed to ${status}` });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update status' });
  }
});

export default router;
