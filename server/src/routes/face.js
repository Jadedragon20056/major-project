import express from 'express';
import db from '../db.js';
import { authenticateAdmin } from '../middleware/auth.js';

const router = express.Router();

function euclideanDistance(d1, d2) {
  if (!d1 || !d2 || d1.length !== d2.length) return Infinity;
  let sum = 0;
  for (let i = 0; i < d1.length; i++) {
    const diff = d1[i] - d2[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

// GET /api/face/descriptors - Get all registered face embeddings
router.get('/descriptors', (req, res) => {
  try {
    const users = db.prepare(`
      SELECT id, employee_id, name, department, designation, profile_image, status, face_embedding,
             work_location_name, work_latitude, work_longitude, geofence_radius_meters
      FROM users
      WHERE status = 'active' AND face_embedding IS NOT NULL
    `).all();

    const formatted = users.map(u => ({
      id: u.id,
      employee_id: u.employee_id,
      name: u.name,
      department: u.department,
      designation: u.designation,
      profile_image: u.profile_image,
      work_location_name: u.work_location_name,
      work_latitude: u.work_latitude,
      work_longitude: u.work_longitude,
      geofence_radius_meters: u.geofence_radius_meters,
      descriptor: JSON.parse(u.face_embedding)
    }));

    return res.json({ success: true, count: formatted.length, users: formatted });
  } catch (error) {
    console.error('Error fetching face descriptors:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch face descriptors' });
  }
});

// POST /api/face/register - Register face embedding for an employee
router.post('/register', authenticateAdmin, (req, res) => {
  try {
    const { userId, faceEmbedding, profileImage } = req.body;

    if (!userId) {
      return res.status(400).json({ success: false, message: 'User ID is required' });
    }

    if (!faceEmbedding || !Array.isArray(faceEmbedding) || faceEmbedding.length === 0) {
      return res.status(400).json({ success: false, message: 'Valid face embedding vector is required' });
    }

    const user = db.prepare('SELECT id, name, employee_id, face_embedding FROM users WHERE id = ?').get(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    // Check duplicate face check across other registered employees
    const registeredUsers = db.prepare(`
      SELECT id, name, employee_id, face_embedding 
      FROM users 
      WHERE id != ? AND face_embedding IS NOT NULL
    `).all(userId);

    for (const other of registeredUsers) {
      try {
        const otherDescriptor = JSON.parse(other.face_embedding);
        const distance = euclideanDistance(faceEmbedding, otherDescriptor);
        if (distance < 0.38) {
          return res.status(409).json({
            success: false,
            message: `This face strongly matches already registered employee "${other.name}" (${other.employee_id}). Duplicate face registration is prevented.`
          });
        }
      } catch (err) {
        // ignore parse errors
      }
    }

    const embeddingString = JSON.stringify(faceEmbedding);

    db.prepare(`
      UPDATE users SET 
        face_embedding = ?,
        profile_image = COALESCE(?, profile_image),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(embeddingString, profileImage || null, userId);

    return res.json({
      success: true,
      message: `Face biometric data successfully registered for ${user.name} (${user.employee_id}).`
    });
  } catch (error) {
    console.error('Error saving face embedding:', error);
    return res.status(500).json({ success: false, message: 'Failed to store face recognition data' });
  }
});

// PUT /api/face/:userId - Re-register or update face embedding
router.put('/:userId', authenticateAdmin, (req, res) => {
  try {
    const { userId } = req.params;
    const { faceEmbedding, profileImage } = req.body;

    if (!faceEmbedding || !Array.isArray(faceEmbedding) || faceEmbedding.length === 0) {
      return res.status(400).json({ success: false, message: 'Valid face embedding vector is required' });
    }

    const user = db.prepare('SELECT id, name, employee_id FROM users WHERE id = ?').get(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    const embeddingString = JSON.stringify(faceEmbedding);

    db.prepare(`
      UPDATE users SET 
        face_embedding = ?,
        profile_image = COALESCE(?, profile_image),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(embeddingString, profileImage || null, userId);

    return res.json({
      success: true,
      message: `Face biometric data updated successfully for ${user.name}.`
    });
  } catch (error) {
    console.error('Error updating face embedding:', error);
    return res.status(500).json({ success: false, message: 'Failed to update face data' });
  }
});

// DELETE /api/face/:userId - Reset / clear face embedding
router.delete('/:userId', authenticateAdmin, (req, res) => {
  try {
    const { userId } = req.params;
    const user = db.prepare('SELECT id, name FROM users WHERE id = ?').get(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    db.prepare(`
      UPDATE users SET 
        face_embedding = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(userId);

    return res.json({
      success: true,
      message: `Face biometric data cleared for ${user.name}. You may register a new face.`
    });
  } catch (error) {
    console.error('Error resetting face data:', error);
    return res.status(500).json({ success: false, message: 'Failed to reset face data' });
  }
});

// POST /api/face/match - Server-side face matching verification
router.post('/match', (req, res) => {
  try {
    const { descriptor, threshold: customThreshold } = req.body;

    if (!descriptor || !Array.isArray(descriptor)) {
      return res.status(400).json({ success: false, message: 'Face descriptor array is required' });
    }

    // Get configured threshold
    const settings = db.prepare('SELECT face_match_threshold FROM settings WHERE id = 1').get();
    const matchThreshold = customThreshold || (settings ? settings.face_match_threshold : 0.50);

    const users = db.prepare(`
      SELECT id, employee_id, name, department, designation, profile_image, status, face_embedding
      FROM users
      WHERE status = 'active' AND face_embedding IS NOT NULL
    `).all();

    let bestMatch = null;
    let minDistance = Infinity;

    for (const u of users) {
      try {
        const storedDescriptor = JSON.parse(u.face_embedding);
        const distance = euclideanDistance(descriptor, storedDescriptor);
        if (distance < minDistance) {
          minDistance = distance;
          bestMatch = u;
        }
      } catch (err) {
        // ignore JSON errors
      }
    }

    if (bestMatch && minDistance <= matchThreshold) {
      // Calculate confidence % (0 distance = 100%, matchThreshold = 70%)
      const confidence = Math.max(0.60, 1 - (minDistance * 0.7));
      return res.json({
        success: true,
        matched: true,
        user: {
          id: bestMatch.id,
          employee_id: bestMatch.employee_id,
          name: bestMatch.name,
          department: bestMatch.department,
          designation: bestMatch.designation,
          profile_image: bestMatch.profile_image
        },
        distance: Number(minDistance.toFixed(4)),
        confidence: Number((confidence * 100).toFixed(1))
      });
    }

    return res.json({
      success: true,
      matched: false,
      message: 'Face not recognized. No registered employee matches this facial signature.',
      distance: Number(minDistance.toFixed(4))
    });
  } catch (error) {
    console.error('Error during face matching:', error);
    return res.status(500).json({ success: false, message: 'Face matching error' });
  }
});

export default router;
