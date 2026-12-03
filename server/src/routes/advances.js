import express from 'express';
import db from '../db.js';
import { authenticateAdmin } from '../middleware/auth.js';

const router = express.Router();

// GET /api/advances?user_id=&month=YYYY-MM
router.get('/', authenticateAdmin, (req, res) => {
  try {
    const { user_id, month } = req.query;
    let query = `
      SELECT a.*, u.name, u.employee_id
      FROM advances a
      JOIN users u ON a.user_id = u.id
      WHERE 1=1
    `;
    const params = [];
    if (user_id) { query += ` AND a.user_id = ?`; params.push(user_id); }
    if (month)   { query += ` AND a.date LIKE ?`; params.push(`${month}%`); }
    query += ` ORDER BY a.date DESC`;
    const rows = db.prepare(query).all(...params);
    return res.json({ success: true, advances: rows });
  } catch (err) {
    console.error('Get advances error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch advances' });
  }
});

// POST /api/advances  – add a new advance entry
router.post('/', authenticateAdmin, (req, res) => {
  try {
    const { user_id, amount, date, note } = req.body;
    if (!user_id || !amount || !date) {
      return res.status(400).json({ success: false, message: 'user_id, amount, and date are required' });
    }
    if (isNaN(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'amount must be a positive number' });
    }
    const result = db.prepare(`
      INSERT INTO advances (user_id, amount, date, note)
      VALUES (?, ?, ?, ?)
    `).run(Number(user_id), Number(amount), date, note || null);

    const inserted = db.prepare(`SELECT * FROM advances WHERE id = ?`).get(result.lastInsertRowid);
    return res.status(201).json({ success: true, advance: inserted });
  } catch (err) {
    console.error('Add advance error:', err);
    return res.status(500).json({ success: false, message: 'Failed to add advance' });
  }
});

// DELETE /api/advances/:id
router.delete('/:id', authenticateAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const row = db.prepare(`SELECT id FROM advances WHERE id = ?`).get(id);
    if (!row) return res.status(404).json({ success: false, message: 'Advance record not found' });
    db.prepare(`DELETE FROM advances WHERE id = ?`).run(id);
    return res.json({ success: true, message: 'Advance deleted' });
  } catch (err) {
    console.error('Delete advance error:', err);
    return res.status(500).json({ success: false, message: 'Failed to delete advance' });
  }
});

export default router;
