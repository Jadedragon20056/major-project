import express from 'express';
import db from '../db.js';
import { authenticateAdmin } from '../middleware/auth.js';
import { evaluateGeofenceLocation } from '../utils/location.js';
import {
  getTodayDateString,
  getCurrentTimeString,
  formatDate,
  parseTimeToMinutes,
  getMinutesDifference,
  isLate,
  calculateOvertimeMinutes,
  formatMinutesDuration,
  getWeekDaysIST
} from '../utils/time.js';

const router = express.Router();

// Track recent checkout timestamps in memory to prevent rapid frame double-scans from reporting 'already checked out'
const recentCheckoutTimes = new Map();

const USER_SELECT_FIELDS = `
  id, employee_id, name, department, designation, profile_image, status,
  work_location_name, work_latitude, work_longitude, geofence_radius_meters,
  shift_start_time, shift_end_time, late_threshold_time
`;

function verifyAttendanceGeofence(location, user) {
  const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get();
  const geo = evaluateGeofenceLocation(location, settings, user);
  return { settings, geo };
}

function buildLocationPayload(geo) {
  return {
    latitude: geo.latitude,
    longitude: geo.longitude,
    distanceMeters: geo.distanceMeters,
    radiusMeters: geo.radiusMeters,
    withinGeofence: geo.withinGeofence,
    targetLatitude: geo.targetLatitude,
    targetLongitude: geo.targetLongitude,
    targetLocationName: geo.targetLocationName,
    targetSource: geo.targetSource
  };
}

function buildGeofenceErrorPayload(geo) {
  return {
    success: false,
    outOfRange: geo.outOfRange,
    locationRequired: geo.configured && geo.latitude === null,
    distanceMeters: geo.distanceMeters,
    radiusMeters: geo.radiusMeters,
    targetLatitude: geo.targetLatitude,
    targetLongitude: geo.targetLongitude,
    targetLocationName: geo.targetLocationName,
    submittedLatitude: geo.latitude,
    submittedLongitude: geo.longitude,
    message: geo.message
  };
}

