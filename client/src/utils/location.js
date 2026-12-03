const EARTH_RADIUS_METERS = 6371000;
export const DEFAULT_GEOFENCE_RADIUS_METERS = 1000;

/** Compute great-circle distance in meters using the Haversine formula. */
export function haversineDistanceMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

/** Format distance in meters as a readable string (e.g. "320 m" or "1.42 km"). */
export function formatDistance(meters) {
  if (meters === null || meters === undefined || !Number.isFinite(Number(meters))) return '—';
  const rounded = Math.round(Number(meters));
  if (rounded >= 1000) {
    return `${(rounded / 1000).toFixed(2)} km`;
  }
  return `${rounded} m`;
}

/** Format GPS latitude & longitude as a readable coordinate pair. */
export function formatCoords(lat, lng, digits = 5) {
  if (lat === null || lat === undefined || lng === null || lng === undefined) return '—';
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return '—';
  return `${nLat.toFixed(digits)}, ${nLng.toFixed(digits)}`;
}

/** Map GeolocationPositionError codes into user-friendly guidance. */
export function describeGeolocationError(err) {
  if (!err) return 'Unable to determine your location.';
  if (err.code === 1) return 'Location permission denied. Please allow location access in your browser.';
  if (err.code === 2) return 'Location unavailable. Please enable GPS or device location services.';
  if (err.code === 3) return 'Location request timed out. Move near a window or retry GPS.';
  return err.message || 'Unable to retrieve your current location.';
}

/** Request the browser's current GPS position; rejects with a friendly Error if unavailable. */
export function getBrowserLocation(options = {}) {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation is not supported by this browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          timestamp: position.timestamp,
        });
      },
      (err) => {
        const mapped = new Error(describeGeolocationError(err));
        mapped.code = err.code;
        reject(mapped);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 15000,
        ...options,
      }
    );
  });
}

/** Capture current location with a short timeout without throwing if declined/unavailable. */
export async function getBrowserLocationOptional(options = {}) {
  try {
    return await getBrowserLocation({ timeout: 3500, maximumAge: 30000, ...options });
  } catch {
    return null;
  }
}
