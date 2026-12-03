import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { api } from '../services/api';
import FaceCamera from '../components/FaceCamera';
import GoogleMapLocationPicker from '../components/GoogleMapLocationPicker';
import { DEFAULT_GEOFENCE_RADIUS_METERS } from '../utils/location';
import { sounds } from '../services/soundEffects';
import { 
  UserPlus, 
  Camera, 
  CheckCircle2, 
  AlertCircle, 
  Sparkles, 
  RefreshCw, 
  ShieldCheck, 
  UserCheck,
  Building,
  Briefcase,
  Mail,
  Phone,
  Hash,
  ArrowRight,
  KeyRound,
  Lock,
  MapPin,
  Eye,
  EyeOff
} from 'lucide-react';

export default function FaceRegistration({ setActivePage }) {
  // Mode: 'new_employee' vs 'existing_employee'
  const [regMode, setRegMode] = useState('new_employee');
  const [unregisteredUsers, setUnregisteredUsers] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState('');

  // Form Fields
  const [employeeId, setEmployeeId] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [designation, setDesignation] = useState('Software Engineer');
  const [availableDepartments, setAvailableDepartments] = useState(['Engineering', 'Marketing', 'Sales', 'Human Resources', 'Finance', 'Design']);

  // Optional Employee Login Credentials
  const [createLogin, setCreateLogin] = useState(false);
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Optional Personal Google Maps Attendance Area
  const [assignArea, setAssignArea] = useState(false);
  const [personalArea, setPersonalArea] = useState({
    locationName: '',
    mapUrl: '',
    latitude: null,
    longitude: null,
    radiusMeters: DEFAULT_GEOFENCE_RADIUS_METERS
  });

  // Biometric Capture State
  const [scanActive, setScanActive] = useState(false);
  const [faceCaptured, setFaceCaptured] = useState(false);
  const [capturedDescriptor, setCapturedDescriptor] = useState(null);
  const [capturedSnapshot, setCapturedSnapshot] = useState(null);
  const [capturedQuality, setCapturedQuality] = useState(null);

  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  // Load next ID, departments, and unregistered employees
  useEffect(() => {
    async function initData() {
      try {
        const [nextIdRes, settingsRes, usersRes] = await Promise.all([
          api.getNextEmployeeId(),
          api.getSettings(),
          api.getUsers()
        ]);

        if (nextIdRes.success) setEmployeeId(nextIdRes.nextId);
        if (settingsRes.success && settingsRes.settings.departments) {
          setAvailableDepartments(settingsRes.settings.departments);
          if (settingsRes.settings.departments.length > 0) {
            setDepartment(settingsRes.settings.departments[0]);
          }
        }
        if (usersRes.success) {
          const unregistered = usersRes.users.filter(u => !u.face_registered);
          setUnregisteredUsers(unregistered);
          if (unregistered.length > 0) {
            setSelectedUserId(unregistered[0].id);
          }
        }
      } catch (e) {
        console.error(e);
      }
    }
    initData();
  }, []);

  // Update form if selecting existing employee
  const handleSelectExistingUser = (userId) => {
    setSelectedUserId(userId);
    const found = unregisteredUsers.find(u => u.id === Number(userId));
    if (found) {
      setName(found.name);
      setEmployeeId(found.employee_id);
      setEmail(found.email || '');
      setPhone(found.phone || '');
      setDepartment(found.department);
      setDesignation(found.designation);
    }
  };

  const isDetailsComplete = regMode === 'existing_employee'
    ? Boolean(selectedUserId)
    : Boolean(employeeId.trim() && name.trim() && department.trim() && designation.trim());

  const handleStartScan = () => {
    if (!isDetailsComplete) {
      setErrorMessage('Please fill in Employee ID, Full Name, Department, and Designation before scanning.');
      sounds.playWarning();
      return;
    }
    if (regMode === 'new_employee' && email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage('Please enter a valid email address or leave email blank.');
      sounds.playWarning();
      return;
    }
    if (createLogin) {
      const targetLogin = (loginUsername || email).trim();
      if (!targetLogin) {
        setErrorMessage('Please enter a Login Email / Username for the employee login, or uncheck Create Employee Login.');
        sounds.playWarning();
        return;
      }
      if (!loginPassword || loginPassword.length < 4) {
        setErrorMessage('Employee login password must be at least 4 characters.');
        sounds.playWarning();
        return;
      }
    }
    setErrorMessage(null);
    setFaceCaptured(false);
    setCapturedDescriptor(null);
    setCapturedSnapshot(null);
    setScanActive(true);
  };

  // Face Detected from FaceCamera
  const handleFaceDetected = ({ descriptor, snapshot, quality }) => {
    // Ignore subsequent detections once face is already captured
    // (prevents the live camera loop from overwriting during submission)
    if (faceCaptured || !scanActive) return;
    setCapturedDescriptor(descriptor);
    setCapturedSnapshot(snapshot);
    setCapturedQuality(quality);
    setFaceCaptured(true);
    setScanActive(false);
    setErrorMessage(null);
  };

  // Submit Registration
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!faceCaptured || !capturedDescriptor) {
      handleStartScan();
      return;
    }

    try {
      setLoading(true);
      setErrorMessage(null);
      setSuccessMessage(null);

      let targetUserId = selectedUserId;
      const areaPayload = assignArea && personalArea.latitude !== null && personalArea.longitude !== null
        ? {
            work_location_name: personalArea.locationName || null,
            work_latitude: Number(personalArea.latitude),
            work_longitude: Number(personalArea.longitude),
            work_map_url: personalArea.mapUrl || null,
            geofence_radius_meters: Number(personalArea.radiusMeters) || DEFAULT_GEOFENCE_RADIUS_METERS
          }
        : {};

      if (regMode === 'new_employee') {
        // 1. Create employee
        const userRes = await api.createUser({
          employee_id: employeeId.trim(),
          name: name.trim(),
          email: email.trim() || null,
          phone: phone.trim() || null,
          department,
          designation: designation.trim(),
          profile_image: capturedSnapshot,
          ...areaPayload
        });

        if (!userRes.success) {
          throw new Error(userRes.message || 'Failed to create employee profile.');
        }
        targetUserId = userRes.user.id;
      } else if (Object.keys(areaPayload).length > 0) {
        await api.updateUser(targetUserId, areaPayload);
      }

      // 2. Register Face Embedding
      const faceRes = await api.registerFace(
        targetUserId,
        capturedDescriptor,
        capturedSnapshot
      );

      if (faceRes.success) {
        let loginNote = '';
        let loginWarning = null;
        if (createLogin) {
          const targetLogin = (loginUsername || email || (employeeId ? `${employeeId.toLowerCase()}@attendance.com` : '')).trim();
          try {
            const loginRes = await api.createEmployeeLogin({
              name: name.trim(),
              email: targetLogin,
              password: loginPassword
            });
            if (loginRes.success) {
              loginNote = ` Login created (${loginRes.login.email}).`;
            }
          } catch (loginErr) {
            loginWarning = loginErr.status === 404
              ? 'Employee saved, but login API returned 404 — restart the backend server and create the login from Employees -> Employee Logins.'
              : `Employee saved, but login creation failed: ${loginErr.message}`;
          }
        }

        sounds.playSuccess();
        setSuccessMessage(`Face Biometrics successfully enrolled for ${name} (${employeeId})!${loginNote}`);
        if (loginWarning) setErrorMessage(loginWarning);
        
        // Reset form for next registration
        setTimeout(async () => {
          const nextIdRes = await api.getNextEmployeeId();
          if (nextIdRes.success) setEmployeeId(nextIdRes.nextId);
          setName('');
          setEmail('');
          setPhone('');
          setDesignation('Software Engineer');
          setCreateLogin(false);
          setLoginUsername('');
          setLoginPassword('');
          setAssignArea(false);
          setPersonalArea({
            locationName: '',
            mapUrl: '',
            latitude: null,
            longitude: null,
            radiusMeters: DEFAULT_GEOFENCE_RADIUS_METERS
          });
          setScanActive(false);
          setFaceCaptured(false);
          setCapturedDescriptor(null);
          setCapturedSnapshot(null);
          setCapturedQuality(null);
          setSuccessMessage(null);
        }, 3000);
      }
    } catch (err) {
      console.error('Registration failed:', err);
      sounds.playError();
      setErrorMessage(err.message || 'Face registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Title Card */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 rounded-lg bg-teal-50 text-teal-600">
              <UserPlus className="w-5 h-5" />
            </span>
            <h2 className="text-xl font-bold text-slate-900">Employee Face Registration</h2>
          </div>
          <p className="text-xs text-slate-500">
            Enroll a new staff member and capture their high-accuracy 128-d biometric facial signature.
          </p>
        </div>

        {/* Tab switch: New vs Existing */}
        <div className="flex bg-slate-100 p-1 rounded-2xl text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setRegMode('new_employee');
              setName('');
              setEmail('');
              setPhone('');
              setScanActive(false);
              setFaceCaptured(false);
              setCapturedDescriptor(null);
              setCapturedSnapshot(null);
              setErrorMessage(null);
            }}
            className={`px-3 py-1.5 rounded-xl transition ${
              regMode === 'new_employee' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            New Employee
          </button>
          <button
            type="button"
            onClick={() => {
              setRegMode('existing_employee');
              setScanActive(false);
              setFaceCaptured(false);
              setCapturedDescriptor(null);
              setCapturedSnapshot(null);
              setErrorMessage(null);
              if (unregisteredUsers.length > 0) {
                handleSelectExistingUser(unregisteredUsers[0].id);
              }
            }}
            className={`px-3 py-1.5 rounded-xl transition ${
              regMode === 'existing_employee' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Existing Staff ({unregisteredUsers.length} Unregistered)
          </button>
        </div>
      </div>

      {/* Messages */}
      {successMessage && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center justify-between"
        >
          <div className="flex items-center gap-2.5 font-medium">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button
            onClick={() => setActivePage('attendance-kiosk')}
            className="px-3 py-1 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition"
          >
            Test in Kiosk
          </button>
        </motion.div>
      )}

      {errorMessage && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm flex items-center gap-2.5"
        >
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
        </motion.div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Form Details (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm space-y-4">
          <h3 className="font-bold text-slate-900 text-base pb-3 border-b border-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-600" />
            <span>Personal Information</span>
          </h3>

          {regMode === 'existing_employee' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Select Existing Employee
              </label>
              <select
                value={selectedUserId}
                onChange={(e) => handleSelectExistingUser(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-500"
              >
                {unregisteredUsers.map(u => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.employee_id}) - {u.department}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Employee ID</label>
              <div className="relative">
                <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  placeholder="EMP001"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs font-mono font-semibold text-slate-800 focus:outline-none focus:border-teal-500"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Rahul Sharma"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-500"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Work Email <span className="text-slate-400 font-normal">(Optional)</span>
            </label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rahul.sharma@example.com (optional)"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-500"
              >
                {availableDepartments.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Designation</label>
              <input
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="Senior Engineer"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-500"
                required
              />
            </div>
          </div>

          {/* Optional Employee Scanner Login */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={createLogin}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setCreateLogin(checked);
                  if (checked && !loginUsername) {
                    setLoginUsername(email.trim() || (employeeId ? `${employeeId.trim().toLowerCase()}@attendance.com` : ''));
                  }
                }}
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <KeyRound className="w-3.5 h-3.5 text-teal-600" />
              <span className="text-xs font-semibold text-slate-800">Create Employee Scanner Login</span>
            </label>

            {createLogin && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Login Email / Username</label>
                  <input
                    type="text"
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder="emp009 or name@company.com"
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-500"
                    required={createLogin}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Password</label>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showLoginPassword ? 'text' : 'password'}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Min 4 chars"
                      minLength={4}
                      className="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-9 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-500"
                      required={createLogin}
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword(!showLoginPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition p-0.5"
                      title={showLoginPassword ? 'Hide password' : 'View password'}
                    >
                      {showLoginPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Optional Personal Google Maps Location */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={assignArea}
                onChange={(e) => setAssignArea(e.target.checked)}
                className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <MapPin className="w-3.5 h-3.5 text-teal-600" />
              <span className="text-xs font-semibold text-slate-800">Set Personal Google Maps Area (1 km geofence)</span>
            </label>

            {assignArea && (
              <div className="pt-1">
                <GoogleMapLocationPicker
                  value={personalArea}
                  onChange={setPersonalArea}
                  onClear={() => setPersonalArea({
                    locationName: '',
                    mapUrl: '',
                    latitude: null,
                    longitude: null,
                    radiusMeters: DEFAULT_GEOFENCE_RADIUS_METERS
                  })}
                  showClear={personalArea.latitude !== null}
                />
              </div>
            )}
          </div>

          {/* Biometric Status Summary Box */}
          <div className="pt-2">
            <div className={`p-3 rounded-2xl border flex items-center justify-between text-xs ${
              faceCaptured 
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-semibold' 
                : scanActive
                  ? 'bg-teal-50 border-teal-200 text-teal-800 font-semibold'
                  : 'bg-amber-50 border-amber-200 text-amber-800 font-medium'
            }`}>
              <div className="flex items-center gap-2">
                {faceCaptured ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Camera className="w-4 h-4 text-amber-600" />}
                <span>
                  {faceCaptured
                    ? 'Face Biometric Captured'
                    : scanActive
                      ? 'Camera Scanning Active...'
                      : 'Enter Details First, Then Scan Face'}
                </span>
              </div>
              {faceCaptured && (
                <span className="text-[10px] font-mono bg-emerald-200/60 px-2 py-0.5 rounded-md">
                  128-D Vector Ready
                </span>
              )}
            </div>
          </div>

          {!faceCaptured ? (
            <div className="space-y-2">
              {!scanActive ? (
                <button
                  type="button"
                  onClick={handleStartScan}
                  disabled={!isDetailsComplete}
                  className="w-full py-3 px-4 rounded-2xl bg-teal-600 hover:bg-teal-500 active:scale-95 text-white font-bold text-xs sm:text-sm shadow-lg shadow-teal-600/25 flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:pointer-events-none"
                >
                  <Camera className="w-4 h-4" />
                  <span>Start Face Scan</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setScanActive(false)}
                  className="w-full py-3 px-4 rounded-2xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition"
                >
                  <span>Stop Camera</span>
                </button>
              )}
              {!isDetailsComplete && (
                <p className="text-[11px] text-slate-400 text-center">
                  Fill in Employee ID, Full Name, Department, and Designation to enable scanning.
                </p>
              )}
            </div>
          ) : (
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-2xl bg-teal-600 hover:bg-teal-500 active:scale-95 text-white font-bold text-xs sm:text-sm shadow-lg shadow-teal-600/25 flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:pointer-events-none"
            >
              {loading ? (
                <span>Saving Employee Record...</span>
              ) : (
                <>
                  <UserCheck className="w-4 h-4" />
                  <span>Save & Complete Registration</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Right Column: Camera & Biometric Verification (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <FaceCamera
            mode="registration"
            enabled={scanActive && !faceCaptured}
            onFaceDetected={handleFaceDetected}
            disabledTitle={faceCaptured ? 'Face Biometric Captured' : 'Ready for Face Scan'}
            disabledMessage={
              faceCaptured
                ? 'Facial signature captured. Review the preview below and click "Save & Complete Registration".'
                : 'Fill in the employee details on the left (email is optional), then click "Start Face Scan".'
            }
          />

          {/* Captured Snapshot Preview */}
          {capturedSnapshot && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white rounded-3xl p-4 border border-slate-200 shadow-sm flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <img
                  src={capturedSnapshot}
                  alt="Face preview"
                  className="w-14 h-14 rounded-2xl object-cover border-2 border-teal-500 shadow-sm"
                />
                <div>
                  <h4 className="font-bold text-slate-800 text-xs">Biometric Facial Signature Generated</h4>
                  <p className="text-[11px] text-slate-500">Lighting Quality: {capturedQuality?.lightingScore || 85}% • Centered</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setFaceCaptured(false);
                  setCapturedDescriptor(null);
                  setCapturedSnapshot(null);
                  setScanActive(true);
                }}
                className="text-xs text-rose-600 hover:text-rose-700 font-semibold px-3 py-1.5 rounded-xl hover:bg-rose-50 transition"
              >
                Retake Face
              </button>
            </motion.div>
          )}
        </div>
      </form>
    </div>
  );
}