function insertCheckInRecord({ userId, today, timeNow, status, confidence, notes, geo }) {
  const result = db.prepare(`
    INSERT INTO attendance (
      user_id, date, check_in, check_out, status, recognition_confidence, notes,
      check_in_lat, check_in_lng, location_distance_meters,
      target_latitude, target_longitude, target_location_name, location_verified
    )
    VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    userId,
    today,
    timeNow,
    status,
    confidence ? Number(confidence) : 0.95,
    notes || 'Facial Recognition Verified',
    geo.latitude,
    geo.longitude,
    geo.distanceMeters,
    geo.targetLatitude,
    geo.targetLongitude,
    geo.targetLocationName,
    geo.withinGeofence ? 1 : 0
  );
  return db.prepare('SELECT * FROM attendance WHERE id = ?').get(result.lastInsertRowid);
}

function updateCheckOutRecord({ existing, timeNow, notes, geo, user }) {
  const shiftEndTime = user?.shift_end_time || '18:30';
  const overtimeMinutes = calculateOvertimeMinutes(timeNow, shiftEndTime, existing?.check_in, existing?.status);
  const newStatus = overtimeMinutes > 0 ? 'Overtime' : (existing.status === 'Overtime' ? 'Present' : existing.status);

  let updatedNotes = notes || existing.notes;
  if (overtimeMinutes > 0) {
    const otTag = `Overtime: ${formatMinutesDuration(overtimeMinutes)}`;
    if (!updatedNotes) {
      updatedNotes = otTag;
    } else if (updatedNotes.includes('(Overtime:')) {
      updatedNotes = updatedNotes.replace(/\(Overtime:[^)]+\)/, `(${otTag})`);
    } else if (!updatedNotes.includes('Overtime:')) {
      updatedNotes = `${updatedNotes} (${otTag})`;
    }
  } else if (updatedNotes && updatedNotes.includes('(Overtime:')) {
    updatedNotes = updatedNotes.replace(/\s*\(Overtime:[^)]+\)/, '');
  }

  db.prepare(`
    UPDATE attendance
    SET check_out = ?,
        status = ?,
        overtime_minutes = ?,
        notes = COALESCE(?, notes),
        check_out_lat = COALESCE(?, check_out_lat),
        check_out_lng = COALESCE(?, check_out_lng),
        check_out_distance_meters = COALESCE(?, check_out_distance_meters),
        location_distance_meters = COALESCE(location_distance_meters, ?),
        target_latitude = COALESCE(target_latitude, ?),
        target_longitude = COALESCE(target_longitude, ?),
        target_location_name = COALESCE(target_location_name, ?),
        location_verified = CASE WHEN ? = 1 THEN 1 ELSE location_verified END
    WHERE id = ?
  `).run(
    timeNow,
    newStatus,
    overtimeMinutes,
    updatedNotes,
    geo.latitude,
    geo.longitude,
    geo.distanceMeters,
    geo.distanceMeters,
    geo.targetLatitude,
    geo.targetLongitude,
    geo.targetLocationName,
    geo.withinGeofence ? 1 : 0,
    existing.id
  );
  return db.prepare('SELECT * FROM attendance WHERE id = ?').get(existing.id);
}

function buildWeekSummary(userId) {
  const { todayStr, days } = getWeekDaysIST();
  const start = days[0].key;
  const end = days[6].key;

  const rows = db.prepare(`
    SELECT date, check_in, check_out, status, overtime_minutes
    FROM attendance
    WHERE user_id = ? AND date >= ? AND date <= ?
  `).all(userId, start, end);
  const byDate = new Map(rows.map((row) => [row.date, row]));

  const settings = db.prepare('SELECT working_days FROM settings WHERE id = 1').get();
  const workingDaysList = (settings?.working_days || 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday')
    .split(',')
    .map((s) => s.trim().toLowerCase());

  const user = db.prepare('SELECT created_at FROM users WHERE id = ?').get(userId);
  let userCreatedDate = null;
  if (user?.created_at) {
    try {
      userCreatedDate = formatDate(user.created_at);
    } catch (e) {
      userCreatedDate = user.created_at.slice(0, 10);
    }
  }

  const weekdayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

  return days.map((dayItem) => {
    const key = dayItem.key;
    const record = byDate.get(key);
    const dayOfWeekName = weekdayNames[dayItem.dayOfWeekIndex];
    const isWorkingDay = workingDaysList.includes(dayOfWeekName);
    const isToday = key === todayStr;
    const isFuture = key > todayStr;
    const isBeforeRegistration = userCreatedDate ? key < userCreatedDate : false;

    let computedStatus = null;
    if (record) {
      computedStatus = record.status;
    } else if (isFuture) {
      computedStatus = null;
    } else if (!isWorkingDay) {
      computedStatus = 'Off';
    } else if (isBeforeRegistration) {
      computedStatus = '—';
    } else if (isToday) {
      computedStatus = null;
    } else {
      computedStatus = 'Absent';
    }

    return {
      date: key,
      label: dayItem.label,
      isToday,
      isFuture,
      isWorkingDay,
      isBeforeRegistration,
      checkIn: record?.check_in || null,
      checkOut: record?.check_out || null,
      status: computedStatus,
      overtimeMinutes: record?.overtime_minutes || 0
    };
  });
}

// POST /api/attendance/check-in - Record employee check-in via face recognition or kiosk
router.post('/check-in', (req, res) => {
  try {
    const { userId, confidence, notes, location } = req.body;

    if (!userId) {
      return res.status(400).json({ success: false, message: 'User ID is required' });
    }

    const user = db.prepare(`SELECT ${USER_SELECT_FIELDS} FROM users WHERE id = ?`).get(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    if (user.status !== 'active') {
      return res.status(403).json({ success: false, message: `Account for ${user.name} is inactive. Attendance cannot be marked.` });
    }

    const { settings, geo } = verifyAttendanceGeofence(location, user);
    if (!geo.valid) {
      return res.status(geo.status).json(buildGeofenceErrorPayload(geo));
    }

    const today = getTodayDateString();
    const timeNow = getCurrentTimeString();

    // Prevent duplicate attendance for today
    const existing = db.prepare('SELECT * FROM attendance WHERE user_id = ? AND date = ?').get(userId, today);
    if (existing) {
      let elapsedSeconds = 999999;
      if (existing.created_at) {
        try {
          const createdMs = new Date(existing.created_at.includes('T') ? existing.created_at : existing.created_at.replace(' ', 'T') + 'Z').getTime();
          elapsedSeconds = Math.max(0, Math.floor((Date.now() - createdMs) / 1000));
        } catch (e) {}
      }

      // If check-in was created within the last 30 seconds, treat as the current successful check-in
      if (elapsedSeconds < 30) {
        return res.status(200).json({
          success: true,
          message: 'Attendance Marked Successfully',
          record: existing,
          user,
          time: existing.check_in,
          date: today,
          status: existing.status,
          location: buildLocationPayload(geo)
        });
      }

      return res.status(409).json({
        success: false,
        duplicate: true,
        message: `Attendance has already been marked today for ${user.name}.`,
        existingRecord: {
          ...existing,
          user
        }
      });
    }

    // Determine status: Late or Present
    const lateThreshold = user.late_threshold_time || (settings ? settings.late_threshold_time : '09:45');
    const status = isLate(timeNow, lateThreshold) ? 'Late' : 'Present';

    const record = insertCheckInRecord({ userId, today, timeNow, status, confidence, notes, geo });

    return res.status(201).json({
      success: true,
      message: 'Attendance Marked Successfully',
      record,
      user,
      time: timeNow,
      date: today,
      status,
      location: buildLocationPayload(geo)
    });
  } catch (error) {
    console.error('Check-in error:', error);
    return res.status(500).json({ success: false, message: 'Failed to record check-in' });
  }
});

// POST /api/attendance/check-out - Record employee check-out
router.post('/check-out', (req, res) => {
  try {
    const { userId, notes, location } = req.body;

    if (!userId) {
      return res.status(400).json({ success: false, message: 'User ID is required' });
    }

    const user = db.prepare(`SELECT ${USER_SELECT_FIELDS} FROM users WHERE id = ?`).get(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    const { geo } = verifyAttendanceGeofence(location, user);
    if (!geo.valid) {
      return res.status(geo.status).json(buildGeofenceErrorPayload(geo));
    }

    const today = getTodayDateString();
    const timeNow = getCurrentTimeString();

    const existing = db.prepare('SELECT * FROM attendance WHERE user_id = ? AND date = ?').get(userId, today);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: `No check-in record found for ${user.name} today. Please check in first.`
      });
    }

    if (existing.check_out) {
      return res.status(409).json({
        success: false,
        duplicate: true,
        message: `Check-out has already been recorded for ${user.name} today at ${existing.check_out}.`,
        record: existing
      });
    }

    const updated = updateCheckOutRecord({ existing, timeNow, notes, geo, user });

    return res.json({
      success: true,
      message: 'Check-out recorded successfully',
      record: updated,
      user,
      checkOutTime: timeNow,
      location: buildLocationPayload(geo)
    });
  } catch (error) {
    console.error('Check-out error:', error);
    return res.status(500).json({ success: false, message: 'Failed to record check-out' });
  }
});

// POST /api/attendance/mark - First scan checks in, the next scan checks out
router.post('/mark', (req, res) => {
  try {
    const { userId, confidence, notes, location } = req.body;

    if (!userId) {
      return res.status(400).json({ success: false, message: 'User ID is required' });
    }

    const user = db.prepare(`SELECT ${USER_SELECT_FIELDS} FROM users WHERE id = ?`).get(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    if (user.status !== 'active') {
      return res.status(403).json({ success: false, message: `Account for ${user.name} is inactive. Attendance cannot be marked.` });
    }

    const { settings, geo } = verifyAttendanceGeofence(location, user);
    if (!geo.valid) {
      return res.status(geo.status).json(buildGeofenceErrorPayload(geo));
    }

    const today = getTodayDateString();
    const timeNow = getCurrentTimeString();
    const existing = db.prepare('SELECT * FROM attendance WHERE user_id = ? AND date = ?').get(userId, today);

    const locationPayload = buildLocationPayload(geo);

    if (!existing) {
      const lateThreshold = user.late_threshold_time || (settings ? settings.late_threshold_time : '09:45');
      const status = isLate(timeNow, lateThreshold) ? 'Late' : 'Present';

      const record = insertCheckInRecord({ userId, today, timeNow, status, confidence, notes, geo });
      return res.status(201).json({
        success: true,
        action: 'check-in',
        message: 'Checked in successfully',
        record,
        user,
        time: timeNow,
        date: today,
        status,
        checkIn: timeNow,
        checkOut: null,
        location: locationPayload,
        week: buildWeekSummary(userId)
      });
    }

    if (!existing.check_out) {
      let elapsedSeconds = 999999;
      if (existing.created_at) {
        try {
          const createdMs = new Date(existing.created_at.includes('T') ? existing.created_at : existing.created_at.replace(' ', 'T') + 'Z').getTime();
          elapsedSeconds = Math.max(0, Math.floor((Date.now() - createdMs) / 1000));
        } catch (e) {}
      }

      // If scanned within 30 seconds of check-in creation, return the successful check-in response!
      // This prevents rapid double frames from the camera feed or network latency from overriding
      // the initial "Checked in successfully" message with "already checked in today".
      if (elapsedSeconds < 30) {
        return res.status(200).json({
          success: true,
          action: 'check-in',
          message: 'Checked in successfully',
          record: existing,
          user,
          time: existing.check_in,
          date: today,
          status: existing.status,
          checkIn: existing.check_in,
          checkOut: null,
          location: locationPayload,
          week: buildWeekSummary(userId)
        });
      }

      const minutesSinceCheckIn = getMinutesDifference(existing.check_in, timeNow);
      let elapsedMinutes = minutesSinceCheckIn;
      if (elapsedSeconds < 999999) {
        const diffCreatedMins = Math.floor(elapsedSeconds / 60);
        if (diffCreatedMins >= 0 && diffCreatedMins < elapsedMinutes) {
          elapsedMinutes = diffCreatedMins;
        }
      }

      // If scanned within 5 minutes of check-in, do NOT check out (prevents accidental immediate check-out)
      if (elapsedMinutes < 5) {
        return res.json({
          success: true,
          action: 'already-checked-in',
          alreadyCheckedIn: true,
          message: `Welcome back, ${user.name}! You already checked in today at ${existing.check_in}. Check-out is available after 5 minutes.`,
          record: existing,
          user,
          time: existing.check_in,
          date: today,
          status: existing.status,
          checkIn: existing.check_in,
          checkOut: null,
          location: locationPayload,
          week: buildWeekSummary(userId)
        });
      }

      const record = updateCheckOutRecord({ existing, timeNow, notes, geo, user });
      recentCheckoutTimes.set(userId, Date.now());
      return res.json({
        success: true,
        action: 'check-out',
        message: 'Checked out successfully',
        record,
        user,
        time: timeNow,
        date: today,
        status: record.status,
        checkIn: existing.check_in,
        checkOut: timeNow,
        location: locationPayload,
        week: buildWeekSummary(userId)
      });
    }

    // Both check_in and check_out are already present
    const lastCheckoutAt = recentCheckoutTimes.get(userId) || 0;
    const secondsSinceThisCheckout = Math.floor((Date.now() - lastCheckoutAt) / 1000);
    if (secondsSinceThisCheckout < 30) {
      return res.json({
        success: true,
        action: 'check-out',
        message: 'Checked out successfully',
        record: existing,
        user,
        time: existing.check_out,
        date: today,
        status: existing.status,
        checkIn: existing.check_in,
        checkOut: existing.check_out,
        location: locationPayload,
        week: buildWeekSummary(userId)
      });
    }

    const minutesSinceCheckOut = getMinutesDifference(existing.check_out, timeNow);

    // If scanned again within 5 minutes of checking out, acknowledge completion
    if (minutesSinceCheckOut < 5) {
      return res.json({
        success: true,
        action: 'complete',
        alreadyComplete: true,
        message: `${user.name} already checked out today at ${existing.check_out}.`,
        record: existing,
        user,
        time: existing.check_out,
        date: today,
        status: existing.status,
        checkIn: existing.check_in,
        checkOut: existing.check_out,
        location: locationPayload,
        week: buildWeekSummary(userId)
      });
    }

    // If scanning later in the day (e.g. leaving later or fixing accidental checkout), update departure checkout time
    const updatedRecord = updateCheckOutRecord({
      existing,
      timeNow,
      notes: existing.notes ? `${existing.notes}; Departure updated at ${timeNow}` : `Departure updated at ${timeNow}`,
      geo,
      user
    });

    return res.json({
      success: true,
      action: 'check-out-updated',
      message: `Departure check-out updated to ${timeNow} for ${user.name}.`,
      record: updatedRecord,
      user,
      time: timeNow,
      date: today,
      status: updatedRecord.status,
      checkIn: existing.check_in,
      checkOut: timeNow,
      location: locationPayload,
      week: buildWeekSummary(userId)
    });
  } catch (error) {
    console.error('Attendance mark error:', error);
    return res.status(500).json({ success: false, message: 'Failed to record attendance' });
  }
});

// GET /api/attendance - Search and filter attendance records
router.get('/', (req, res) => {
  try {
    const { date, startDate, endDate, department, status, search, page = 1, limit = 50 } = req.query;

    let query = `
      SELECT 
        a.id, 
        a.user_id, 
        a.date, 
        a.check_in, 
        a.check_out, 
        a.status, 
        a.recognition_confidence, 
        a.notes, 
        a.check_in_lat,
        a.check_in_lng,
        a.check_out_lat,
        a.check_out_lng,
        a.location_distance_meters,
        a.check_out_distance_meters,
        COALESCE(a.target_latitude, u.work_latitude) AS target_latitude,
        COALESCE(a.target_longitude, u.work_longitude) AS target_longitude,
        COALESCE(a.target_location_name, u.work_location_name) AS target_location_name,
        a.location_verified,
        COALESCE(a.overtime_minutes, 0) AS overtime_minutes,
        a.created_at,
        u.employee_id, 
        u.name, 
        u.email, 
        u.department, 
        u.designation,
        u.profile_image,
        u.shift_start_time,
        u.shift_end_time
      FROM attendance a
      JOIN users u ON a.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (date) {
      query += ` AND a.date = ?`;
      params.push(date);
    } else {
      if (startDate) {
        query += ` AND a.date >= ?`;
        params.push(startDate);
      }
      if (endDate) {
        query += ` AND a.date <= ?`;
        params.push(endDate);
      }
    }

    if (department && department !== 'All') {
      query += ` AND u.department = ?`;
      params.push(department);
    }

    if (status && status !== 'All') {
      query += ` AND a.status = ?`;
      params.push(status);
    }

    if (search) {
      query += ` AND (u.name LIKE ? OR u.employee_id LIKE ? OR u.email LIKE ?)`;
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }

    // Get total count
    const countQuery = `SELECT COUNT(*) as total FROM (${query})`;
    const countResult = db.prepare(countQuery).get(...params);
    const total = countResult ? countResult.total : 0;

    query += ` ORDER BY a.date DESC, a.created_at DESC LIMIT ? OFFSET ?`;
    const offset = (Number(page) - 1) * Number(limit);
    params.push(Number(limit), offset);

    const records = db.prepare(query).all(...params);

    return res.json({
      success: true,
      records,
      pagination: {
        total,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(total / Number(limit))
      }
    });
  } catch (error) {
    console.error('Error fetching attendance:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve attendance records' });
  }
});

