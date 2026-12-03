const EARTH_RADIUS_METERS = 6371000;
export const DEFAULT_GEOFENCE_RADIUS_METERS = 1000;

/** Parse a finite numeric coordinate/value, returning null when absent or invalid. */
export function parseFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/** Validate latitude [-90, 90] and longitude [-180, 180] from a location payload. */
export function extractCoordinates(location) {
  if (!location || typeof location !== 'object') return null;
  const latitude = parseFiniteNumber(location.latitude ?? location.lat);
  const longitude = parseFiniteNumber(location.longitude ?? location.lng ?? location.lon);
  if (latitude === null || longitude === null) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;

  const accuracy = parseFiniteNumber(location.accuracy);
  return { latitude, longitude, accuracy };
}

/** Build a clean shareable Google Maps pin URL from coordinates. */
export function buildGoogleMapsUrl(lat, lng) {
  const nLat = parseFiniteNumber(lat);
  const nLng = parseFiniteNumber(lng);
  if (nLat === null || nLng === null) return null;
  return `https://www.google.com/maps?q=${nLat.toFixed(6)},${nLng.toFixed(6)}`;
}

/** Validate optional location fields (lat/lng/name/mapUrl/radius) for user updates. */
export function parseConfiguredLocationInput(body, current = {}) {
  const { locationNameKey, latKey, lngKey, mapUrlKey, radiusKey } = {
    locationNameKey: 'work_location_name',
    latKey: 'work_latitude',
    lngKey: 'work_longitude',
    mapUrlKey: 'work_map_url',
    radiusKey: 'geofence_radius_meters',
  };

  let nextLat = current[latKey] ?? null;
  if (body[latKey] !== undefined) {
    if (body[latKey] === null || body[latKey] === '') {
      nextLat = null;
    } else {
      const parsed = parseFiniteNumber(body[latKey]);
      if (parsed === null || parsed < -90 || parsed > 90) {
        return { error: 'Latitude must be between -90 and 90.' };
      }
      nextLat = parsed;
    }
  }

  let nextLng = current[lngKey] ?? null;
  if (body[lngKey] !== undefined) {
    if (body[lngKey] === null || body[lngKey] === '') {
      nextLng = null;
    } else {
      const parsed = parseFiniteNumber(body[lngKey]);
      if (parsed === null || parsed < -180 || parsed > 180) {
        return { error: 'Longitude must be between -180 and 180.' };
      }
      nextLng = parsed;
    }
  }

  if ((nextLat === null) !== (nextLng === null)) {
    return { error: 'Both latitude and longitude must be provided together (or both cleared).' };
  }

  let nextRadius = parseFiniteNumber(current[radiusKey]) || DEFAULT_GEOFENCE_RADIUS_METERS;
  if (body[radiusKey] !== undefined && body[radiusKey] !== null && body[radiusKey] !== '') {
    const parsedRadius = Math.round(Number(body[radiusKey]));
    if (!Number.isFinite(parsedRadius) || parsedRadius < 50 || parsedRadius > 50000) {
      return { error: 'Allowed attendance radius must be between 50 m and 50,000 m.' };
    }
    nextRadius = parsedRadius;
  }

  const nextLocationName = body[locationNameKey] !== undefined
    ? (typeof body[locationNameKey] === 'string' && body[locationNameKey].trim() ? body[locationNameKey].trim() : null)
    : (current[locationNameKey] ?? null);

  let nextMapUrl = body[mapUrlKey] !== undefined
    ? (typeof body[mapUrlKey] === 'string' && body[mapUrlKey].trim() ? body[mapUrlKey].trim() : null)
    : (current[mapUrlKey] ?? null);

  if (nextLat === null && nextLng === null && body[mapUrlKey] === undefined) {
    nextMapUrl = null;
  } else if (nextLat !== null && nextLng !== null && !nextMapUrl) {
    nextMapUrl = buildGoogleMapsUrl(nextLat, nextLng);
  }

  return {
    work_location_name: nextLocationName,
    work_latitude: nextLat,
    work_longitude: nextLng,
    work_map_url: nextMapUrl,
    geofence_radius_meters: nextRadius,
  };
}

