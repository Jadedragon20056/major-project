import express from 'express';
import db from '../db.js';
import { authenticateAdmin } from '../middleware/auth.js';
import { DEFAULT_GEOFENCE_RADIUS_METERS, parseConfiguredLocationInput } from '../utils/location.js';

const router = express.Router();

function formatSettings(row) {
  return {
    ...row,
    geofence_radius_meters: row.geofence_radius_meters || DEFAULT_GEOFENCE_RADIUS_METERS,
    departments: row.departments ? row.departments.split(',').map(d => d.trim()) : [],
    working_days: row.working_days ? row.working_days.split(',').map(d => d.trim()) : []
  };
}

// GET /api/settings
router.get('/', (req, res) => {
  try {
    let settings = db.prepare('SELECT * FROM settings WHERE id = 1').get();
    if (!settings) {
      db.prepare(`
        INSERT INTO settings (id, company_name, office_start_time, late_threshold_time, office_end_time, working_days, face_match_threshold, departments, geofence_radius_meters)
        VALUES (1, 'VisionCorp Technologies', '09:30', '09:45', '18:30', 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday', 0.50, 'Engineering,Marketing,Sales,Human Resources,Finance,Operations,Design', ?)
      `).run(DEFAULT_GEOFENCE_RADIUS_METERS);
      settings = db.prepare('SELECT * FROM settings WHERE id = 1').get();
    }

    return res.json({
      success: true,
      settings: formatSettings(settings)
    });
  } catch (error) {
    console.error('Settings fetch error:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve settings' });
  }
});

// PUT /api/settings - Update settings (Admin only)
router.put('/', authenticateAdmin, (req, res) => {
  try {
    const {
      company_name,
      office_start_time,
      late_threshold_time,
      office_end_time,
      working_days,
      face_match_threshold,
      departments,
      office_latitude,
      office_longitude,
      office_location_name,
      office_map_url,
      geofence_radius_meters,
    } = req.body;

    const current = db.prepare('SELECT * FROM settings WHERE id = 1').get() || {};
    const deptStr = Array.isArray(departments) ? departments.join(',') : departments;
    const daysStr = Array.isArray(working_days) ? working_days.join(',') : working_days;

    const loc = parseConfiguredLocationInput(
      {
        work_location_name: office_location_name,
        work_latitude: office_latitude,
        work_longitude: office_longitude,
        work_map_url: office_map_url,
        geofence_radius_meters,
      },
      {
        work_location_name: current.office_location_name,
        work_latitude: current.office_latitude,
        work_longitude: current.office_longitude,
        work_map_url: current.office_map_url,
        geofence_radius_meters: current.geofence_radius_meters,
      }
    );
    if (loc.error) {
      return res.status(400).json({ success: false, message: loc.error });
    }

    db.prepare(`
      UPDATE settings SET
        company_name = COALESCE(?, company_name),
        office_start_time = COALESCE(?, office_start_time),
        late_threshold_time = COALESCE(?, late_threshold_time),
        office_end_time = COALESCE(?, office_end_time),
        working_days = COALESCE(?, working_days),
        face_match_threshold = COALESCE(?, face_match_threshold),
        departments = COALESCE(?, departments),
        office_latitude = ?,
        office_longitude = ?,
        office_location_name = ?,
        office_map_url = ?,
        geofence_radius_meters = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = 1
    `).run(
      company_name || null,
      office_start_time || null,
      late_threshold_time || null,
      office_end_time || null,
      daysStr || null,
      face_match_threshold !== undefined ? Number(face_match_threshold) : null,
      deptStr || null,
      loc.work_latitude,
      loc.work_longitude,
      loc.work_location_name,
      loc.work_map_url,
      loc.geofence_radius_meters
    );

    const updated = db.prepare('SELECT * FROM settings WHERE id = 1').get();
    return res.json({
      success: true,
      message: 'Settings updated successfully',
      settings: formatSettings(updated)
    });
  } catch (error) {
    console.error('Settings update error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update settings' });
  }
});

export default router;
