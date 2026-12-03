import express from 'express';
import db from '../db.js';
import { authenticateAdmin } from '../middleware/auth.js';
import { formatCoords, resolveEffectiveGeofence } from '../utils/location.js';
import {
  getTodayDateString,
  getCurrentMonthString,
  calculateOvertimeMinutes,
  formatMinutesDuration
} from '../utils/time.js';

const router = express.Router();

// GET /api/reports/daily?date=YYYY-MM-DD
router.get('/daily', authenticateAdmin, (req, res) => {
  try {
    const date = req.query.date || getTodayDateString();

    const records = db.prepare(`
      SELECT 
        u.id as user_id,
        u.employee_id,
        u.name,
        u.email,
        u.department,
        u.designation,
        u.status as user_status,
        u.work_location_name,
        u.work_latitude,
        u.work_longitude,
        u.shift_start_time,
        u.shift_end_time,
        COALESCE(a.check_in, '-') as check_in,
        COALESCE(a.check_out, '-') as check_out,
        COALESCE(a.status, 'Absent') as attendance_status,
        COALESCE(a.overtime_minutes, 0) as overtime_minutes,
        COALESCE(a.recognition_confidence, 0) as confidence,
        a.check_in_lat,
        a.check_in_lng,
        a.check_out_lat,
        a.check_out_lng,
        a.location_distance_meters as check_in_distance_meters,
        a.check_out_distance_meters,
        COALESCE(a.target_latitude, u.work_latitude, s.office_latitude) as target_latitude,
        COALESCE(a.target_longitude, u.work_longitude, s.office_longitude) as target_longitude,
        COALESCE(a.target_location_name, u.work_location_name, s.office_location_name) as target_location_name,
        a.location_verified
      FROM users u
      LEFT JOIN settings s ON s.id = 1
      LEFT JOIN attendance a ON u.id = a.user_id AND a.date = ?
      WHERE u.status = 'active'
      ORDER BY u.employee_id ASC
    `).all(date);

    for (const r of records) {
      let otMins = r.overtime_minutes || 0;
      if (r.attendance_status === 'Absent') {
        otMins = 0;
      } else if (r.check_out && r.check_out !== '-') {
        const calculated = calculateOvertimeMinutes(r.check_out, r.shift_end_time || '18:30', r.check_in, r.attendance_status);
        if (otMins <= 0 || calculated > 0) {
          otMins = calculated;
        }
      }
      r.overtime_minutes = otMins;
      r.overtime_formatted = otMins > 0 ? formatMins(otMins) : '-';
      if (otMins > 0 && r.attendance_status === 'Present') {
        r.attendance_status = 'Overtime';
      }
    }

    const summary = {
      total: records.length,
      present: records.filter(r => r.attendance_status === 'Present').length,
      late: records.filter(r => r.attendance_status === 'Late').length,
      overtime: records.filter(r => r.attendance_status === 'Overtime' || (r.overtime_minutes && r.overtime_minutes > 0)).length,
      absent: records.filter(r => r.attendance_status === 'Absent').length,
      halfDay: records.filter(r => r.attendance_status === 'Half-Day').length
    };

    return res.json({ success: true, date, summary, records });
  } catch (error) {
    console.error('Daily report error:', error);
    return res.status(500).json({ success: false, message: 'Failed to generate daily report' });
  }
});

// Helper: parse "HH:MM AM/PM" or "HH:MM" → total minutes since midnight
function parseTimeToMinutes(timeStr) {
  if (!timeStr) return null;
  timeStr = timeStr.trim();
  let hours, minutes;
  const ampmMatch = timeStr.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (ampmMatch) {
    hours = parseInt(ampmMatch[1], 10);
    minutes = parseInt(ampmMatch[2], 10);
    const period = ampmMatch[3].toUpperCase();
    if (period === 'AM' && hours === 12) hours = 0;
    if (period === 'PM' && hours !== 12) hours += 12;
  } else {
    const plainMatch = timeStr.match(/^(\d{1,2}):(\d{2})$/);
    if (plainMatch) {
      hours = parseInt(plainMatch[1], 10);
      minutes = parseInt(plainMatch[2], 10);
    } else {
      return null;
    }
  }
  return hours * 60 + minutes;
}