// GET /api/attendance/today-status/:userId - Check user's status for today
router.get('/today-status/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const today = getTodayDateString();
    const record = db.prepare('SELECT * FROM attendance WHERE user_id = ? AND date = ?').get(userId, today);
    return res.json({
      success: true,
      hasCheckedIn: !!record,
      hasCheckedOut: !!(record && record.check_out),
      record
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Error checking status' });
  }
});

// GET /api/attendance/:userId - History for single user
router.get('/:userId', (req, res) => {
  try {
    const { userId } = req.params;
    const records = db.prepare(`
      SELECT a.*, u.name, u.employee_id, u.department
      FROM attendance a
      JOIN users u ON a.user_id = u.id
      WHERE a.user_id = ?
      ORDER BY a.date DESC
    `).all(userId);

    return res.json({ success: true, count: records.length, records });
  } catch (error) {
    console.error('Error fetching user attendance:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch attendance history' });
  }
});

// POST /api/attendance/manual - Admin manual entry
router.post('/manual', authenticateAdmin, (req, res) => {
  try {
    const { userId, date, checkIn, checkOut, status, notes } = req.body;

    if (!userId || !date) {
      return res.status(400).json({ success: false, message: 'User ID and Date are required' });
    }

    const existing = db.prepare('SELECT id FROM attendance WHERE user_id = ? AND date = ?').get(userId, date);
    if (existing) {
      return res.status(409).json({ success: false, message: 'An attendance record already exists for this employee on this date. Edit the existing record instead.' });
    }

    const empUser = db.prepare('SELECT shift_end_time FROM users WHERE id = ?').get(userId);
    let otMins = 0;
    if (checkOut) {
      otMins = calculateOvertimeMinutes(checkOut, empUser?.shift_end_time || '18:30', checkIn, status);
    }
    const finalStatus = status ? status : (otMins > 0 ? 'Overtime' : 'Present');

    const insert = db.prepare(`
      INSERT INTO attendance (user_id, date, check_in, check_out, status, recognition_confidence, notes, overtime_minutes)
      VALUES (?, ?, ?, ?, ?, 1.0, ?, ?)
    `);

    const result = insert.run(userId, date, checkIn || '09:30 AM', checkOut || null, finalStatus, notes || 'Manual entry by Administrator', otMins);
    const record = db.prepare('SELECT * FROM attendance WHERE id = ?').get(result.lastInsertRowid);

    return res.status(201).json({ success: true, message: 'Attendance record created manually', record });
  } catch (error) {
    console.error('Manual attendance error:', error);
    return res.status(500).json({ success: false, message: 'Failed to record manual attendance' });
  }
});

