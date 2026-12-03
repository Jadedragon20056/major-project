import React, { useState, useEffect, useRef, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../services/api';
import { matchDescriptor } from '../services/faceRecognition';
import { sounds } from '../services/soundEffects';
import {
  getBrowserLocation,
  haversineDistanceMeters,
  formatDistance,
  formatCoords,
  describeGeolocationError,
  DEFAULT_GEOFENCE_RADIUS_METERS
} from '../utils/location';
import FaceCamera from '../components/FaceCamera';
import Modal from '../components/Modal';
import { 
  ScanFace, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  UserCheck, 
  LogIn, 
  LogOut, 
  Volume2, 
  VolumeX, 
  Sparkles,
  RefreshCw,
  ShieldCheck,
  ChevronRight,
  LocateFixed,
  Play
} from 'lucide-react';

export default function MarkAttendance({ kiosk = false }) {
  const [registeredEmployees, setRegisteredEmployees] = useState([]);
  const [loadingEmployees, setLoadingEmployees] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summary, setSummary] = useState(null);
  const [autoDismissCountdown, setAutoDismissCountdown] = useState(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [recentResult, setRecentResult] = useState(null); // { type: 'success' | 'duplicate' | 'not_found' | 'error', user, time, date, status, message }
  const [cooldown, setCooldown] = useState(false);

  // Location & Geofence tracking state
  const [siteSettings, setSiteSettings] = useState(null);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [locationError, setLocationError] = useState(null);
  const [locationLoading, setLocationLoading] = useState(true);
  const [blockedDialog, setBlockedDialog] = useState(null);

  const cooldownTimerRef = useRef(null);
  const recentUserRef = useRef({ id: null, at: 0 });
  const lastLocationAlertRef = useRef(0);
  const isProcessingRef = useRef(false);

  // Fetch all registered face descriptors and geofence settings from backend
  const loadDescriptorsAndSettings = async () => {
    try {
      setLoadingEmployees(true);
      const [descRes, settingsRes] = await Promise.all([
        api.getFaceDescriptors(),
        api.getSettings().catch(() => null)
      ]);
      if (descRes.success) {
        setRegisteredEmployees(descRes.users || []);
      }
      if (settingsRes?.success && settingsRes.settings) {
        setSiteSettings(settingsRes.settings);
      }
    } catch (err) {
      console.error('Failed to load registered face templates:', err);
    } finally {
      setLoadingEmployees(false);
    }
  };

  const refreshLocation = useCallback(async () => {
    try {
      setLocationLoading(true);
      setLocationError(null);
      const pos = await getBrowserLocation();
      setCurrentLocation(pos);
      return pos;
    } catch (err) {
      setLocationError(err.message);
      return null;
    } finally {
      setLocationLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDescriptorsAndSettings();
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Geolocation is not supported by this browser.');
      setLocationLoading(false);
      return undefined;
    }

    setLocationLoading(true);
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setCurrentLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          timestamp: position.timestamp
        });
        setLocationError(null);
        setLocationLoading(false);
      },
      (err) => {
        setLocationError(describeGeolocationError(err));
        setLocationLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  const hasGeofenceTarget =
    siteSettings?.office_latitude !== null &&
    siteSettings?.office_latitude !== undefined &&
    siteSettings?.office_longitude !== null &&
    siteSettings?.office_longitude !== undefined;

  const allowedRadiusMeters = Number(siteSettings?.geofence_radius_meters) || DEFAULT_GEOFENCE_RADIUS_METERS;

  const distanceMeters =
    hasGeofenceTarget && currentLocation
      ? Math.round(
          haversineDistanceMeters(
            currentLocation.latitude,
            currentLocation.longitude,
            Number(siteSettings.office_latitude),
            Number(siteSettings.office_longitude)
          )
        )
      : null;

  const isOutsideGeofence =
    hasGeofenceTarget && distanceMeters !== null && distanceMeters > allowedRadiusMeters;

  const resolveEmployeeTarget = useCallback((emp) => {
    if (
      emp &&
      emp.work_latitude !== null &&
      emp.work_latitude !== undefined &&
      emp.work_longitude !== null &&
      emp.work_longitude !== undefined
    ) {
      return {
        source: 'employee',
        name: emp.work_location_name || `${emp.name}'s Personal Area`,
        latitude: Number(emp.work_latitude),
        longitude: Number(emp.work_longitude),
        radiusMeters: Number(emp.geofence_radius_meters) || DEFAULT_GEOFENCE_RADIUS_METERS
      };
    }
    if (hasGeofenceTarget) {
      return {
        source: 'office',
        name: siteSettings?.office_location_name || siteSettings?.company_name || 'Office Area',
        latitude: Number(siteSettings.office_latitude),
        longitude: Number(siteSettings.office_longitude),
        radiusMeters: allowedRadiusMeters
      };
    }
    return null;
  }, [hasGeofenceTarget, siteSettings, allowedRadiusMeters]);

  const personalAreaCount = registeredEmployees.filter(
    (u) => u.work_latitude !== null && u.work_latitude !== undefined && u.work_longitude !== null && u.work_longitude !== undefined
  ).length;

  const anyGeofenceConfigured = hasGeofenceTarget || personalAreaCount > 0;

  // Lock camera scanning immediately if GPS is required & blocked/out-of-range for all configured employees
  const globalPreScanLock = (() => {
    if (!anyGeofenceConfigured) return null;

    if (locationError && currentLocation === null) {
      return {
        title: 'Location Permission Required',
        message: locationError,
        target: hasGeofenceTarget ? resolveEmployeeTarget(null) : null,
        distance: null,
        radius: allowedRadiusMeters
      };
    }

    if (!currentLocation) return null;

    // Evaluate all configured targets among registered employees (or global settings)
    const targetsToCheck = registeredEmployees.length > 0
      ? registeredEmployees.map((u) => resolveEmployeeTarget(u)).filter(Boolean)
      : (hasGeofenceTarget ? [resolveEmployeeTarget(null)] : []);

    if (targetsToCheck.length === 0) return null;

    const anyWithinRange = targetsToCheck.some((t) => {
      const d = Math.round(haversineDistanceMeters(currentLocation.latitude, currentLocation.longitude, t.latitude, t.longitude));
      return d <= t.radiusMeters;
    });

    if (!anyWithinRange) {
      const sample = targetsToCheck[0];
      const dist = Math.round(haversineDistanceMeters(currentLocation.latitude, currentLocation.longitude, sample.latitude, sample.longitude));
      return {
        title: 'Outside Allowed Area (Scanning Disabled)',
        message: `You are ${dist} m away from ${sample.name} (${formatCoords(sample.latitude, sample.longitude)}). Scanning is only allowed within ${sample.radiusMeters} m (1 km).`,
        target: sample,
        distance: dist,
        radius: sample.radiusMeters
      };
    }
    return null;
  })();

  // Trigger celebration confetti
  const triggerConfetti = () => {
    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#14b8a6', '#10b981', '#3b82f6', '#f59e0b']
      });
    } catch (e) {}
  };

  // Dismiss/close summary card without turning camera back on
  const handleDismissSummary = useCallback(() => {
    isProcessingRef.current = false;
    setSummaryOpen(false);
    // Camera remains OFF! Only "Scan next person" button turns camera back on.
  }, []);

  // Explicitly start scanning for the next person
  const handleScanNextPerson = useCallback(() => {
    isProcessingRef.current = false;
    setIsProcessing(false);
    setAutoDismissCountdown(null);
    setSummaryOpen(false);
    setSummary(null);
    setRecentResult(null);
    setCooldown(false);
    clearTimeout(cooldownTimerRef.current);
    recentUserRef.current = { id: null, at: 0 };
    setCameraOn(true); // ONLY turn camera on here
  }, []);

  const closeSummary = handleDismissSummary;

  const presentResult = useCallback((res, person, confidence) => {
    let actionLabel = 'Check-In';
    if (res.action === 'check-out') {
      actionLabel = 'Check-Out';
    } else if (res.action === 'check-out-updated') {
      actionLabel = 'Check-Out Updated';
    } else if (res.action === 'already-checked-in') {
      actionLabel = 'Already Checked In';
    } else if (res.action === 'complete') {
      actionLabel = 'Already Finished';
    }

    if (res.action === 'complete') {
      if (soundEnabled) sounds.playWarning();
      if (voiceEnabled) sounds.speak(`${person.name} has already finished attendance for today.`);
    } else if (res.action === 'already-checked-in') {
      if (soundEnabled) sounds.playWarning();
      if (voiceEnabled) sounds.speak(`Welcome back ${person.name}. You are already checked in today.`);
    } else if (res.action === 'check-out-updated') {
      if (soundEnabled) sounds.playSuccess();
      const otMsg = res.record?.overtime_minutes > 0 ? ' with overtime.' : '.';
      if (voiceEnabled) sounds.speak(`Goodbye ${person.name}. Check-out departure time updated${otMsg}`);
      triggerConfetti();
    } else if (res.action === 'check-out') {
      if (soundEnabled) sounds.playSuccess();
      const otMsg = res.record?.overtime_minutes > 0 ? ' with overtime.' : '.';
      if (voiceEnabled) sounds.speak(`Goodbye ${person.name}. Check out recorded${otMsg}`);
      triggerConfetti();
    } else {
      if (soundEnabled) sounds.playSuccess();
      if (voiceEnabled) sounds.speak(`Welcome ${person.name}. Attendance marked successfully.`);
      triggerConfetti();
    }

    const result = {
      type: res.action === 'complete' ? 'complete' : res.action === 'already-checked-in' ? 'duplicate' : 'success',
      user: res.user || person,
      time: res.time,
      date: res.date,
      status: res.status,
      confidence,
      action: actionLabel,
      checkIn: res.checkIn,
      checkOut: res.checkOut,
      location: res.location || null,
      message: res.message,
      week: res.week || []
    };
    setRecentResult(result);
    recentUserRef.current = { id: (res.user || person).id, at: Date.now() };

    // Turn camera off immediately after marking attendance until next person says scan next
    setCameraOn(false);
    setSummary(result);
    setSummaryOpen(true);

    setCooldown(true);
    clearTimeout(cooldownTimerRef.current);
    cooldownTimerRef.current = setTimeout(() => setCooldown(false), 5000);
  }, [soundEnabled, voiceEnabled]);

  const resolveLocationForAttendance = useCallback(async (employee) => {
    const pos = currentLocation || (await refreshLocation());
    const target = resolveEmployeeTarget(employee);

    if (target && !pos) {
      return {
        ok: false,
        target,
        pos: null,
        distanceMeters: null,
        message: locationError || 'Your live GPS location is required to mark attendance. Please allow location access and retry.'
      };
    }

    if (target && pos) {
      const dist = Math.round(
        haversineDistanceMeters(pos.latitude, pos.longitude, target.latitude, target.longitude)
      );
      if (dist > target.radiusMeters) {
        return {
          ok: false,
          target,
          pos,
          distanceMeters: dist,
          message: `${employee?.name || 'Employee'} is ${dist} m away from ${target.name} (${formatCoords(target.latitude, target.longitude)}), outside the allowed ${target.radiusMeters} m (1 km) area.`
        };
      }
      return { ok: true, location: pos, target, distanceMeters: dist };
    }

    return { ok: true, location: pos, target: null, distanceMeters: null };
  }, [currentLocation, refreshLocation, resolveEmployeeTarget, locationError]);

  const showGeofenceBlockBox = useCallback((employee, locInfo) => {
    setBlockedDialog({
      title: 'Attendance Scan Blocked',
      employeeName: employee?.name || null,
      employeeId: employee?.employee_id || null,
      areaName: locInfo.target?.name || 'Required Attendance Area',
      targetCoords: locInfo.target ? formatCoords(locInfo.target.latitude, locInfo.target.longitude) : 'Configured Area',
      currentCoords: locInfo.pos ? formatCoords(locInfo.pos.latitude, locInfo.pos.longitude) : 'Unavailable',
      distanceMeters: locInfo.distanceMeters ?? null,
      radiusMeters: locInfo.target?.radiusMeters || DEFAULT_GEOFENCE_RADIUS_METERS,
      message: locInfo.message
    });
  }, []);

  // Face Detected Callback from FaceCamera
  const handleFaceDetected = useCallback(async ({ descriptor }) => {
    // Immediate synchronous lock prevents race conditions and rapid frame bursts from overriding results
    if (isProcessingRef.current || isProcessing || cooldown || !cameraOn || blockedDialog || globalPreScanLock) return;
    isProcessingRef.current = true;
    setIsProcessing(true);

    const threshold = Number(siteSettings?.face_match_threshold) || 0.50;
    const matchResult = matchDescriptor(descriptor, registeredEmployees, threshold);

    if (!matchResult.matched || !matchResult.user) {
      isProcessingRef.current = false;
      setIsProcessing(false);
      if (soundEnabled) sounds.playWarning();
      setRecentResult({
        type: 'not_found',
        message: 'Face Not Recognized. No registered employee matches this facial signature. Please register first.'
      });
      return;
    }

    const stillHere = recentUserRef.current.id === matchResult.user.id
      && Date.now() - recentUserRef.current.at < 60000;
    if (stillHere) {
      isProcessingRef.current = false;
      setIsProcessing(false);
      return;
    }

    // Immediately register recent user to block incoming frames for this person
    recentUserRef.current = { id: matchResult.user.id, at: Date.now() };

    const locCheck = await resolveLocationForAttendance(matchResult.user);
    if (!locCheck.ok) {
      recentUserRef.current = { id: null, at: 0 };
      isProcessingRef.current = false;
      setIsProcessing(false);
      if (Date.now() - lastLocationAlertRef.current > 4000) {
        lastLocationAlertRef.current = Date.now();
        if (soundEnabled) sounds.playError();
        if (voiceEnabled) sounds.speak('Outside allowed area. Attendance blocked.');
      }
      setRecentResult({
        type: 'error',
        user: matchResult.user,
        message: locCheck.message
      });
      showGeofenceBlockBox(matchResult.user, locCheck);
      return;
    }

    try {
      const res = await api.markAttendance(
        matchResult.user.id,
        matchResult.confidence / 100,
        undefined,
        locCheck.location
      );
      presentResult(res, matchResult.user, matchResult.confidence);
    } catch (error) {
      recentUserRef.current = { id: null, at: 0 };
      console.error('Attendance processing error:', error);
      if (soundEnabled) sounds.playError();
      setRecentResult({
        type: 'error',
        user: matchResult.user,
        message: error.message || 'Network error during biometric verification.'
      });
      if (error.data?.outOfRange || error.data?.locationRequired) {
        showGeofenceBlockBox(matchResult.user, {
          target: error.data?.targetLatitude != null ? {
            name: error.data.targetLocationName || 'Required Area',
            latitude: error.data.targetLatitude,
            longitude: error.data.targetLongitude,
            radiusMeters: error.data.radiusMeters
          } : resolveEmployeeTarget(matchResult.user),
          pos: locCheck.location,
          distanceMeters: error.data?.distanceMeters ?? null,
          message: error.message
        });
      }
    } finally {
      isProcessingRef.current = false;
      setIsProcessing(false);
    }
  }, [
    isProcessing,
    cooldown,
    cameraOn,
    blockedDialog,
    globalPreScanLock,
    registeredEmployees,
    siteSettings,
    soundEnabled,
    voiceEnabled,
    presentResult,
    resolveLocationForAttendance,
    resolveEmployeeTarget,
    showGeofenceBlockBox
  ]);

  // One-click quick test for any registered user (useful for live demo or verification)
  const handleQuickTestUser = async (emp) => {
    if (isProcessingRef.current || isProcessing || cooldown) return;
    isProcessingRef.current = true;
    setIsProcessing(true);
    try {
      const locCheck = await resolveLocationForAttendance(emp);
      if (!locCheck.ok) {
        if (soundEnabled) sounds.playError();
        setRecentResult({
          type: 'error',
          user: emp,
          message: locCheck.message
        });
        showGeofenceBlockBox(emp, locCheck);
        return;
      }

      setCooldown(true);
      clearTimeout(cooldownTimerRef.current);
      cooldownTimerRef.current = setTimeout(() => setCooldown(false), 6000);

      const res = await api.markAttendance(emp.id, 0.96, undefined, locCheck.location);
      presentResult(res, emp, 96);
    } catch (err) {
      if (soundEnabled) sounds.playError();
      setRecentResult({
        type: 'error',
        user: emp,
        message: err.message
      });
      if (err.data?.outOfRange || err.data?.locationRequired) {
        showGeofenceBlockBox(emp, {
          target: resolveEmployeeTarget(emp),
          pos: currentLocation,
          distanceMeters: err.data?.distanceMeters ?? null,
          message: err.message
        });
      }
    } finally {
      isProcessingRef.current = false;
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Top Header & Mode Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 rounded-lg bg-teal-50 text-teal-600">
              <ScanFace className="w-5 h-5" />
            </span>
            <h2 className="text-xl font-bold text-slate-900">Mark Your Attendance</h2>
          </div>
          <p className="text-xs text-slate-500">
            First scan of the day checks you in. The next scan checks you out.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-slate-100 px-3 py-2 rounded-2xl border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-2">
            <LogIn className="w-3.5 h-3.5 text-teal-600" />
            <span>Check in</span>
            <span className="text-slate-300">→</span>
            <LogOut className="w-3.5 h-3.5 text-amber-600" />
            <span>Check out</span>
          </div>

          <button
            onClick={() => { setSoundEnabled(!soundEnabled); setVoiceEnabled(!soundEnabled); }}
            className={`p-2 rounded-xl border transition ${
              soundEnabled 
                ? 'bg-teal-50 border-teal-200 text-teal-700' 
                : 'bg-slate-100 border-slate-200 text-slate-400'
            }`}
            title={soundEnabled ? 'Audio Chime Enabled' : 'Muted'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {kiosk && recentResult && (recentResult.type === 'error' || recentResult.type === 'not_found') && (
        <div className="rounded-2xl px-4 py-3 bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{recentResult.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setRecentResult(null)}
            className="text-rose-700 font-semibold hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Kiosk Area */}
      <div className={`grid grid-cols-1 gap-6 items-start ${kiosk ? '' : 'lg:grid-cols-12'}`}>
        <div className={kiosk ? 'space-y-4' : 'lg:col-span-8 space-y-4'}>
          {globalPreScanLock ? (
            <div className="bg-rose-50 border-2 border-rose-300 rounded-3xl p-8 text-center space-y-4 shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-rose-600 text-white flex items-center justify-center mx-auto shadow-lg shadow-rose-600/20">
                <AlertTriangle className="w-7 h-7" />
              </div>
              <div className="space-y-1.5 max-w-lg mx-auto">
                <h3 className="text-lg font-bold text-rose-950">{globalPreScanLock.title}</h3>
                <p className="text-xs text-rose-800 leading-relaxed">{globalPreScanLock.message}</p>
              </div>
              {globalPreScanLock.target && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 max-w-xl mx-auto text-xs">
                  <div className="bg-white rounded-2xl p-3 border border-rose-200">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Required Area</span>
                    <span className="font-mono font-semibold text-slate-800">{formatCoords(globalPreScanLock.target.latitude, globalPreScanLock.target.longitude)}</span>
                  </div>
                  <div className="bg-white rounded-2xl p-3 border border-rose-200">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Your Location</span>
                    <span className="font-mono font-semibold text-slate-800">{currentLocation ? formatCoords(currentLocation.latitude, currentLocation.longitude) : 'Unavailable'}</span>
                  </div>
                  <div className="bg-white rounded-2xl p-3 border border-rose-200">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Distance Away</span>
                    <span className="font-mono font-bold text-rose-600">
                      {globalPreScanLock.distance !== null ? `${globalPreScanLock.distance} m (max ${globalPreScanLock.radius} m)` : 'GPS Needed'}
                    </span>
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={refreshLocation}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-2 transition shadow-sm"
              >
                <LocateFixed className="w-4 h-4" />
                <span>Refresh GPS & Check Again</span>
              </button>
            </div>
          ) : (
            <FaceCamera
              mode="attendance"
              onFaceDetected={handleFaceDetected}
              isProcessing={isProcessing}
              enabled={cameraOn && !summaryOpen && !blockedDialog}
              onScanNext={handleScanNextPerson}
              disabledTitle="Webcam Off (Attendance Recorded)"
              disabledMessage="The webcam was turned off after attendance was marked. Click below when the next person is ready to scan."
            />
          )}

          {!cameraOn && !summaryOpen && (
            <div className="bg-teal-50 border border-teal-200 rounded-3xl p-5 text-center space-y-2.5">
              <div className="inline-flex items-center gap-2 text-teal-950 font-bold text-xs">
                <CheckCircle2 className="w-4 h-4 text-teal-600" />
                <span>Attendance Logged — Camera Turned Off</span>
              </div>
              <p className="text-xs text-teal-800">
                Webcam is paused until the next person is ready. Click the button below to resume scanning.
              </p>
              <button
                type="button"
                onClick={handleScanNextPerson}
                className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold text-xs shadow-md transition inline-flex items-center gap-2"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Scan next person</span>
              </button>
            </div>
          )}

          {/* Quick instructions / guidelines */}
          <div className="grid grid-cols-3 gap-3 text-center text-xs">
            <div className="p-3 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
              <span className="font-bold text-slate-700 block mb-0.5">1. Center Face</span>
              <span className="text-[11px] text-slate-500">Align within the oval frame</span>
            </div>
            <div className="p-3 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
              <span className="font-bold text-slate-700 block mb-0.5">2. Look Straight</span>
              <span className="text-[11px] text-slate-500">Direct glance at the lens</span>
            </div>
            <div className="p-3 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
              <span className="font-bold text-slate-700 block mb-0.5">3. Auto Record</span>
              <span className="text-[11px] text-slate-500">Logged in &lt; 1 second</span>
            </div>
          </div>
        </div>

        {!kiosk && (
        <div className="lg:col-span-4 space-y-4">
          {/* Recognition Feedback Box */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm min-h-[280px] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
                <h3 className="font-bold text-slate-900 text-sm">Attendance Status</h3>
                <span className="text-[11px] font-mono text-slate-400">
                  {new Date().toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', month: 'short', day: 'numeric', year: 'numeric' })}
                </span>
              </div>

              <AnimatePresence mode="wait">
                {/* Result: SUCCESS (PRD Section 8) */}
                {recentResult && recentResult.type === 'success' && (
                  <motion.div
                    key="success"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-3"
                  >
                    <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      <span>
                        {recentResult.action === 'Check-Out'
                          ? 'Checked Out Successfully'
                          : recentResult.action === 'Check-Out Updated'
                            ? 'Departure Check-Out Updated'
                            : recentResult.action === 'Already Checked In'
                              ? 'Already Checked In Today'
                              : 'Checked In Successfully'}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 pt-1">
                      {recentResult.user?.profile_image ? (
                        <img 
                          src={recentResult.user.profile_image} 
                          alt="avatar" 
                          className="w-12 h-12 rounded-full object-cover border-2 border-emerald-400"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-base">
                          {recentResult.user?.name?.charAt(0) || 'U'}
                        </div>
                      )}
                      <div>
                        <h4 className="font-extrabold text-slate-900 text-base leading-tight">
                          {recentResult.action === 'Check-Out' || recentResult.action === 'Check-Out Updated' ? 'Goodbye' : 'Welcome'}, {recentResult.user?.name}
                        </h4>
                        <p className="text-xs text-slate-600">
                          {recentResult.user?.department} • {recentResult.user?.employee_id}
                        </p>
                      </div>
                    </div>

                    <div className="bg-white/80 rounded-xl p-2.5 text-xs grid grid-cols-2 gap-2 font-mono">
                      <div>
                        <span className="text-slate-400 text-[10px] block">Check In</span>
                        <span className="font-bold text-slate-800">{recentResult.checkIn || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 text-[10px] block">Check Out</span>
                        <span className="font-bold text-slate-800">{recentResult.checkOut || '—'}</span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-400 text-[10px] block">Status</span>
                        <span className={`font-bold ${recentResult.status === 'Late' ? 'text-amber-600' : 'text-emerald-600'}`}>
                          {recentResult.status} · {recentResult.action}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                )}

                {recentResult && recentResult.type === 'complete' && (
                  <motion.div
                    key="complete"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 space-y-2.5"
                  >
                    <div className="flex items-center gap-2 text-amber-800 font-bold text-sm">
                      <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                      <span>Already Finished Today</span>
                    </div>
                    <p className="text-xs text-amber-900 leading-relaxed">{recentResult.message}</p>
                    <div className="bg-white/80 rounded-xl p-2.5 text-xs font-mono text-slate-700 space-y-1">
                      <div>Check in: <strong>{recentResult.checkIn || '—'}</strong></div>
                      <div>Check out: <strong>{recentResult.checkOut || '—'}</strong></div>
                    </div>
                  </motion.div>
                )}

                {/* Result: DUPLICATE (PRD Section 9) */}
                {recentResult && recentResult.type === 'duplicate' && (
                  <motion.div
                    key="duplicate"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 space-y-2.5"
                  >
                    <div className="flex items-center gap-2 text-amber-800 font-bold text-sm">
                      <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                      <span>Attendance Already Marked</span>
                    </div>

                    <p className="text-xs text-amber-900 leading-relaxed">
                      {recentResult.message}
                    </p>

                    <div className="bg-white/80 rounded-xl p-2.5 text-xs font-mono text-slate-700">
                      <div>Check-in Time: <strong>{recentResult.record?.check_in || 'Earlier Today'}</strong></div>
                      <div>Status: <strong>{recentResult.record?.status || 'Present'}</strong></div>
                    </div>
                  </motion.div>
                )}

                {/* Result: NOT FOUND */}
                {recentResult && recentResult.type === 'not_found' && (
                  <motion.div
                    key="notfound"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-950 space-y-2"
                  >
                    <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
                      <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
                      <span>Face Not Recognized</span>
                    </div>
                    <p className="text-xs text-rose-800 leading-relaxed">
                      {recentResult.message}
                    </p>
                  </motion.div>
                )}

                {/* Result: ERROR */}
                {recentResult && recentResult.type === 'error' && (
                  <motion.div
                    key="error"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="p-4 rounded-2xl bg-slate-100 border border-slate-200 text-slate-800 space-y-1.5"
                  >
                    <h5 className="font-bold text-xs text-rose-600">Action Notice</h5>
                    <p className="text-xs leading-relaxed">{recentResult.message}</p>
                  </motion.div>
                )}

                {/* Default Idle State */}
                {!recentResult && (
                  <div className="py-8 text-center text-slate-400 space-y-2">
                    <Clock className="w-10 h-10 text-slate-300 mx-auto animate-pulse-slow" />
                    <h4 className="font-semibold text-slate-700 text-xs">Waiting for Face Detection</h4>
                    <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                      Stand directly in front of the camera frame to record your attendance.
                    </p>
                  </div>
                )}
              </AnimatePresence>
            </div>

            {recentResult && (
              <button
                onClick={handleScanNextPerson}
                className="mt-4 w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold transition flex items-center justify-center gap-2 shadow-sm"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Scan next person</span>
              </button>
            )}
          </div>

          {/* Quick One-Click Attendance Tester for Demo / Verification */}
          <div className="bg-slate-50 rounded-3xl p-5 border border-slate-200/80">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-teal-600" />
                <h4 className="font-bold text-slate-800 text-xs">Registered Staff Roster</h4>
              </div>
              <span className="text-[10px] bg-teal-100 text-teal-800 font-bold px-2 py-0.5 rounded-full">
                {registeredEmployees.length} Registered
              </span>
            </div>
            
            <p className="text-[11px] text-slate-500 mb-3 leading-relaxed">
              Click a registered employee to check them in, or check them out if they already arrived today.
            </p>

            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {registeredEmployees.map((emp) => (
                <button
                  key={emp.id}
                  onClick={() => handleQuickTestUser(emp)}
                  disabled={isProcessing}
                  className="w-full text-left p-2 rounded-xl bg-white hover:bg-teal-50 border border-slate-200 hover:border-teal-300 transition flex items-center justify-between text-xs group"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-slate-800 text-white font-bold flex items-center justify-center text-[10px]">
                      {emp.name.charAt(0)}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800 block leading-none">{emp.name}</span>
                      <span className="text-[10px] text-slate-500 font-mono">{emp.employee_id}</span>
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-0.5 transition" />
                </button>
              ))}

              {registeredEmployees.length === 0 && (
                <div className="text-center py-4 text-xs text-slate-400">
                  No employee faces registered yet. Use "Face Registration" to register your face.
                </div>
              )}
            </div>
          </div>
        </div>
        )}
      </div>

      <Modal
        isOpen={summaryOpen && !!summary}
        onClose={handleDismissSummary}
        showCloseButton={true}
        closeOnBackdrop={true}
        title={
          summary?.action === 'Check-Out'
            ? 'Checked out'
            : summary?.action === 'Check-Out Updated'
              ? 'Check-out updated'
              : summary?.action === 'Already Checked In'
                ? 'Already checked in'
                : summary?.action === 'Already Finished'
                  ? 'Attendance already complete'
                  : 'Checked in'
        }
        subtitle={
          summary?.action === 'Already Checked In'
            ? 'Attendance already recorded earlier today'
            : summary?.action === 'Check-Out Updated'
              ? 'Departure time refreshed for today'
              : 'Today and this week for this employee'
        }
        maxWidth="max-w-lg"
      >
        {summary && (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              {summary.user?.profile_image ? (
                <img src={summary.user.profile_image} alt="" className="w-14 h-14 rounded-2xl object-cover border border-slate-200" />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-teal-600 text-white font-bold flex items-center justify-center text-lg">
                  {summary.user?.name?.charAt(0) || 'U'}
                </div>
              )}
              <div>
                <h4 className="font-extrabold text-slate-900 text-lg leading-tight">{summary.user?.name}</h4>
                <p className="text-xs text-slate-500">{summary.user?.department} · {summary.user?.employee_id}</p>
                <p className={`text-xs font-semibold mt-1 ${
                  summary.action === 'Already Finished' ? 'text-amber-700' :
                  summary.action === 'Already Checked In' ? 'text-teal-700' :
                  summary.action === 'Check-Out' || summary.action === 'Check-Out Updated' ? 'text-blue-700' : 'text-emerald-700'
                }`}>
                  {summary.action}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
                <p className="text-[10px] uppercase tracking-wide text-slate-400 font-bold">Today check in</p>
                <p className="text-sm font-bold text-slate-900 mt-1 font-mono">{summary.checkIn || '—'}</p>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
                <p className="text-[10px] uppercase tracking-wide text-slate-400 font-bold">Today check out</p>
                <p className="text-sm font-bold text-slate-900 mt-1 font-mono">{summary.checkOut || '—'}</p>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
                <p className="text-[10px] uppercase tracking-wide text-slate-400 font-bold">Status</p>
                <p className={`text-sm font-bold mt-1 ${
                  summary.status === 'Late' ? 'text-amber-600' :
                  summary.status === 'Overtime' ? 'text-purple-600' :
                  summary.status === 'Present' ? 'text-emerald-600' :
                  summary.status === 'Half-Day' ? 'text-blue-600' : 'text-slate-700'
                }`}>
                  {summary.status || '—'}
                </p>
              </div>
            </div>

            <div>
              <h5 className="text-sm font-bold text-slate-900 mb-2">This week</h5>
              <div className="rounded-2xl border border-slate-200 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="text-left font-semibold px-3 py-2">Day</th>
                      <th className="text-left font-semibold px-3 py-2">In</th>
                      <th className="text-left font-semibold px-3 py-2">Out</th>
                      <th className="text-left font-semibold px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(summary.week || []).map((day) => (
                      <tr key={day.date} className={day.isToday ? 'bg-teal-50/70 font-semibold' : 'border-t border-slate-100'}>
                        <td className="px-3 py-2 font-medium text-slate-800">
                          {day.label}
                          {day.isToday && <span className="ml-1.5 text-[10px] uppercase font-bold text-teal-700 bg-teal-100 px-1 py-0.5 rounded">Today</span>}
                        </td>
                        <td className="px-3 py-2 text-slate-600 font-mono">{day.checkIn || '—'}</td>
                        <td className="px-3 py-2 text-slate-600 font-mono">{day.checkOut || '—'}</td>
                        <td className="px-3 py-2">
                          {day.isFuture ? (
                            <span className="text-slate-400 font-normal">—</span>
                          ) : !day.isWorkingDay || day.status === 'Off' ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-500">
                              Off
                            </span>
                          ) : day.status === 'Overtime' ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-bold bg-purple-100 text-purple-700">
                              Overtime
                            </span>
                          ) : day.status === 'Present' ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-700">
                              Present
                            </span>
                          ) : day.status === 'Late' ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-700">
                              Late
                            </span>
                          ) : day.status === 'Half-Day' ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-bold bg-blue-100 text-blue-700">
                              Half-Day
                            </span>
                          ) : day.status === 'Absent' ? (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-bold bg-rose-100 text-rose-700">
                              Absent
                            </span>
                          ) : (
                            <span className="text-slate-400 font-normal">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <button
              onClick={handleScanNextPerson}
              className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold transition flex items-center justify-center gap-2 shadow-sm"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Scan next person</span>
            </button>
          </div>
        )}
      </Modal>

      {/* Blocking Message Box Modal: Outside Allowed 1 km Area */}
      <Modal
        isOpen={Boolean(blockedDialog)}
        onClose={() => setBlockedDialog(null)}
        title={blockedDialog?.title || 'Attendance Scan Blocked'}
        subtitle={blockedDialog?.employeeName ? `${blockedDialog.employeeName}${blockedDialog.employeeId ? ` (${blockedDialog.employeeId})` : ''}` : 'Geofence Location Check'}
        maxWidth="max-w-md"
      >
        {blockedDialog && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-sm text-rose-950">You cannot mark attendance from this location.</p>
                <p className="leading-relaxed">{blockedDialog.message}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Required Area ({blockedDialog.areaName})</span>
                <span className="font-mono font-semibold text-slate-800">{blockedDialog.targetCoords}</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Your Scan Coordinates</span>
                <span className="font-mono font-semibold text-slate-800">{blockedDialog.currentCoords}</span>
              </div>
              <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 col-span-2 flex items-center justify-between">
                <span className="font-semibold text-slate-700">Measured Distance Away</span>
                <span className="font-mono font-bold text-rose-700 text-sm">
                  {blockedDialog.distanceMeters !== null
                    ? `${blockedDialog.distanceMeters} m away (limit ${blockedDialog.radiusMeters} m)`
                    : 'Location unavailable'}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  await refreshLocation();
                  setBlockedDialog(null);
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold inline-flex items-center gap-1.5"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>Refresh GPS</span>
              </button>
              <button
                type="button"
                onClick={() => setBlockedDialog(null)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold"
              >
                OK, Got It
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