function isValidLatLngPair(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

/** Extract coordinates from a Google Maps URL, HTML snippet, or plain "lat, lng" string. */
export function extractCoordsFromText(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const text = raw.trim();

  // 1. Google Maps exact pin format (!3dLAT!4dLNG)
  const bangMatches = [...text.matchAll(/!3d(-?\d{1,3}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/g)];
  if (bangMatches.length > 0) {
    const last = bangMatches[bangMatches.length - 1];
    const lat = Number(last[1]);
    const lng = Number(last[2]);
    if (isValidLatLngPair(lat, lng)) return { latitude: lat, longitude: lng };
  }

  // 2. Query / staticmap parameter formats (?q=LAT,LNG, ll=, center=, destination=, %2C)
  const paramMatch = text.match(/(?:[?&]|staticmap\?)(?:q|ll|sll|query|destination|origin|center)=(-?\d{1,3}(?:\.\d+)?)(?:,|%2C|\+|%20|\s)+(-?\d{1,3}(?:\.\d+)?)/i);
  if (paramMatch) {
    const lat = Number(paramMatch[1]);
    const lng = Number(paramMatch[2]);
    if (isValidLatLngPair(lat, lng)) return { latitude: lat, longitude: lng };
  }

  // 3. Google Maps viewport @LAT,LNG format
  const atMatch = text.match(/@(-?\d{1,3}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (isValidLatLngPair(lat, lng)) return { latitude: lat, longitude: lng };
  }

  // 4. Plain coordinate string ("28.6139, 77.2090")
  const plainMatch = text.match(/^\s*(-?\d{1,3}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (plainMatch) {
    const lat = Number(plainMatch[1]);
    const lng = Number(plainMatch[2]);
    if (isValidLatLngPair(lat, lng)) return { latitude: lat, longitude: lng };
  }

  return null;
}

/** Extract a human-readable place name from a Google Maps URL if present. */
export function extractPlaceNameFromGoogleUrl(urlStr) {
  if (!urlStr || typeof urlStr !== 'string') return null;
  try {
    const placeMatch = urlStr.match(/\/maps\/place\/([^/@?]+)/i);
    if (placeMatch && placeMatch[1]) {
      const decoded = decodeURIComponent(placeMatch[1].replace(/\+/g, ' ')).trim();
      if (decoded && !extractCoordsFromText(decoded)) return decoded;
    }
    const url = new URL(urlStr);
    const q = url.searchParams.get('q') || url.searchParams.get('query');
    if (q) {
      const clean = q.trim();
      if (clean && !extractCoordsFromText(clean)) return clean;
    }
  } catch {
    // ignore malformed URLs
  }
  return null;
}

async function geocodePlaceQuery(query) {
  const clean = query.trim();
  if (!clean) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(clean)}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'FaceAttendanceGeofence/1.0',
      'Accept': 'application/json'
    },
    signal: AbortSignal.timeout(7000)
  });
  if (!res.ok) return [];
  const items = await res.json();
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!isValidLatLngPair(lat, lng)) return null;
      return {
        name: item.name || item.display_name?.split(',')[0]?.trim() || clean,
        displayName: item.display_name || clean,
        latitude: lat,
        longitude: lng,
        mapUrl: buildGoogleMapsUrl(lat, lng)
      };
    })
    .filter(Boolean);
}

/**
 * Resolve a Google Maps URL (full or maps.app.goo.gl short link), coordinate pair,
 * or place name/address into exact coordinates + normalized Google Maps URL.
 */