// Helper: format minutes as "Xh Ym" or "Ym"
function formatMins(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

// Helper: escape a value for CSV output
function csvEscape(val) {
  const str = val === null || val === undefined ? '' : String(val);
  return `"${str.replace(/"/g, '""')}"`;
}

// Shared helper to compute monthly attendance, location distances, advances, and overtime report for YYYY-MM
function buildMonthlyReport(month) {
  const users = db.prepare(`
    SELECT id, employee_id, name, department, designation,
           work_location_name, work_latitude, work_longitude, geofence_radius_meters,
           shift_start_time, shift_end_time
    FROM users
    WHERE status = 'active'
    ORDER BY employee_id ASC
  `).all();

  const userShiftMap = new Map(users.map(u => [u.id, u.shift_end_time || '18:30']));

  const stats = db.prepare(`
    SELECT 
      user_id,
      COUNT(*) as total_logged,
      SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) as present_days,
      SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) as late_days,
      SUM(CASE WHEN status = 'Half-Day' THEN 1 ELSE 0 END) as half_day_days,
      SUM(CASE WHEN status = 'Overtime' THEN 1 ELSE 0 END) as overtime_status_days,
      SUM(COALESCE(overtime_minutes, 0)) as total_overtime_minutes
    FROM attendance
    WHERE date LIKE ?
    GROUP BY user_id
  `).all(`${month}%`);

  const statsMap = new Map();
  for (const s of stats) {
    statsMap.set(s.user_id, s);
  }

  // Calculate actual total days in the selected month dynamically
  const [year, monthNum] = month.split('-').map(Number);
  const workingDays = new Date(year, monthNum, 0).getDate(); // e.g. 31 for Oct, 30 for Nov, 28/29 for Feb

  // Fetch all late records for this month to compute total late hours
  const lateRecords = db.prepare(`
    SELECT user_id, date, check_in
    FROM attendance
    WHERE date LIKE ? AND status = 'Late' AND check_in IS NOT NULL
    ORDER BY date ASC
  `).all(`${month}%`);

  // Fetch all attendance records with check_out for this month to compute overtime hours & breakdown
  const monthlyCheckOutRecords = db.prepare(`
    SELECT user_id, date, check_in, check_out, overtime_minutes, status
    FROM attendance
    WHERE date LIKE ? AND check_out IS NOT NULL
    ORDER BY date ASC
  `).all(`${month}%`);

  const overtimeMap = new Map(); // user_id → { totalMins, days, details[] }
  for (const rec of monthlyCheckOutRecords) {
    if (rec.status === 'Absent') continue;

    const shiftEnd = userShiftMap.get(rec.user_id) || '18:30';
    const otMins = calculateOvertimeMinutes(rec.check_out, shiftEnd, rec.check_in, rec.status);

    if (otMins > 0) {
      if (!overtimeMap.has(rec.user_id)) overtimeMap.set(rec.user_id, { totalMins: 0, days: 0, details: [] });
      const entry = overtimeMap.get(rec.user_id);
      entry.totalMins += otMins;
      entry.days += 1;
      entry.details.push({
        date: rec.date,
        check_out: rec.check_out,
        shift_end: shiftEnd,
        minutes_overtime: otMins,
        formatted: formatMins(otMins)
      });
    }
  }

  // Get late threshold and global office geofence from settings
  const settingsRow = db.prepare(`
    SELECT late_threshold_time, office_latitude, office_longitude, office_location_name, company_name, geofence_radius_meters
    FROM settings WHERE id = 1
  `).get();
  const thresholdTime = settingsRow ? settingsRow.late_threshold_time : '09:45';
  const thresholdMinutes = parseTimeToMinutes(thresholdTime);

  // Build map: user_id → { totalMins, details[] }
  const lateMap = new Map();
  for (const rec of lateRecords) {
    const checkInMins = parseTimeToMinutes(rec.check_in);
    if (checkInMins === null || thresholdMinutes === null) continue;
    const diff = checkInMins - thresholdMinutes;
    if (diff > 0) {
      if (!lateMap.has(rec.user_id)) lateMap.set(rec.user_id, { totalMins: 0, details: [] });
      const entry = lateMap.get(rec.user_id);
      entry.totalMins += diff;
      entry.details.push({
        date: rec.date,
        check_in: rec.check_in,
        minutes_late: diff,
        formatted: formatMins(diff)
      });
    }
  }

  // Fetch location logs for this month per user
  const locationRows = db.prepare(`
    SELECT user_id, date, check_in, check_out,
           check_in_lat, check_in_lng, location_distance_meters,
           check_out_lat, check_out_lng, check_out_distance_meters,
           target_latitude, target_longitude, target_location_name, location_verified
    FROM attendance
    WHERE date LIKE ?
    ORDER BY date DESC
  `).all(`${month}%`);

  const locationMap = new Map(); // user_id → { distances[], scans[] }
  for (const row of locationRows) {
    if (!locationMap.has(row.user_id)) locationMap.set(row.user_id, { distances: [], scans: [] });
    const entry = locationMap.get(row.user_id);
    if (row.location_distance_meters !== null && row.location_distance_meters !== undefined) {
      entry.distances.push(Math.round(row.location_distance_meters));
    }
    if (row.check_out_distance_meters !== null && row.check_out_distance_meters !== undefined) {
      entry.distances.push(Math.round(row.check_out_distance_meters));
    }
    if (row.check_in_lat !== null || row.check_out_lat !== null || row.location_distance_meters !== null) {
      entry.scans.push({
        date: row.date,
        check_in: row.check_in,
        check_out: row.check_out,
        check_in_lat: row.check_in_lat,
        check_in_lng: row.check_in_lng,
        check_in_distance_meters: row.location_distance_meters !== null && row.location_distance_meters !== undefined ? Math.round(row.location_distance_meters) : null,
        check_out_lat: row.check_out_lat,
        check_out_lng: row.check_out_lng,
        check_out_distance_meters: row.check_out_distance_meters !== null && row.check_out_distance_meters !== undefined ? Math.round(row.check_out_distance_meters) : null,
        target_latitude: row.target_latitude,
        target_longitude: row.target_longitude,
        target_location_name: row.target_location_name,
        location_verified: row.location_verified
      });
    }
  }

  // Fetch advances for this month and build per-user map
  const advanceRows = db.prepare(`
    SELECT user_id, id, amount, date, note
    FROM advances
    WHERE date LIKE ?
    ORDER BY date ASC
  `).all(`${month}%`);

  const advancesMap = new Map(); // user_id → { total, entries[] }
  for (const adv of advanceRows) {
    if (!advancesMap.has(adv.user_id)) advancesMap.set(adv.user_id, { total: 0, entries: [] });
    const a = advancesMap.get(adv.user_id);
    a.total += adv.amount;
    a.entries.push({ id: adv.id, amount: adv.amount, date: adv.date, note: adv.note || '' });
  }

  const report = users.map(u => {
    const s = statsMap.get(u.id) || { total_logged: 0, present_days: 0, late_days: 0, half_day_days: 0, overtime_status_days: 0 };
    const otEntry = overtimeMap.get(u.id) || { totalMins: 0, days: 0, details: [] };
    const totalOvertimeMinutes = otEntry.totalMins;
    const overtimeHoursFormatted = totalOvertimeMinutes > 0 ? formatMins(totalOvertimeMinutes) : '-';
    const overtimeDays = otEntry.days;

    const attended = Math.min(workingDays, s.total_logged || (s.present_days || 0) + (s.late_days || 0) + (s.half_day_days || 0) + (s.overtime_status_days || 0));
    const absent = Math.max(0, workingDays - attended);
    const percentage = workingDays > 0 ? Number(((attended / workingDays) * 100).toFixed(1)) : 0;

    const lateEntry = lateMap.get(u.id) || { totalMins: 0, details: [] };
    const totalLateMinutes = lateEntry.totalMins;
    const lateHoursFormatted = totalLateMinutes > 0 ? formatMins(totalLateMinutes) : '-';

    const advEntry = advancesMap.get(u.id) || { total: 0, entries: [] };
    const locEntry = locationMap.get(u.id) || { distances: [], scans: [] };
    const effectiveArea = resolveEffectiveGeofence(u, settingsRow);
    const avgDistanceMeters = locEntry.distances.length > 0
      ? Math.round(locEntry.distances.reduce((a, b) => a + b, 0) / locEntry.distances.length)
      : null;

    return {
      id: u.id,
      employee_id: u.employee_id,
      name: u.name,
      department: u.department,
      designation: u.designation,
      total_days: workingDays,
      present_days: s.present_days || 0,
      late_days: s.late_days || 0,
      overtime_days: overtimeDays,
      total_overtime_minutes: totalOvertimeMinutes,
      overtime_hours_formatted: overtimeHoursFormatted,
      overtime_details: otEntry.details,
      half_day_days: s.half_day_days || 0,
      absent_days: absent,
      attendance_percentage: percentage,
      total_late_minutes: totalLateMinutes,
      late_hours_formatted: lateHoursFormatted,
      late_details: lateEntry.details,
      advances_total: advEntry.total,
      advances_details: advEntry.entries,
      assigned_area_name: effectiveArea?.name || null,
      assigned_latitude: effectiveArea?.latitude ?? null,
      assigned_longitude: effectiveArea?.longitude ?? null,
      assigned_area_source: effectiveArea?.source || null,
      avg_distance_meters: avgDistanceMeters,
      location_scans: locEntry.scans
    };
  });

  return { month, workingDays, report };
}

// GET /api/reports/monthly?month=YYYY-MM
router.get('/monthly', authenticateAdmin, (req, res) => {
  try {
    const month = req.query.month || getCurrentMonthString(); // e.g. '2026-10'
    const data = buildMonthlyReport(month);
    return res.json({ success: true, ...data });
  } catch (error) {
    console.error('Monthly report error:', error);
    return res.status(500).json({ success: false, message: 'Failed to generate monthly report' });
  }
});

// GET /api/reports/export - Export attendance or monthly summary as CSV
router.get('/export', (req, res) => {
  try {
    const { startDate, endDate, department, format = 'csv', type, month } = req.query;

    // Monthly aggregate CSV export (includes Advance Salary)
    if (type === 'monthly' || month) {
      const targetMonth = month || (startDate ? startDate.slice(0, 7) : getCurrentMonthString());
      const { report } = buildMonthlyReport(targetMonth);
      const filteredReport = department && department !== 'All'
        ? report.filter(r => r.department === department)
        : report;

      if (format === 'json') {
        return res.json({ success: true, month: targetMonth, count: filteredReport.length, data: filteredReport });
      }

      const headers = [
        'Employee ID',
        'Name',
        'Department',
        'Designation',
        'Month',
        'Working Days',
        'Present Days',
        'Late Days',
        'Late Hours',
        'Overtime Days',
        'Overtime Hours',
        'Overtime Details',
        'Absent Days',
        'Attendance %',
        'Advance Salary',
        'Advance Details',
        'Assigned Area',
        'Area Coordinates',
        'Avg Scan Distance (m)',
        'Scan Location Details'
      ];
      const csvRows = [headers.map(csvEscape).join(',')];

      for (const r of filteredReport) {
        const advDetails = r.advances_details && r.advances_details.length > 0
          ? r.advances_details.map(a => `${a.date}: ₹${a.amount}${a.note ? ` (${a.note})` : ''}`).join('; ')
          : '-';

        const otDetails = r.overtime_details && r.overtime_details.length > 0
          ? r.overtime_details.map(o => `${o.date}: ${o.formatted} (out: ${o.check_out})`).join('; ')
          : '-';

        const areaCoords = formatCoords(r.assigned_latitude, r.assigned_longitude);
        const scanLocDetails = r.location_scans && r.location_scans.length > 0
          ? r.location_scans.map(s => {
              const inPart = s.check_in_lat !== null
                ? `In ${formatCoords(s.check_in_lat, s.check_in_lng)}${s.check_in_distance_meters !== null ? ` (${s.check_in_distance_meters}m)` : ''}`
                : '';
              const outPart = s.check_out_lat !== null
                ? `Out ${formatCoords(s.check_out_lat, s.check_out_lng)}${s.check_out_distance_meters !== null ? ` (${s.check_out_distance_meters}m)` : ''}`
                : '';
              return `${s.date}: ${[inPart, outPart].filter(Boolean).join(' | ')}`;
            }).join('; ')
          : '-';

        const row = [
          r.employee_id || '',
          r.name || '',
          r.department || '',
          r.designation || '',
          targetMonth,
          r.total_days,
          r.present_days,
          r.late_days,
          r.late_hours_formatted || '-',
          r.overtime_days || 0,
          r.overtime_hours_formatted || '-',
          otDetails,
          r.absent_days,
          `${r.attendance_percentage}%`,
          r.advances_total ?? 0,
          advDetails,
          r.assigned_area_name || '-',
          areaCoords,
          r.avg_distance_meters !== null && r.avg_distance_meters !== undefined ? r.avg_distance_meters : '-',
          scanLocDetails
        ].map(csvEscape);
        csvRows.push(row.join(','));
      }

      const csvContent = '\uFEFF' + csvRows.join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="monthly-attendance-report-${targetMonth}.csv"`);
      return res.send(csvContent);
    }

    let query = `
      SELECT 
        u.employee_id,
        u.name,
        u.department,
        u.designation,
        u.shift_start_time,
        u.shift_end_time,
        a.date,
        a.check_in,
        a.check_out,
        a.status,
        COALESCE(a.overtime_minutes, 0) as overtime_minutes,
        a.recognition_confidence,
        a.notes,
        a.check_in_lat,
        a.check_in_lng,
        a.location_distance_meters,
        a.check_out_lat,
        a.check_out_lng,
        a.check_out_distance_meters,
        COALESCE(a.target_latitude, u.work_latitude, s.office_latitude) as target_latitude,
        COALESCE(a.target_longitude, u.work_longitude, s.office_longitude) as target_longitude,
        COALESCE(a.target_location_name, u.work_location_name, s.office_location_name) as target_location_name
      FROM attendance a
      JOIN users u ON a.user_id = u.id
      LEFT JOIN settings s ON s.id = 1
      WHERE 1=1
    `;
    const params = [];

    if (startDate) {
      query += ` AND a.date >= ?`;
      params.push(startDate);
    }
    if (endDate) {
      query += ` AND a.date <= ?`;
      params.push(endDate);
    }
    if (department && department !== 'All') {
      query += ` AND u.department = ?`;
      params.push(department);
    }

    query += ` ORDER BY a.date DESC, u.employee_id ASC`;

    const records = db.prepare(query).all(...params);

    if (format === 'json') {
      return res.json({ success: true, count: records.length, data: records });
    }

    // CSV format
    const headers = [
      'Employee ID', 'Name', 'Department', 'Designation', 'Date', 'Check In', 'Check Out', 'Overtime', 'Status', 'Confidence %',
      'Area Name', 'Area Coordinates', 'Sign-In Coordinates', 'Sign-In Distance (m)', 'Sign-Out Coordinates', 'Sign-Out Distance (m)', 'Notes'
    ];
    const csvRows = [headers.map(csvEscape).join(',')];

    for (const r of records) {
      const conf = r.recognition_confidence ? `${(r.recognition_confidence * 100).toFixed(0)}%` : '100%';
      let otMins = r.overtime_minutes || 0;
      if (r.status === 'Absent') {
        otMins = 0;
      } else if (r.check_out && r.check_out !== '-') {
        const calculated = calculateOvertimeMinutes(r.check_out, r.shift_end_time || '18:30', r.check_in, r.status);
        if (otMins <= 0 || calculated > 0) {
          otMins = calculated;
        }
      }
      const otFormatted = otMins > 0 ? formatMins(otMins) : '-';
      const displayStatus = otMins > 0 && r.status === 'Present' ? 'Overtime' : (r.status || '');

      const row = [
        r.employee_id || '',
        r.name || '',
        r.department || '',
        r.designation || '',
        r.date || '',
        r.check_in || '-',
        r.check_out || '-',
        otFormatted,
        displayStatus,
        conf,
        r.target_location_name || '-',
        formatCoords(r.target_latitude, r.target_longitude),
        formatCoords(r.check_in_lat, r.check_in_lng),
        r.location_distance_meters !== null && r.location_distance_meters !== undefined ? Math.round(r.location_distance_meters) : '-',
        formatCoords(r.check_out_lat, r.check_out_lng),
        r.check_out_distance_meters !== null && r.check_out_distance_meters !== undefined ? Math.round(r.check_out_distance_meters) : '-',
        r.notes || ''
      ].map(csvEscape);
      csvRows.push(row.join(','));
    }

    const csvContent = '\uFEFF' + csvRows.join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="attendance-report-${getTodayDateString()}.csv"`);
    return res.send(csvContent);
  } catch (error) {
    console.error('Export error:', error);
    return res.status(500).json({ success: false, message: 'Failed to export attendance records' });
  }
});

export default router;
