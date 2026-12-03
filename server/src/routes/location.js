import express from 'express';
import { authenticateAdmin } from '../middleware/auth.js';
import { resolveGoogleMapLocation } from '../utils/location.js';

const router = express.Router();

// POST /api/location/resolve - Resolve Google Maps link, coordinates, or place name
router.post('/resolve', authenticateAdmin, async (req, res) => {
  try {
    const { query, url } = req.body;
    const input = query || url;
    const result = await resolveGoogleMapLocation(input);
    return res.json({
      success: true,
      location: result
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message || 'Unable to resolve map location.'
    });
  }
});

export default router;
