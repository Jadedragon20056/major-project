import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { getBrowserLocation, formatCoords, DEFAULT_GEOFENCE_RADIUS_METERS } from '../utils/location';
import { sounds } from '../services/soundEffects';
import {
  MapPin,
  Search,
  LocateFixed,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X
} from 'lucide-react';

/**
 * Reusable Google Maps location picker supporting:
 * - Pasting full or short (maps.app.goo.gl) Google Maps share links
 * - Searching a place name or address
 * - Detecting current GPS position
 * - Live Google Maps embedded pin preview without manual lat/lng typing
 */
export default function GoogleMapLocationPicker({
  value,
  onChange,
  onClear,
  clearLabel = 'Clear Location',
  showClear = false
}) {
  const [queryInput, setQueryInput] = useState(value?.mapUrl || '');
  const [resolving, setResolving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState(null);
  const [candidates, setCandidates] = useState([]);

  useEffect(() => {
    setQueryInput(value?.mapUrl || '');
    setError(null);
    setCandidates([]);
  }, [value?.mapUrl]);

  const lat = value?.latitude !== '' && value?.latitude !== null && value?.latitude !== undefined
    ? Number(value.latitude)
    : null;
  const lng = value?.longitude !== '' && value?.longitude !== null && value?.longitude !== undefined
    ? Number(value.longitude)
    : null;
  const hasPinnedCoords = Number.isFinite(lat) && Number.isFinite(lng);

  const applyResolved = (resolved) => {
    const nextUrl = resolved.mapUrl || `https://www.google.com/maps?q=${resolved.latitude.toFixed(6)},${resolved.longitude.toFixed(6)}`;
    onChange({
      ...value,
      latitude: resolved.latitude,
      longitude: resolved.longitude,
      mapUrl: nextUrl,
      locationName: resolved.name || value?.locationName || ''
    });
    setQueryInput(nextUrl);
  };

  const resolveInput = async (rawText) => {
    const text = (rawText ?? queryInput).trim();
    if (!text) {
      setError('Paste a Google Maps link or enter an address/place name.');
      return;
    }

    try {
      setResolving(true);
      setError(null);
      setCandidates([]);
      const res = await api.resolveMapLocation(text);
      if (res.success && res.location) {
        applyResolved(res.location);
        if (Array.isArray(res.location.candidates) && res.location.candidates.length > 1) {
          setCandidates(res.location.candidates);
        }
        sounds.playSuccess();
      }
    } catch (err) {
      setError(err.message || 'Could not resolve that Google Maps location.');
      sounds.playError();
    } finally {
      setResolving(false);
    }
  };

  const handleUseCurrentGPS = async () => {
    try {
      setLocating(true);
      setError(null);
      setCandidates([]);
      const pos = await getBrowserLocation();
      const mapUrl = `https://www.google.com/maps?q=${pos.latitude.toFixed(6)},${pos.longitude.toFixed(6)}`;
      onChange({
        ...value,
        latitude: Number(pos.latitude.toFixed(6)),
        longitude: Number(pos.longitude.toFixed(6)),
        mapUrl
      });
      setQueryInput(mapUrl);
      sounds.playSuccess();
    } catch (err) {
      setError(err.message || 'Unable to read GPS coordinates.');
      sounds.playError();
    } finally {
      setLocating(false);
    }
  };

  const openMapsUrl = hasPinnedCoords
    ? (value?.mapUrl && /^https?:\/\//i.test(value.mapUrl)
        ? value.mapUrl
        : `https://www.google.com/maps?q=${lat},${lng}`)
    : 'https://www.google.com/maps';

  const embedSrc = hasPinnedCoords
    ? `https://maps.google.com/maps?q=${lat},${lng}&z=16&output=embed`
    : null;

  return (
    <div className="space-y-3 text-xs">
      {/* Google Maps Link / Search Bar */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="font-semibold text-slate-700">
            Google Maps Link or Place Search
          </label>
          <a
            href={openMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-semibold text-teal-600 hover:underline inline-flex items-center gap-1"
          >
            <span>Open Google Maps</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text');
                if (pasted && /^https?:\/\//i.test(pasted.trim())) {
                  setTimeout(() => resolveInput(pasted), 50);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  resolveInput();
                }
              }}
              placeholder="Paste Google Maps URL (maps.app.goo.gl / google.com/maps) or search place..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-teal-500"
            />
          </div>

          <button
            type="button"
            onClick={() => resolveInput()}
            disabled={resolving}
            className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition"
          >
            {resolving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>{resolving ? 'Locating...' : 'Pin Location'}</span>
          </button>

          <button
            type="button"
            onClick={handleUseCurrentGPS}
            disabled={locating}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition"
            title="Capture your device's current GPS position"
          >
            {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LocateFixed className="w-3.5 h-3.5 text-teal-400" />}
            <span>{locating ? 'GPS...' : 'Current GPS'}</span>
          </button>
        </div>
        <p className="text-[11px] text-slate-400 mt-1">
          In Google Maps, pick a spot and click <strong>Share → Copy link</strong> (or copy the browser URL) and paste it above.
        </p>
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Search Suggestions when place query returns multiple matches */}
      {candidates.length > 1 && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
            Select Exact Match
          </span>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {candidates.map((c, idx) => {
              const selected = hasPinnedCoords && Math.abs(c.latitude - lat) < 1e-5 && Math.abs(c.longitude - lng) < 1e-5;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => applyResolved(c)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] transition flex items-center justify-between gap-2 ${
                    selected
                      ? 'bg-teal-50 border-teal-300 text-teal-900 font-semibold'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="truncate">{c.displayName}</span>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">
                    {formatCoords(c.latitude, c.longitude, 4)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Area Label & Allowed Radius */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Area / Site Label (Optional)
          </label>
          <input
            type="text"
            value={value?.locationName || ''}
            onChange={(e) => onChange({ ...value, locationName: e.target.value })}
            placeholder="e.g., Head Office / Client Site A"
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900"
          />
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">
            Allowed Attendance Radius (meters)
          </label>
          <input
            type="number"
            min="50"
            max="50000"
            step="50"
            value={value?.radiusMeters ?? DEFAULT_GEOFENCE_RADIUS_METERS}
            onChange={(e) => onChange({ ...value, radiusMeters: e.target.value })}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-xs text-slate-900"
          />
          <span className="text-[10px] text-slate-400 mt-0.5 block">1000 m = 1 km geofence radius</span>
        </div>
      </div>

      {/* Live Embedded Google Maps Preview */}
      {hasPinnedCoords && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 overflow-hidden">
          <div className="px-3 py-2 bg-emerald-50 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-emerald-800 font-semibold text-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                Google Maps Location Locked{value?.locationName ? `: ${value.locationName}` : ''} ({formatCoords(lat, lng)})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={openMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-teal-700 hover:underline inline-flex items-center gap-1"
              >
                <span>View Pin</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              {showClear && onClear && (
                <button
                  type="button"
                  onClick={onClear}
                  className="text-[11px] font-semibold text-rose-600 hover:underline inline-flex items-center gap-0.5"
                >
                  <X className="w-3 h-3" />
                  <span>{clearLabel}</span>
                </button>
              )}
            </div>
          </div>

          <iframe
            title="Pinned Google Maps Preview"
            src={embedSrc}
            className="w-full h-44 border-0 bg-slate-100"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      )}
    </div>
  );
}
