import express from 'express';
import db from '../db.js';
import { getTodayDateString, getDaysAgoDateString } from '../utils/time.js';

const router = express.Router();

// GET /api/dashboard/stats
router.get('/stats', (req, res) => {
  try {
    const today = getTodayDateString();

    // Total active employees
    const empCount = db.prepare(`SELECT COUNT(*) as count FROM users WHERE status = 'active'`).get();
    const totalEmployees = empCount ? empCount.count : 0;

    // Today's attendance counts
    const todayStats = db.prepare(`
      SELECT 
        COUNT(*) as total_marked,
        SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) as present_today,
        SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) as late_today,
        SUM(CASE WHEN status = 'Half-Day' THEN 1 ELSE 0 END) as half_day_today,
        SUM(CASE WHEN status = 'Overtime' OR (overtime_minutes > 0) THEN 1 ELSE 0 END) as overtime_today
      FROM attendance
      WHERE date = ?
    `).get(today);

    const presentToday = todayStats ? (todayStats.present_today || 0) : 0;
    const lateToday = todayStats ? (todayStats.late_today || 0) : 0;
    const halfDayToday = todayStats ? (todayStats.half_day_today || 0) : 0;
    const overtimeToday = todayStats ? (todayStats.overtime_today || 0) : 0;
    const totalPresentOrLate = Math.min(totalEmployees, (todayStats?.total_marked || 0));
    const absentToday = Math.max(0, totalEmployees - totalPresentOrLate);

    const attendanceRate = totalEmployees > 0 
      ? Number(((totalPresentOrLate / totalEmployees) * 100).toFixed(1)) 
      : 0;

    // Department breakdown
    const deptStats = db.prepare(`
      SELECT 
        u.department,
        COUNT(DISTINCT u.id) as total_employees,
        COUNT(DISTINCT a.id) as present_count
      FROM users u
      LEFT JOIN attendance a ON u.id = a.user_id AND a.date = ?
      WHERE u.status = 'active'
      GROUP BY u.department
      ORDER BY total_employees DESC
    `).all(today);

    // Past 7 days attendance trend in IST
    const sevenDaysAgo = getDaysAgoDateString(6);
    const trend = db.prepare(`
      SELECT 
        date,
        SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) as present,
        SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) as late,
        COUNT(*) as total
      FROM attendance
      WHERE date >= ?
      GROUP BY date
      ORDER BY date ASC
    `).all(sevenDaysAgo);

    return res.json({
      success: true,
      stats: {
        totalEmployees,
        presentToday,
        absentToday,
        lateToday,
        halfDayToday,
        overtimeToday,
        attendancePercentage: attendanceRate,
        todayDate: today
      },
      departmentBreakdown: deptStats,
      trend
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    return res.status(500).json({ success: false, message: 'Failed to compute dashboard stats' });
  }
});

// GET /api/dashboard/recent-attendance
router.get('/recent-attendance', (req, res) => {
  try {
    const today = getTodayDateString();
    const recent = db.prepare(`
      SELECT 
        a.id, 
        a.date, 
        a.check_in, 
        a.check_out, 
        a.status, 
        a.recognition_confidence, 
        a.created_at,
        u.id as user_id, 
        u.employee_id, 
        u.name, 
        u.department, 
        u.profile_image
      FROM attendance a
      JOIN users u ON a.user_id = u.id
      ORDER BY a.created_at DESC
      LIMIT 10
    `).all();

    return res.json({ success: true, recent });
  } catch (error) {
    console.error('Recent attendance error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch recent attendance' });
  }
});

export default router;