// PUT /api/attendance/:id - Admin update attendance record
router.put('/:id', authenticateAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const { date, checkIn, checkOut, status, notes } = req.body;

    const existing = db.prepare('SELECT * FROM attendance WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Record not found' });
    }

    if (date && date !== existing.date) {
      const conflict = db.prepare('SELECT id FROM attendance WHERE user_id = ? AND date = ? AND id != ?').get(existing.user_id, date, id);
      if (conflict) {
        return res.status(409).json({
          success: false,
          message: `An attendance record already exists on ${date} for this employee.`
        });
      }
    }

    const targetUserId = existing.user_id;
    const empUser = db.prepare('SELECT shift_end_time FROM users WHERE id = ?').get(targetUserId);
    const effectiveCheckIn = checkIn !== undefined ? checkIn : existing.check_in;
    const effectiveCheckOut = checkOut !== undefined ? checkOut : existing.check_out;
    let otMins = 0;
    if (effectiveCheckOut) {
      otMins = calculateOvertimeMinutes(effectiveCheckOut, empUser?.shift_end_time || '18:30', effectiveCheckIn, status || existing.status);
    }
    let finalStatus = status;
    if (!finalStatus && otMins > 0 && existing.status !== 'Overtime') {
      finalStatus = 'Overtime';
    }

    db.prepare(`
      UPDATE attendance SET
        date = COALESCE(?, date),
        check_in = COALESCE(?, check_in),
        check_out = COALESCE(?, check_out),
        status = COALESCE(?, status),
        overtime_minutes = ?,
        notes = COALESCE(?, notes)
      WHERE id = ?
    `).run(date || null, checkIn !== undefined ? checkIn : null, checkOut !== undefined ? checkOut : null, finalStatus || null, otMins, notes !== undefined ? notes : null, id);

    const updated = db.prepare('SELECT * FROM attendance WHERE id = ?').get(id);
    return res.json({ success: true, message: 'Attendance record updated successfully', record: updated });
  } catch (error) {
    console.error('Update attendance error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update record' });
  }
});

// DELETE /api/attendance/:id - Admin delete record
router.delete('/:id', authenticateAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT id FROM attendance WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Record not found' });
    }

    db.prepare('DELETE FROM attendance WHERE id = ?').run(id);
    return res.json({ success: true, message: 'Attendance record deleted' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to delete record' });
  }
});

export default router;
