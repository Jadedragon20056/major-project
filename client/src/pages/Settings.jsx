import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { sounds } from '../services/soundEffects';
import { DEFAULT_GEOFENCE_RADIUS_METERS } from '../utils/location';
import EmployeeLoginsPanel from '../components/EmployeeLoginsPanel';
import GoogleMapLocationPicker from '../components/GoogleMapLocationPicker';
import { 
  Settings as SettingsIcon, 
  Building, 
  Clock, 
  Calendar, 
  Sliders, 
  ShieldCheck, 
  Save, 
  Plus, 
  X,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  MapPin
} from 'lucide-react';

const ALL_WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export default function Settings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState(null);

  // Form Fields
  const [companyName, setCompanyName] = useState('VisionCorp Technologies');
  const [officeStartTime, setOfficeStartTime] = useState('09:30');
  const [lateThresholdTime, setLateThresholdTime] = useState('09:45');
  const [officeEndTime, setOfficeEndTime] = useState('18:30');
  const [workingDays, setWorkingDays] = useState(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
  const [faceMatchThreshold, setFaceMatchThreshold] = useState(0.50);
  const [departments, setDepartments] = useState([]);
  const [newDepartmentInput, setNewDepartmentInput] = useState('');
  const [officeLocation, setOfficeLocation] = useState({
    locationName: '',
    mapUrl: '',
    latitude: null,
    longitude: null,
    radiusMeters: DEFAULT_GEOFENCE_RADIUS_METERS
  });

  useEffect(() => {
    async function loadSettings() {
      try {
        setLoading(true);
        const res = await api.getSettings();
        if (res.success && res.settings) {
          const s = res.settings;
          setCompanyName(s.company_name || 'VisionCorp Technologies');
          setOfficeStartTime(s.office_start_time || '09:30');
          setLateThresholdTime(s.late_threshold_time || '09:45');
          setOfficeEndTime(s.office_end_time || '18:30');
          setWorkingDays(s.working_days || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
          setFaceMatchThreshold(s.face_match_threshold !== undefined ? s.face_match_threshold : 0.50);
          setDepartments(s.departments || ['Engineering', 'Marketing', 'Sales', 'Human Resources', 'Finance']);
          const hasCoords = s.office_latitude !== null && s.office_latitude !== undefined
            && s.office_longitude !== null && s.office_longitude !== undefined;
          setOfficeLocation({
            locationName: s.office_location_name || '',
            mapUrl: s.office_map_url || (hasCoords ? `https://www.google.com/maps?q=${s.office_latitude},${s.office_longitude}` : ''),
            latitude: hasCoords ? s.office_latitude : null,
            longitude: hasCoords ? s.office_longitude : null,
            radiusMeters: s.geofence_radius_meters || DEFAULT_GEOFENCE_RADIUS_METERS
          });
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadSettings();
  }, []);

  const handleClearLocation = () => {
    setOfficeLocation({
      locationName: '',
      mapUrl: '',
      latitude: null,
      longitude: null,
      radiusMeters: officeLocation.radiusMeters || DEFAULT_GEOFENCE_RADIUS_METERS
    });
  };

  const handleToggleDay = (day) => {
    if (workingDays.includes(day)) {
      if (workingDays.length === 1) return; // keep at least one
      setWorkingDays(workingDays.filter(d => d !== day));
    } else {
      setWorkingDays([...workingDays, day]);
    }
  };

  const handleAddDepartment = (e) => {
    e.preventDefault();
    const clean = newDepartmentInput.trim();
    if (clean && !departments.includes(clean)) {
      setDepartments([...departments, clean]);
      setNewDepartmentInput('');
    }
  };

  const handleRemoveDepartment = (deptToRemove) => {
    setDepartments(departments.filter(d => d !== deptToRemove));
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      setSuccess(false);

      const res = await api.updateSettings({
        company_name: companyName,
        office_start_time: officeStartTime,
        late_threshold_time: lateThresholdTime,
        office_end_time: officeEndTime,
        working_days: workingDays,
        face_match_threshold: Number(faceMatchThreshold),
        departments: departments,
        office_location_name: officeLocation.locationName,
        office_latitude: officeLocation.latitude === '' || officeLocation.latitude === null ? null : Number(officeLocation.latitude),
        office_longitude: officeLocation.longitude === '' || officeLocation.longitude === null ? null : Number(officeLocation.longitude),
        office_map_url: officeLocation.mapUrl || null,
        geofence_radius_meters: Number(officeLocation.radiusMeters) || DEFAULT_GEOFENCE_RADIUS_METERS
      });

      if (res.success) {
        sounds.playSuccess();
        setSuccess(true);
        setTimeout(() => setSuccess(false), 4000);
      }
    } catch (err) {
      setError(err.message || 'Failed to save settings.');
      sounds.playError();
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-400 text-xs">Loading configuration settings...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Header Card */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 rounded-lg bg-teal-50 text-teal-600">
              <SettingsIcon className="w-5 h-5" />
            </span>
            <h2 className="text-xl font-bold text-slate-900">Attendance & System Settings</h2>
          </div>
          <p className="text-xs text-slate-500">
            Configure working hours, late arrival thresholds, recognition sensitivity, and company rules.
          </p>
        </div>
      </div>

      {success && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span className="font-semibold">Settings successfully updated and saved to database.</span>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600" />
          <span className="font-semibold">{error}</span>
        </div>
      )}

      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Section 1: Organization & Working Hours */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-5">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 pb-3 border-b border-slate-100">
            <Building className="w-4 h-4 text-teal-600" />
            <span>Organization & Working Hours (PRD Section 25)</span>
          </h3>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Company / Organization Name</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Office Start Time
              </label>
              <input
                type="time"
                value={officeStartTime}
                onChange={(e) => setOfficeStartTime(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono"
                required
              />
              <span className="text-[10px] text-slate-400 mt-1 block">Scheduled check-in begins</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 text-amber-700">
                Late After Threshold
              </label>
              <input
                type="time"
                value={lateThresholdTime}
                onChange={(e) => setLateThresholdTime(e.target.value)}
                className="w-full bg-amber-50/60 border border-amber-200 rounded-xl px-3 py-2 text-xs font-mono font-bold text-amber-900"
                required
              />
              <span className="text-[10px] text-amber-600 mt-1 block">Marks status as 'Late' after this</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Office End Time
              </label>
              <input
                type="time"
                value={officeEndTime}
                onChange={(e) => setOfficeEndTime(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono"
                required
              />
              <span className="text-[10px] text-slate-400 mt-1 block">Scheduled check-out time</span>
            </div>
          </div>

          {/* Working Days */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Working Days
            </label>
            <div className="flex flex-wrap gap-2">
              {ALL_WEEKDAYS.map((day) => {
                const isSelected = workingDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => handleToggleDay(day)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                      isSelected
                        ? 'bg-teal-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Section 2: Biometric Facial Recognition Threshold */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 pb-3 border-b border-slate-100">
            <Sliders className="w-4 h-4 text-teal-600" />
            <span>Biometric Facial Match Threshold</span>
          </h3>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 font-medium">Euclidean Distance Cutoff</span>
              <span className="font-mono font-bold text-teal-600 bg-teal-50 px-2 py-0.5 rounded">
                {Number(faceMatchThreshold).toFixed(2)}
              </span>
            </div>

            <input
              type="range"
              min="0.35"
              max="0.65"
              step="0.01"
              value={faceMatchThreshold}
              onChange={(e) => setFaceMatchThreshold(e.target.value)}
              className="w-full accent-teal-600 cursor-pointer"
            />

            <div className="flex justify-between text-[11px] text-slate-400">
              <span>0.35 (Strict: Minimum false accepts)</span>
              <span>0.50 (Standard Recommended)</span>
              <span>0.65 (Lenient: Easier match)</span>
            </div>
          </div>
        </div>

        {/* Section 3: Attendance Location & 1 km Geofence */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <MapPin className="w-4 h-4 text-teal-600" />
              <span>Required Attendance Location (Geofence)</span>
            </h3>
            <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
              officeLocation.latitude !== null && officeLocation.longitude !== null
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-50 text-amber-700 border border-amber-200'
            }`}>
              {officeLocation.latitude !== null && officeLocation.longitude !== null
                ? `Active (${((Number(officeLocation.radiusMeters) || 1000) / 1000).toFixed(2).replace(/\.00$/, '')} km radius)`
                : 'Not configured yet'}
            </span>
          </div>

          <p className="text-xs text-slate-500">
            Provide a Google Maps link or search your default office location. Employees without a personal area on their card can only scan within this allowed radius (default <strong>1000 m / 1 km</strong>).
          </p>

          <GoogleMapLocationPicker
            value={officeLocation}
            onChange={setOfficeLocation}
            onClear={handleClearLocation}
            clearLabel="Clear Default Area"
            showClear={officeLocation.latitude !== null && officeLocation.longitude !== null}
          />
        </div>

        {/* Section 4: Departments */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 pb-3 border-b border-slate-100">
            <Building className="w-4 h-4 text-teal-600" />
            <span>Manage Departments</span>
          </h3>

          <div className="flex flex-wrap gap-2 mb-3">
            {departments.map((dept) => (
              <span
                key={dept}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-medium border border-slate-200"
              >
                <span>{dept}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveDepartment(dept)}
                  className="text-slate-400 hover:text-rose-600 transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>

          <div className="flex gap-2 max-w-sm">
            <input
              type="text"
              value={newDepartmentInput}
              onChange={(e) => setNewDepartmentInput(e.target.value)}
              placeholder="Add new department..."
              className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800"
            />
            <button
              type="button"
              onClick={handleAddDepartment}
              className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-2xl bg-teal-600 hover:bg-teal-500 active:scale-95 text-white font-bold text-xs sm:text-sm shadow-lg shadow-teal-600/25 flex items-center gap-2 transition"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving Settings...' : 'Save All Settings'}</span>
          </button>
        </div>
      </form>

      {/* Section 4: Employee Portal Logins */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2 pb-3 border-b border-slate-100">
          <KeyRound className="w-4 h-4 text-teal-600" />
          <span>Employee Scanner Logins</span>
        </h3>
        <EmployeeLoginsPanel />
      </div>
    </div>
  );
}