export async function resolveGoogleMapLocation(rawInput) {
  const input = typeof rawInput === 'string' ? rawInput.trim() : '';
  if (!input) {
    throw new Error('Please paste a Google Maps link or enter a place name.');
  }

  // 1. Direct coordinate or full Google Maps link with embedded coordinates
  const directCoords = extractCoordsFromText(input);
  if (directCoords) {
    const isUrl = /^https?:\/\//i.test(input);
    return {
      latitude: directCoords.latitude,
      longitude: directCoords.longitude,
      name: extractPlaceNameFromGoogleUrl(input),
      mapUrl: isUrl ? input : buildGoogleMapsUrl(directCoords.latitude, directCoords.longitude),
      source: 'direct',
      candidates: []
    };
  }

  // 2. URL (including short maps.app.goo.gl / goo.gl/maps links): follow redirects and inspect final URL + HTML
  if (/^https?:\/\//i.test(input)) {
    let finalUrl = input;
    let html = '';
    try {
      const response = await fetch(input, {
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9'
        },
        signal: AbortSignal.timeout(9000)
      });
      finalUrl = response.url || input;
      const coordsFromRedirect = extractCoordsFromText(finalUrl);
      if (coordsFromRedirect) {
        return {
          latitude: coordsFromRedirect.latitude,
          longitude: coordsFromRedirect.longitude,
          name: extractPlaceNameFromGoogleUrl(finalUrl),
          mapUrl: input,
          resolvedUrl: finalUrl,
          source: 'google_maps_redirect',
          candidates: []
        };
      }
      html = await response.text();
    } catch (err) {
      throw new Error('Could not reach that Google Maps link. Please verify the URL or open it in your browser and paste the full link.');
    }

    // Try extracting coordinates from response HTML (staticmap center, APP_INITIALIZATION_STATE, og:url)
    const coordsFromHtml = extractCoordsFromText(html);
    if (coordsFromHtml) {
      const titleMatch = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i)
        || html.match(/<title>([^<]+)<\/title>/i);
      const rawTitle = titleMatch ? titleMatch[1].replace(/\s*-\s*Google Maps.*$/i, '').trim() : null;
      return {
        latitude: coordsFromHtml.latitude,
        longitude: coordsFromHtml.longitude,
        name: extractPlaceNameFromGoogleUrl(finalUrl) || (rawTitle && rawTitle !== 'Google Maps' ? rawTitle : null),
        mapUrl: input,
        resolvedUrl: finalUrl,
        source: 'google_maps_html',
        candidates: []
      };
    }

    // Fallback: if resolved URL has a place name query, geocode it
    const fallbackPlace = extractPlaceNameFromGoogleUrl(finalUrl) || extractPlaceNameFromGoogleUrl(input);
    if (fallbackPlace) {
      const candidates = await geocodePlaceQuery(fallbackPlace);
      if (candidates.length > 0) {
        return {
          ...candidates[0],
          mapUrl: input,
          resolvedUrl: finalUrl,
          source: 'geocoded_url_query',
          candidates
        };
      }
    }

    throw new Error('Could not find pin coordinates in that Google Maps link. In Google Maps, click "Share -> Copy link" or copy the URL after the pin loads.');
  }

  // 3. Plain place / address search
  const candidates = await geocodePlaceQuery(input);
  if (candidates.length === 0) {
    throw new Error(`No map location found for "${input}". Try pasting the Google Maps link directly or a more specific address.`);
  }

  return {
    ...candidates[0],
    source: 'place_search',
    candidates
  };
}

/** Resolve the effective geofence target: employee's personal area first, otherwise global office settings. */
export function resolveEffectiveGeofence(user, settings) {
  const userLat = parseFiniteNumber(user?.work_latitude);
  const userLng = parseFiniteNumber(user?.work_longitude);
  if (userLat !== null && userLng !== null) {
    return {
      source: 'employee',
      name: user.work_location_name || `${user.name || 'Employee'}'s Area`,
      latitude: userLat,
      longitude: userLng,
      radiusMeters: parseFiniteNumber(user?.geofence_radius_meters) || DEFAULT_GEOFENCE_RADIUS_METERS,
    };
  }

  const officeLat = parseFiniteNumber(settings?.office_latitude);
  const officeLng = parseFiniteNumber(settings?.office_longitude);
  if (officeLat !== null && officeLng !== null) {
    return {
      source: 'office',
      name: settings.office_location_name || settings.company_name || 'Office Area',
      latitude: officeLat,
      longitude: officeLng,
      radiusMeters: parseFiniteNumber(settings?.geofence_radius_meters) || DEFAULT_GEOFENCE_RADIUS_METERS,
    };
  }

  return null;
}

