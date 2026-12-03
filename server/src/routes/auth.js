import express from 'express';
import bcrypt from 'bcryptjs';
import db from '../db.js';
import { generateToken, authenticateAdmin } from '../middleware/auth.js';
import { evaluateGeofenceLocation } from '../utils/location.js';

const router = express.Router();

// POST /api/auth/login
router.post('/login', (req, res) => {
  try {
    const { email, password, location } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const admin = db.prepare('SELECT * FROM admins WHERE email = ?').get(email.trim().toLowerCase());
    const isMatch = admin && bcrypt.compareSync(password, admin.password_hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    // Track login location when provided by the client
    let trackedLocation = null;
    if (location) {
      const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get();
      const geo = evaluateGeofenceLocation(location, settings);
      if (geo.latitude !== null && geo.longitude !== null) {
        db.prepare(`
          INSERT INTO login_locations (account_id, email, role, latitude, longitude, accuracy, distance_meters, within_geofence)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          admin.id,
          admin.email,
          admin.role,
          geo.latitude,
          geo.longitude,
          geo.accuracy,
          geo.distanceMeters,
          geo.withinGeofence === null ? null : (geo.withinGeofence ? 1 : 0)
        );
        trackedLocation = {
          latitude: geo.latitude,
          longitude: geo.longitude,
          distanceMeters: geo.distanceMeters,
          withinGeofence: geo.withinGeofence
        };
      }
    }

    const token = generateToken(admin);
    return res.json({
      success: true,
      message: 'Login successful',
      token,
      trackedLocation,
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ success: false, message: 'Server error during authentication' });
  }
});

// GET /api/auth/me
router.get('/me', authenticateAdmin, (req, res) => {
  try {
    const admin = db.prepare('SELECT id, name, email, role, created_at FROM admins WHERE id = ?').get(req.admin.id);
    if (!admin) {
      return res.status(404).json({ success: false, message: 'Admin account not found' });
    }
    return res.json({ success: true, admin });
  } catch (error) {
    console.error('Auth verification error:', error);
    return res.status(500).json({ success: false, message: 'Failed to verify session' });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  return res.json({ success: true, message: 'Logged out successfully' });
});

// POST /api/auth/forgot-password
router.post('/forgot-password', (_req, res) => {
  return res.status(501).json({
    success: false,
    message: 'Password reset is not configured. Contact your system administrator.'
  });
});

// Middleware: ensure authenticated account has admin role
function requireAdminRole(req, res, next) {
  if (!req.admin || req.admin.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Administrator privileges required.' });
  }
  next();
}

// GET /api/auth/employee-logins - List all employee login accounts
router.get('/employee-logins', authenticateAdmin, requireAdminRole, (req, res) => {
  try {
    const logins = db.prepare(`
      SELECT id, name, email, role, created_at
      FROM admins
      WHERE role = 'employee'
      ORDER BY id DESC
    `).all();
    return res.json({ success: true, logins });
  } catch (error) {
    console.error('List employee logins error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch employee logins' });
  }
});

// POST /api/auth/employee-logins - Create a new employee login account
router.post('/employee-logins', authenticateAdmin, requireAdminRole, (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !name.trim() || !email || !email.trim() || !password) {
      return res.status(400).json({ success: false, message: 'Name, login email/username, and password are required.' });
    }
    if (String(password).length < 4) {
      return res.status(400).json({ success: false, message: 'Password must be at least 4 characters.' });
    }

    const normalizedLogin = email.trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM admins WHERE email = ?').get(normalizedLogin);
    if (existing) {
      return res.status(409).json({ success: false, message: `Login "${normalizedLogin}" already exists.` });
    }

    const hash = bcrypt.hashSync(String(password), bcrypt.genSaltSync(10));
    const result = db.prepare(`
      INSERT INTO admins (name, email, password_hash, role)
      VALUES (?, ?, ?, 'employee')
    `).run(name.trim(), normalizedLogin, hash);

    const created = db.prepare('SELECT id, name, email, role, created_at FROM admins WHERE id = ?').get(result.lastInsertRowid);
    return res.status(201).json({ success: true, message: 'Employee login created successfully.', login: created });
  } catch (error) {
    console.error('Create employee login error:', error);
    return res.status(500).json({ success: false, message: 'Failed to create employee login' });
  }
});

// PUT /api/auth/employee-logins/:id - Update an employee login (name, login, or password)
router.put('/employee-logins/:id', authenticateAdmin, requireAdminRole, (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, password } = req.body;

    const existing = db.prepare("SELECT * FROM admins WHERE id = ? AND role = 'employee'").get(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Employee login not found.' });
    }

    const nextLogin = email && email.trim() ? email.trim().toLowerCase() : existing.email;
    if (nextLogin !== existing.email) {
      const collision = db.prepare('SELECT id FROM admins WHERE email = ? AND id != ?').get(nextLogin, id);
      if (collision) {
        return res.status(409).json({ success: false, message: `Login "${nextLogin}" is already in use.` });
      }
    }

    let nextHash = existing.password_hash;
    if (password && String(password).length > 0) {
      if (String(password).length < 4) {
        return res.status(400).json({ success: false, message: 'Password must be at least 4 characters.' });
      }
      nextHash = bcrypt.hashSync(String(password), bcrypt.genSaltSync(10));
    }

    db.prepare(`
      UPDATE admins SET
        name = ?,
        email = ?,
        password_hash = ?
      WHERE id = ? AND role = 'employee'
    `).run(name && name.trim() ? name.trim() : existing.name, nextLogin, nextHash, id);

    const updated = db.prepare('SELECT id, name, email, role, created_at FROM admins WHERE id = ?').get(id);
    return res.json({ success: true, message: 'Employee login updated successfully.', login: updated });
  } catch (error) {
    console.error('Update employee login error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update employee login' });
  }
});

// DELETE /api/auth/employee-logins/:id - Delete an employee login
router.delete('/employee-logins/:id', authenticateAdmin, requireAdminRole, (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare("SELECT id, email FROM admins WHERE id = ? AND role = 'employee'").get(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Employee login not found.' });
    }
    db.prepare("DELETE FROM admins WHERE id = ? AND role = 'employee'").run(id);
    return res.json({ success: true, message: `Employee login "${existing.email}" removed.` });
  } catch (error) {
    console.error('Delete employee login error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete employee login' });
  }
});

export default router;