/** Compute Haversine great-circle distance in meters between two WGS84 coordinates. */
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

/** Format meters cleanly as meters or kilometers for messages. */
export function formatDistanceLabel(meters) {
  const rounded = Math.round(meters);
  if (rounded >= 1000) {
    return `${(rounded / 1000).toFixed(2)} km (${rounded} m)`;
  }
  return `${rounded} m`;
}

/** Format coordinates cleanly as "lat, lng" or fallback. */
export function formatCoords(lat, lng, digits = 5) {
  const nLat = parseFiniteNumber(lat);
  const nLng = parseFiniteNumber(lng);
  if (nLat === null || nLng === null) return '-';
  return `${nLat.toFixed(digits)}, ${nLng.toFixed(digits)}`;
}

/**
 * Evaluate a submitted GPS location against the employee's assigned area (priority)
 * or global office geofence. Enforces proximity strictly whenever either is configured.
 */
export function evaluateGeofenceLocation(location, settings, user = null) {
  const target = resolveEffectiveGeofence(user, settings);
  const coords = extractCoordinates(location);

  if (!target) {
    return {
      configured: false,
      valid: true,
      outOfRange: false,
      latitude: coords?.latitude ?? null,
      longitude: coords?.longitude ?? null,
      accuracy: coords?.accuracy ?? null,
      distanceMeters: null,
      radiusMeters: parseFiniteNumber(settings?.geofence_radius_meters) || DEFAULT_GEOFENCE_RADIUS_METERS,
      withinGeofence: null,
      targetLatitude: null,
      targetLongitude: null,
      targetLocationName: null,
      targetSource: null,
    };
  }

  if (!coords) {
    return {
      configured: true,
      valid: false,
      outOfRange: false,
      status: 400,
      latitude: null,
      longitude: null,
      accuracy: null,
      distanceMeters: null,
      radiusMeters: target.radiusMeters,
      withinGeofence: false,
      targetLatitude: target.latitude,
      targetLongitude: target.longitude,
      targetLocationName: target.name,
      targetSource: target.source,
      message: 'Your live GPS location is required to mark attendance. Please allow location permissions and try again.',
    };
  }

  const distanceMeters = Math.round(
    haversineDistanceMeters(coords.latitude, coords.longitude, target.latitude, target.longitude)
  );
  const withinGeofence = distanceMeters <= target.radiusMeters;

  if (!withinGeofence) {
    const coordStr = formatCoords(target.latitude, target.longitude);
    return {
      configured: true,
      valid: false,
      outOfRange: true,
      status: 403,
      latitude: coords.latitude,
      longitude: coords.longitude,
      accuracy: coords.accuracy,
      distanceMeters,
      radiusMeters: target.radiusMeters,
      withinGeofence: false,
      targetLatitude: target.latitude,
      targetLongitude: target.longitude,
      targetLocationName: target.name,
      targetSource: target.source,
      message: `Scan blocked: You are ${formatDistanceLabel(distanceMeters)} away from ${target.name} (${coordStr}), which is outside the allowed ${formatDistanceLabel(target.radiusMeters)} area.`,
    };
  }

  return {
    configured: true,
    valid: true,
    outOfRange: false,
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy: coords.accuracy,
    distanceMeters,
    radiusMeters: target.radiusMeters,
    withinGeofence: true,
    targetLatitude: target.latitude,
    targetLongitude: target.longitude,
    targetLocationName: target.name,
    targetSource: target.source,
  };
}
