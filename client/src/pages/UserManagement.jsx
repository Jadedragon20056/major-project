import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { api } from '../services/api';
import Modal from '../components/Modal';
import FaceCamera from '../components/FaceCamera';
import CalendarView from '../components/CalendarView';
import EmployeeLoginsPanel from '../components/EmployeeLoginsPanel';
import GoogleMapLocationPicker from '../components/GoogleMapLocationPicker';
import { sounds } from '../services/soundEffects';
import { formatCoords, DEFAULT_GEOFENCE_RADIUS_METERS } from '../utils/location';
import { to12Hour, to24Hour, normalizeShiftTime, getTodayDateStringIST } from '../utils/time';
import { 
  Users, 
  Search, 
  UserPlus, 
  Edit3, 
  Trash2, 
  Camera, 
  History, 
  ShieldAlert, 
  CheckCircle2, 
  XCircle, 
  Sparkles,
  RefreshCw,
  Phone,
  Mail,
  Building,
  RotateCcw,
  KeyRound,
  Calendar,
  Save,
  MapPin,
  Clock
} from 'lucide-react';

export default function UserManagement({ setActivePage }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [departments, setDepartments] = useState([]);
  const [workingDays, setWorkingDays] = useState(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);

  // Modals
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [isReRegisterModalOpen, setIsReRegisterModalOpen] = useState(false);
  const [isLoginsModalOpen, setIsLoginsModalOpen] = useState(false);
  const [isAreaModalOpen, setIsAreaModalOpen] = useState(false);
  const [isTimingsModalOpen, setIsTimingsModalOpen] = useState(false);
  const [loginPrefillEmployee, setLoginPrefillEmployee] = useState(null);

  const [activeUser, setActiveUser] = useState(null);
  const [userHistoryData, setUserHistoryData] = useState(null);
  const [selectedDayEdit, setSelectedDayEdit] = useState(null);
  const [daySaving, setDaySaving] = useState(false);
  const [dayError, setDayError] = useState(null);

  // Timings modal state
  const [timingsTab, setTimingsTab] = useState('shift'); // 'shift' | 'attendance'
  const [timingShiftStart, setTimingShiftStart] = useState('09:30');
  const [timingShiftEnd, setTimingShiftEnd] = useState('18:30');
  const [timingLateThreshold, setTimingLateThreshold] = useState('09:45');
  const [timingSaving, setTimingSaving] = useState(false);
  const [timingMsg, setTimingMsg] = useState(null);
  const [timingError, setTimingError] = useState(null);

  // Attendance manual write/change state
  const [attDate, setAttDate] = useState(getTodayDateStringIST());
  const [attRecordId, setAttRecordId] = useState(null);
  const [attCheckIn, setAttCheckIn] = useState('');
  const [attCheckOut, setAttCheckOut] = useState('');
  const [attStatus, setAttStatus] = useState('Present');
  const [attNotes, setAttNotes] = useState('');
  const [attLoading, setAttLoading] = useState(false);

  // Personal area modal state
  const [areaLocation, setAreaLocation] = useState({
    locationName: '',
    mapUrl: '',
    latitude: null,
    longitude: null,
    radiusMeters: DEFAULT_GEOFENCE_RADIUS_METERS
  });
  const [areaSaving, setAreaSaving] = useState(false);
  const [areaError, setAreaError] = useState(null);

  // Edit form state
  const [editName, setEditName] = useState('');
  const [editEmployeeId, setEditEmployeeId] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editDesignation, setEditDesignation] = useState('');
  const [editStatus, setEditStatus] = useState('active');
  const [editShiftStart, setEditShiftStart] = useState('09:30');
  const [editShiftEnd, setEditShiftEnd] = useState('18:30');
  const [editLateThreshold, setEditLateThreshold] = useState('09:45');

  // Re-registration state
  const [reDescriptor, setReDescriptor] = useState(null);
  const [reSnapshot, setReSnapshot] = useState(null);
  const [reSaving, setReSaving] = useState(false);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const params = {};
      if (search) params.search = search;
      if (departmentFilter !== 'All') params.department = departmentFilter;

      const res = await api.getUsers(params);
      if (res.success) {
        setUsers(res.users || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [departmentFilter]);

  useEffect(() => {
    async function loadSettings() {
      try {
        const res = await api.getSettings();
        if (res.success && res.settings) {
          if (res.settings.departments) setDepartments(res.settings.departments);
          if (res.settings.working_days?.length) setWorkingDays(res.settings.working_days);
        }
      } catch (e) {}
    }
    loadSettings();
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchUsers();
  };

  // Open Personal Area Modal
  const handleOpenAreaModal = (user) => {
    setActiveUser(user);
    const hasCoords = user.work_latitude !== null && user.work_latitude !== undefined
      && user.work_longitude !== null && user.work_longitude !== undefined;
    setAreaLocation({
      locationName: user.work_location_name || '',
      mapUrl: user.work_map_url || (hasCoords ? `https://www.google.com/maps?q=${user.work_latitude},${user.work_longitude}` : ''),
      latitude: hasCoords ? user.work_latitude : null,
      longitude: hasCoords ? user.work_longitude : null,
      radiusMeters: user.geofence_radius_meters || DEFAULT_GEOFENCE_RADIUS_METERS
    });
    setAreaError(null);
    setIsAreaModalOpen(true);
  };

  const handleSaveArea = async (e) => {
    e.preventDefault();
    if (!activeUser) return;
    if (areaLocation.latitude === null || areaLocation.longitude === null) {
      setAreaError('Please pin a Google Maps location or capture Current GPS before saving.');
      return;
    }
    try {
      setAreaSaving(true);
      setAreaError(null);
      await api.updateUser(activeUser.id, {
        work_location_name: areaLocation.locationName,
        work_latitude: Number(areaLocation.latitude),
        work_longitude: Number(areaLocation.longitude),
        work_map_url: areaLocation.mapUrl || null,
        geofence_radius_meters: Number(areaLocation.radiusMeters) || DEFAULT_GEOFENCE_RADIUS_METERS
      });
      sounds.playSuccess();
      setIsAreaModalOpen(false);
      fetchUsers();
    } catch (err) {
      setAreaError(err.message || 'Failed to save personal attendance area.');
      sounds.playError();
    } finally {
      setAreaSaving(false);
    }
  };

  const handleClearArea = async () => {
    if (!activeUser) return;
    try {
      setAreaSaving(true);
      setAreaError(null);
      await api.updateUser(activeUser.id, {
        work_location_name: null,
        work_latitude: null,
        work_longitude: null,
        work_map_url: null,
        geofence_radius_meters: DEFAULT_GEOFENCE_RADIUS_METERS
      });
      sounds.playSuccess();
      setIsAreaModalOpen(false);
      fetchUsers();
    } catch (err) {
      setAreaError(err.message || 'Failed to clear area.');
      sounds.playError();
    } finally {
      setAreaSaving(false);
    }
  };

  // Open Edit Modal (Card Settings)
  const handleOpenEdit = (user) => {
    setActiveUser(user);
    setEditName(user.name);
    setEditEmployeeId(user.employee_id);
    setEditEmail(user.email || '');
    setEditPhone(user.phone || '');
    setEditDepartment(user.department);
    setEditDesignation(user.designation);
    setEditStatus(user.status);
    setEditShiftStart(normalizeShiftTime(user.shift_start_time || '09:30', false));
    setEditShiftEnd(normalizeShiftTime(user.shift_end_time || '18:30', true));
    setEditLateThreshold(normalizeShiftTime(user.late_threshold_time || '09:45', false));
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!activeUser) return;
    try {
      await api.updateUser(activeUser.id, {
        name: editName,
        employee_id: editEmployeeId,
        email: editEmail,
        phone: editPhone,
        department: editDepartment,
        designation: editDesignation,
        status: editStatus,
        shift_start_time: normalizeShiftTime(editShiftStart, false),
        shift_end_time: normalizeShiftTime(editShiftEnd, true),
        late_threshold_time: normalizeShiftTime(editLateThreshold, false)
      });
      sounds.playSuccess();
      setIsEditModalOpen(false);
      fetchUsers();
    } catch (err) {
      sounds.playError();
      alert(err.message || 'Failed to update user');
    }
  };

  const loadAttendanceForDate = async (userId, targetUser, dateStr) => {
    try {
      setAttLoading(true);
      setTimingError(null);
      const res = await api.getUserAttendance(userId);
      if (res.success && Array.isArray(res.records)) {
        const existing = res.records.find(r => r.date === dateStr);
        if (existing) {
          setAttRecordId(existing.id);
          setAttCheckIn(existing.check_in || '');
          setAttCheckOut(existing.check_out || '');
          setAttStatus(existing.status || 'Present');
          setAttNotes(existing.notes || '');
        } else {
          setAttRecordId(null);
          const u = targetUser || activeUser;
          setAttCheckIn(to12Hour(u?.shift_start_time || '09:30'));
          setAttCheckOut(to12Hour(u?.shift_end_time || '18:30'));
          setAttStatus('Present');
          setAttNotes('');
        }
      }
    } catch (e) {
      console.error('Error fetching attendance for date:', e);
    } finally {
      setAttLoading(false);
    }
  };

  const handleOpenTimingsModal = async (user, initialTab = 'shift') => {
    setActiveUser(user);
    setTimingsTab(initialTab);
    setTimingShiftStart(normalizeShiftTime(user.shift_start_time || '09:30', false));
    setTimingShiftEnd(normalizeShiftTime(user.shift_end_time || '18:30', true));
    setTimingLateThreshold(normalizeShiftTime(user.late_threshold_time || '09:45', false));
    setTimingMsg(null);
    setTimingError(null);

    const todayStr = getTodayDateStringIST();
    setAttDate(todayStr);
    setIsTimingsModalOpen(true);
    await loadAttendanceForDate(user.id, user, todayStr);
  };

  const handleAttDateChange = async (newDate) => {
    setAttDate(newDate);
    setTimingMsg(null);
    if (activeUser) {
      await loadAttendanceForDate(activeUser.id, activeUser, newDate);
    }
  };

  const handleSaveShiftTimings = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!activeUser) return;
    try {
      setTimingSaving(true);
      setTimingError(null);
      setTimingMsg(null);
      await api.updateUser(activeUser.id, {
        shift_start_time: normalizeShiftTime(timingShiftStart, false),
        shift_end_time: normalizeShiftTime(timingShiftEnd, true),
        late_threshold_time: normalizeShiftTime(timingLateThreshold, false)
      });
      sounds.playSuccess();
      setTimingMsg('Scheduled shift timings saved successfully!');
      fetchUsers();
    } catch (err) {
      sounds.playError();
      setTimingError(err.message || 'Failed to update shift timings.');
    } finally {
      setTimingSaving(false);
    }
  };

  const handleSaveAttendanceTimings = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!activeUser) return;
    try {
      setTimingSaving(true);
      setTimingError(null);
      setTimingMsg(null);

      if (attRecordId) {
        await api.updateAttendance(attRecordId, {
          date: attDate,
          checkIn: attCheckIn ? attCheckIn.trim() : null,
          checkOut: attCheckOut ? attCheckOut.trim() : null,
          status: attStatus,
          notes: attNotes ? attNotes.trim() : 'Updated from employee card timings'
        });
        setTimingMsg(`Attendance record for ${attDate} updated successfully!`);
      } else {
        await api.createManualAttendance({
          userId: activeUser.id,
          date: attDate,
          checkIn: attCheckIn ? attCheckIn.trim() : '09:30 AM',
          checkOut: attCheckOut ? attCheckOut.trim() : null,
          status: attStatus || 'Present',
          notes: attNotes ? attNotes.trim() : 'Created from employee card timings'
        });
        setTimingMsg(`Attendance record for ${attDate} logged successfully!`);
      }
      sounds.playSuccess();
      await loadAttendanceForDate(activeUser.id, activeUser, attDate);
      fetchUsers();
    } catch (err) {
      sounds.playError();
      setTimingError(err.message || 'Failed to save attendance timings.');
    } finally {
      setTimingSaving(false);
    }
  };

  const handleDeleteAttendanceTiming = async () => {
    if (!attRecordId) return;
    if (!window.confirm(`Delete attendance record for ${activeUser?.name} on ${attDate}?`)) return;
    try {
      setTimingSaving(true);
      setTimingError(null);
      setTimingMsg(null);
      await api.deleteAttendance(attRecordId);
      sounds.playSuccess();
      setTimingMsg(`Attendance record for ${attDate} removed.`);
      await loadAttendanceForDate(activeUser.id, activeUser, attDate);
      fetchUsers();
    } catch (err) {
      sounds.playError();
      setTimingError(err.message || 'Failed to delete record.');
    } finally {
      setTimingSaving(false);
    }
  };

  // Open History Modal (PRD Section 12)
  const handleOpenHistory = async (user) => {
    setActiveUser(user);
    setIsHistoryModalOpen(true);
    setUserHistoryData(null);
    setSelectedDayEdit(null);
    setDayError(null);
    try {
      const res = await api.getUser(user.id);
      if (res.success) {
        setUserHistoryData(res);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCalendarDayClick = (statusInfo) => {
    if (!statusInfo) return;
    setDayError(null);
    if (statusInfo.record) {
      setSelectedDayEdit({
        recordId: statusInfo.record.id,
        originalDate: statusInfo.dateStr,
        date: statusInfo.dateStr,
        status: statusInfo.record.status || 'Present',
        checkIn: statusInfo.record.check_in || '09:30 AM',
        checkOut: statusInfo.record.check_out || '',
        notes: statusInfo.record.notes || ''
      });
    } else {
      setSelectedDayEdit({
        recordId: null,
        originalDate: statusInfo.dateStr,
        date: statusInfo.dateStr,
        status: 'Present',
        checkIn: '09:30 AM',
        checkOut: '06:30 PM',
        notes: 'Marked from employee attendance card'
      });
    }
  };

  const handleSaveDayPresence = async (e) => {
    e.preventDefault();
    if (!activeUser || !selectedDayEdit) return;
    try {
      setDaySaving(true);
      setDayError(null);
      if (selectedDayEdit.recordId) {
        await api.updateAttendance(selectedDayEdit.recordId, {
          date: selectedDayEdit.date,
          checkIn: selectedDayEdit.checkIn,
          checkOut: selectedDayEdit.checkOut,
          status: selectedDayEdit.status,
          notes: selectedDayEdit.notes
        });
      } else {
        await api.createManualAttendance({
          userId: activeUser.id,
          date: selectedDayEdit.date,
          checkIn: selectedDayEdit.checkIn,
          checkOut: selectedDayEdit.checkOut,
          status: selectedDayEdit.status,
          notes: selectedDayEdit.notes
        });
      }
      sounds.playSuccess();
      const refreshed = await api.getUser(activeUser.id);
      if (refreshed.success) {
        setUserHistoryData(refreshed);
      }
      setSelectedDayEdit(null);
      fetchUsers();
    } catch (err) {
      sounds.playError();
      setDayError(err.message || 'Failed to update presence date');
    } finally {
      setDaySaving(false);
    }
  };

  const handleDeleteDayPresence = async () => {
    if (!activeUser || !selectedDayEdit?.recordId) return;
    try {
      setDaySaving(true);
      setDayError(null);
      await api.deleteAttendance(selectedDayEdit.recordId);
      sounds.playSuccess();
      const refreshed = await api.getUser(activeUser.id);
      if (refreshed.success) {
        setUserHistoryData(refreshed);
      }
      setSelectedDayEdit(null);
      fetchUsers();
    } catch (err) {
      sounds.playError();
      setDayError(err.message || 'Failed to remove attendance record');
    } finally {
      setDaySaving(false);
    }
  };

  // Open Face Re-Registration Modal (PRD Section 14)
  const handleOpenReRegister = (user) => {
    setActiveUser(user);
    setReDescriptor(null);
    setReSnapshot(null);
    setIsReRegisterModalOpen(true);
  };

  const handleReRegisterFaceDetected = ({ descriptor, snapshot }) => {
    setReDescriptor(descriptor);
    setReSnapshot(snapshot);
    sounds.playSuccess();
  };

  const handleSaveNewFace = async () => {
    if (!activeUser || !reDescriptor) return;
    try {
      setReSaving(true);
      const res = await api.registerFace(activeUser.id, reDescriptor, reSnapshot);
      if (res.success) {
        sounds.playSuccess();
        alert(`Face biometric signature updated for ${activeUser.name}`);
        setIsReRegisterModalOpen(false);
        fetchUsers();
      }
    } catch (err) {
      alert(err.message || 'Failed to update face signature');
    } finally {
      setReSaving(false);
    }
  };

  const handleResetFaceOnly = async (user) => {
    if (window.confirm(`Are you sure you want to clear face biometrics for ${user.name}? They will need to re-register before checking in.`)) {
      try {
        await api.resetFace(user.id);
        fetchUsers();
      } catch (err) {
        alert(err.message || 'Failed to reset face data');
      }
    }
  };

  const handleToggleStatus = async (user) => {
    const nextStatus = user.status === 'active' ? 'inactive' : 'active';
    try {
      await api.toggleUserStatus(user.id, nextStatus);
      fetchUsers();
    } catch (err) {
      alert(err.message || 'Failed to toggle status');
    }
  };

  const handleDeleteUser = async (user) => {
    if (window.confirm(`Are you sure you want to delete employee ${user.name} (${user.employee_id})? This will permanently delete their face biometrics and attendance records.`)) {
      try {
        await api.deleteUser(user.id);
        fetchUsers();
      } catch (err) {
        alert(err.message || 'Failed to delete employee');
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 rounded-lg bg-teal-50 text-teal-600">
              <Users className="w-5 h-5" />
            </span>
            <h2 className="text-xl font-bold text-slate-900">Employee Directory</h2>
          </div>
          <p className="text-xs text-slate-500">
            Manage personnel, facial biometric enrollment status, and individual attendance history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => { setLoginPrefillEmployee(null); setIsLoginsModalOpen(true); }}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-2 transition"
          >
            <KeyRound className="w-4 h-4 text-teal-600" />
            <span>Employee Logins</span>
          </button>

          <button
            onClick={() => setActivePage('face-registration')}
            className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add & Register Employee</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <form onSubmit={handleSearchSubmit} className="relative w-full sm:max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by employee name, ID, email..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-500"
          />
        </form>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="w-full sm:w-auto bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-500"
          >
            <option value="All">All Departments</option>
            {departments.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Employee Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {users.length === 0 ? (
          <div className="col-span-full py-16 text-center text-slate-400 bg-white rounded-3xl border border-slate-200 text-xs">
            {loading ? 'Loading employees...' : 'No employees found.'}
          </div>
        ) : (
          users.map((user) => (
            <motion.div
              key={user.id}
              whileHover={{ y: -2 }}
              className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm flex flex-col justify-between space-y-4 hover:border-teal-200 transition"
            >
              {/* Header: Photo, Name, ID, Badges */}
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3">
                    {user.profile_image ? (
                      <img
                        src={user.profile_image}
                        alt={user.name}
                        className="w-12 h-12 rounded-2xl object-cover border-2 border-slate-100 shadow-sm"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-slate-800 to-slate-700 text-teal-400 font-extrabold flex items-center justify-center text-lg shadow-sm">
                        {user.name.charAt(0)}
                      </div>
                    )}
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm leading-tight">{user.name}</h4>
                      <span className="font-mono text-[11px] font-semibold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded">
                        {user.employee_id}
                      </span>
                    </div>
                  </div>

                  {/* Status pill */}
                  <button
                    onClick={() => handleToggleStatus(user)}
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full transition ${
                      user.status === 'active'
                        ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        : 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                    }`}
                    title="Click to toggle active/inactive"
                  >
                    {user.status}
                  </button>
                </div>

                {/* Details */}
                <div className="space-y-1.5 text-xs text-slate-600 bg-slate-50/70 p-3 rounded-2xl border border-slate-100">
                  <div className="flex items-center gap-2">
                    <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="font-medium text-slate-800">{user.department}</span>
                    <span className="text-slate-400">•</span>
                    <span className="text-slate-500 truncate">{user.designation}</span>
                  </div>
                  {user.email && (
                    <div className="flex items-center gap-2 truncate">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{user.email}</span>
                    </div>
                  )}
                  {user.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{user.phone}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenAreaModal(user)}
                    className={`w-full mt-1.5 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-left transition ${
                      user.work_latitude !== null && user.work_latitude !== undefined
                        ? 'bg-teal-50/80 border-teal-200 text-teal-900 hover:bg-teal-100/70'
                        : 'bg-amber-50/80 border-amber-200 text-amber-800 hover:bg-amber-100/70'
                    }`}
                    title="Click to configure this employee's personal 1 km attendance area"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate font-semibold text-[11px]">
                        {user.work_latitude !== null && user.work_latitude !== undefined
                          ? `${user.work_location_name || 'Personal Area'} (${formatCoords(user.work_latitude, user.work_longitude, 4)})`
                          : 'Set Personal Area (1 km)'}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono shrink-0 opacity-75">
                      {user.work_latitude !== null && user.work_latitude !== undefined
                        ? `${Math.round(user.geofence_radius_meters || DEFAULT_GEOFENCE_RADIUS_METERS)}m`
                        : 'Edit'}
                    </span>
                  </button>

                  {/* Shift Timings Badge / Quick Link */}
                  <div
                    onClick={() => handleOpenTimingsModal(user, 'shift')}
                    className="w-full mt-1.5 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border bg-slate-100/80 border-slate-200 text-slate-800 hover:bg-teal-50 hover:border-teal-200 cursor-pointer transition"
                    title="Click to view or edit this employee's check-in & check-out timings"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Clock className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span className="truncate font-semibold text-[11px]">
                        Timings: {to12Hour(user.shift_start_time || '09:30')} – {to12Hour(user.shift_end_time || '18:30')}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-amber-700 font-semibold shrink-0" title={`Late threshold: ${to12Hour(user.late_threshold_time || '09:45')}`}>
                      Late &gt; {to12Hour(user.late_threshold_time || '09:45')}
                    </span>
                  </div>
                </div>

                {/* Biometric Status Pill */}
                <div className="mt-3 flex items-center justify-between">
                  {user.face_registered ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-100">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Biometrics Enrolled</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-xl border border-amber-100">
                      <Camera className="w-3.5 h-3.5 text-amber-600" />
                      <span>Pending Face Scan</span>
                    </span>
                  )}

                  <span className="text-[11px] text-slate-400">
                    {user.total_attendance_marked || 0} check-ins
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-1.5 text-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleOpenHistory(user)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold flex items-center gap-1.5 transition"
                    title="View Attendance History"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>History</span>
                  </button>

                  <button
                    onClick={() => handleOpenTimingsModal(user, 'shift')}
                    className="px-2.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-700 font-semibold flex items-center gap-1.5 transition"
                    title="Write or change employee check-in and check-out timings"
                  >
                    <Clock className="w-3.5 h-3.5 text-teal-600" />
                    <span>Timings</span>
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleOpenAreaModal(user)}
                    className={`p-1.5 rounded-xl transition ${
                      user.work_latitude !== null && user.work_latitude !== undefined
                        ? 'text-teal-600 bg-teal-50 hover:bg-teal-100'
                        : 'text-amber-600 hover:bg-amber-50'
                    }`}
                    title="Set Personal Attendance Area (1 km geofence)"
                  >
                    <MapPin className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => { setLoginPrefillEmployee(user); setIsLoginsModalOpen(true); }}
                    className="p-1.5 rounded-xl text-indigo-600 hover:bg-indigo-50 transition"
                    title="Create / Manage Employee Login"
                  >
                    <KeyRound className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => handleOpenReRegister(user)}
                    className="p-1.5 rounded-xl text-teal-600 hover:bg-teal-50 transition"
                    title="Re-register / Reset Face Biometrics (PRD Section 14)"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => handleOpenEdit(user)}
                    className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 transition"
                    title="Edit Information"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => handleDeleteUser(user)}
                    className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-50 transition"
                    title="Delete Employee"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          ))
        )}
      </div>

      {/* Modal: Edit Employee Details */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title="Edit Employee Information"
        subtitle={activeUser ? `Editing profile for ${activeUser.name} (${activeUser.employee_id})` : ''}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Employee ID</label>
              <input
                type="text"
                value={editEmployeeId}
                onChange={(e) => setEditEmployeeId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Work Email <span className="text-slate-400 font-normal">(Optional)</span></label>
              <input
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                placeholder="Optional"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Phone</label>
              <input
                type="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Department</label>
              <select
                value={editDepartment}
                onChange={(e) => setEditDepartment(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
              >
                {departments.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Designation</label>
              <input
                type="text"
                value={editDesignation}
                onChange={(e) => setEditDesignation(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                required
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Account Status</label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          {/* Shift & Work Schedule Timings */}
          <div className="pt-3 border-t border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-slate-800 font-bold text-xs">
                <Clock className="w-4 h-4 text-teal-600" />
                <span>Employee Check-In & Check-Out Timings</span>
              </div>
              <span className="text-[10px] text-teal-700 font-mono bg-teal-50 px-2 py-0.5 rounded-full border border-teal-100">
                {to12Hour(editShiftStart)} – {to12Hour(editShiftEnd)}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mb-3">
              Configure daily scheduled check-in time, check-out time, and late threshold for this employee.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Check-In Time
                </label>
                <input
                  type="time"
                  value={editShiftStart}
                  onChange={(e) => setEditShiftStart(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-xs"
                  required
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  {to12Hour(editShiftStart)}
                </span>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Check-Out Time
                </label>
                <input
                  type="time"
                  value={editShiftEnd}
                  onChange={(e) => setEditShiftEnd(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-xs"
                  required
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  {to12Hour(editShiftEnd)}
                </span>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Late Threshold
                </label>
                <input
                  type="time"
                  value={editLateThreshold}
                  onChange={(e) => setEditLateThreshold(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-xs"
                  required
                />
                <span className="text-[10px] text-amber-600 font-semibold mt-1 block">
                  Late &gt; {to12Hour(editLateThreshold)}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Employee Attendance History (PRD Section 12) */}
      <Modal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        title={activeUser ? `${activeUser.name}'s Attendance History` : 'Attendance History'}
        subtitle={activeUser ? `${activeUser.employee_id} • ${activeUser.department} • ${activeUser.designation}` : ''}
        maxWidth="max-w-3xl"
      >
        {userHistoryData ? (
          <div className="space-y-6 text-xs">
            {/* Summary Cards (PRD Section 12) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Present</span>
                <span className="text-xl font-extrabold text-emerald-600">{userHistoryData.summary.present}</span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Late</span>
                <span className="text-xl font-extrabold text-amber-600">{userHistoryData.summary.late}</span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Absent</span>
                <span className="text-xl font-extrabold text-rose-600">{userHistoryData.summary.absent}</span>
              </div>
              <div className="p-3 rounded-2xl bg-teal-50 border border-teal-200 text-center">
                <span className="text-[10px] text-teal-600 uppercase font-bold block">Attendance</span>
                <span className="text-xl font-extrabold text-teal-700">{userHistoryData.summary.attendancePercentage}%</span>
              </div>
            </div>

            {/* Calendar View Component */}
            <CalendarView
              records={userHistoryData.records || []}
              workingDays={workingDays}
              onDayClick={handleCalendarDayClick}
              selectedDate={selectedDayEdit?.originalDate}
            />

            {/* Inline Presence / Date Editor Panel */}
            {selectedDayEdit && (
              <form
                onSubmit={handleSaveDayPresence}
                className="p-4 rounded-2xl bg-slate-50 border border-teal-200 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-teal-600" />
                    <h4 className="font-bold text-slate-800 text-xs">
                      {selectedDayEdit.recordId
                        ? `Edit Presence (${selectedDayEdit.originalDate})`
                        : `Mark Presence for ${selectedDayEdit.originalDate}`}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setSelectedDayEdit(null); setDayError(null); }}
                    className="text-[11px] text-slate-500 hover:text-slate-700 font-semibold"
                  >
                    Close
                  </button>
                </div>

                {dayError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-medium">
                    {dayError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Date of Presence</label>
                    <input
                      type="date"
                      value={selectedDayEdit.date}
                      onChange={(e) => setSelectedDayEdit(prev => ({ ...prev, date: e.target.value }))}
                      className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-mono text-slate-800"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Status</label>
                    <select
                      value={selectedDayEdit.status}
                      onChange={(e) => setSelectedDayEdit(prev => ({ ...prev, status: e.target.value }))}
                      className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-medium text-slate-800"
                    >
                      <option value="Present">Present</option>
                      <option value="Late">Late</option>
                      <option value="Half-Day">Half-Day</option>
                      <option value="Absent">Absent</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Check-In</label>
                    <input
                      type="text"
                      value={selectedDayEdit.checkIn}
                      onChange={(e) => setSelectedDayEdit(prev => ({ ...prev, checkIn: e.target.value }))}
                      placeholder="09:30 AM"
                      className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-mono text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Check-Out</label>
                    <input
                      type="text"
                      value={selectedDayEdit.checkOut}
                      onChange={(e) => setSelectedDayEdit(prev => ({ ...prev, checkOut: e.target.value }))}
                      placeholder="06:30 PM"
                      className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 font-mono text-slate-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Notes</label>
                  <input
                    type="text"
                    value={selectedDayEdit.notes}
                    onChange={(e) => setSelectedDayEdit(prev => ({ ...prev, notes: e.target.value }))}
                    placeholder="Optional note..."
                    className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-slate-800"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {selectedDayEdit.recordId ? (
                    <button
                      type="button"
                      onClick={handleDeleteDayPresence}
                      disabled={daySaving}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold flex items-center gap-1 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear / Mark Absent</span>
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">Creates attendance entry for the selected date</span>
                  )}

                  <button
                    type="submit"
                    disabled={daySaving}
                    className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 shadow-sm transition disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{daySaving ? 'Saving...' : 'Save Presence'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Recent Check-Ins Table */}
            <div>
              <h4 className="font-bold text-slate-800 text-sm mb-2">Log Records</h4>
              <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-2xl overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-500 font-semibold border-b">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Check-In</th>
                      <th className="px-3 py-2">Check-Out</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Confidence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {userHistoryData.records.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="p-4 text-center text-slate-400">No attendance logged yet.</td>
                      </tr>
                    ) : (
                      userHistoryData.records.map(r => (
                        <tr key={r.id}>
                          <td className="px-3 py-2 font-mono">{r.date}</td>
                          <td className="px-3 py-2 font-mono font-semibold">{r.check_in || '-'}</td>
                          <td className="px-3 py-2 font-mono">{r.check_out || '-'}</td>
                          <td className="px-3 py-2 font-bold">{r.status}</td>
                          <td className="px-3 py-2 text-teal-600">
                            {r.recognition_confidence ? `${(r.recognition_confidence * 100).toFixed(0)}%` : '-'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-12 text-center text-slate-400 text-xs">
            Loading attendance records...
          </div>
        )}
      </Modal>

      {/* Modal: Face Re-Registration (PRD Section 14) */}
      <Modal
        isOpen={isReRegisterModalOpen}
        onClose={() => setIsReRegisterModalOpen(false)}
        title={activeUser ? `Face Re-Registration: ${activeUser.name}` : 'Face Re-Registration'}
        subtitle="Capture new facial biometric signature to overwrite old template."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4 text-xs">
          <FaceCamera
            mode="registration"
            onFaceDetected={handleReRegisterFaceDetected}
          />

          {reSnapshot && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img src={reSnapshot} alt="New face" className="w-12 h-12 rounded-xl object-cover border-2 border-emerald-400" />
                <div>
                  <h5 className="font-bold text-slate-800">New Facial Biometrics Captured</h5>
                  <p className="text-slate-500 text-[11px]">128-dimensional vector computed and ready to save.</p>
                </div>
              </div>
              <button
                onClick={handleSaveNewFace}
                disabled={reSaving}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold transition"
              >
                {reSaving ? 'Updating...' : 'Save New Face'}
              </button>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={() => handleResetFaceOnly(activeUser)}
              className="text-rose-600 hover:underline font-semibold"
            >
              Clear Old Face Data
            </button>
            <button
              type="button"
              onClick={() => setIsReRegisterModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Set Personal Attendance Area */}
      <Modal
        isOpen={isAreaModalOpen}
        onClose={() => setIsAreaModalOpen(false)}
        title={activeUser ? `Personal Google Maps Area: ${activeUser.name}` : 'Set Personal Area'}
        subtitle={activeUser ? `${activeUser.employee_id} • Allowed attendance within ${areaLocation.radiusMeters || 1000} m radius` : ''}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveArea} className="space-y-4 text-xs">
          {areaError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800">
              {areaError}
            </div>
          )}

          <p className="text-slate-500">
            Provide a Google Maps location for this employee. Scanning will be blocked if they are more than <strong>{areaLocation.radiusMeters || 1000} m</strong> away.
          </p>

          <GoogleMapLocationPicker
            value={areaLocation}
            onChange={setAreaLocation}
            onClear={handleClearArea}
            clearLabel="Remove Personal Area"
            showClear={activeUser?.work_latitude !== null && activeUser?.work_latitude !== undefined}
          />

          <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAreaModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={areaSaving}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold"
            >
              {areaSaving ? 'Saving...' : 'Save Personal Area'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Manage Employee Logins */}
      <Modal
        isOpen={isLoginsModalOpen}
        onClose={() => { setIsLoginsModalOpen(false); setLoginPrefillEmployee(null); }}
        title="Manage Employee Logins"
        subtitle="Create and manage login credentials for employees to sign in to the attendance scanner."
        maxWidth="max-w-2xl"
      >
        <EmployeeLoginsPanel employees={users} prefillEmployee={loginPrefillEmployee} />
      </Modal>

      {/* Modal: Employee Check-In & Check-Out Timings */}
      <Modal
        isOpen={isTimingsModalOpen}
        onClose={() => setIsTimingsModalOpen(false)}
        title={activeUser ? `${activeUser.name}'s Timings & Attendance` : 'Employee Timings'}
        subtitle={activeUser ? `${activeUser.employee_id} • ${activeUser.department} • ${activeUser.designation}` : ''}
        maxWidth="max-w-xl"
      >
        <div className="space-y-4 text-xs">
          {/* Tabs */}
          <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-2xl">
            <button
              type="button"
              onClick={() => { setTimingsTab('shift'); setTimingMsg(null); setTimingError(null); }}
              className={`flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition ${
                timingsTab === 'shift'
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Shift Schedule Timings</span>
            </button>
            <button
              type="button"
              onClick={() => { setTimingsTab('attendance'); setTimingMsg(null); setTimingError(null); }}
              className={`flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition ${
                timingsTab === 'attendance'
                  ? 'bg-white text-teal-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Write / Change Attendance Record</span>
            </button>
          </div>

          {timingMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{timingMsg}</span>
            </div>
          )}

          {timingError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{timingError}</span>
            </div>
          )}

          {/* Tab 1: Scheduled Shift Timings */}
          {timingsTab === 'shift' && (
            <form onSubmit={handleSaveShiftTimings} className="space-y-4">
              <div className="p-3 rounded-2xl bg-teal-50/60 border border-teal-100">
                <p className="text-teal-900 text-[11px] leading-relaxed">
                  Configure the scheduled check-in time, check-out time, and late cutoff for <strong>{activeUser?.name}</strong>. Attendance records compare against these employee-specific shift hours.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Check-In Time</label>
                  <input
                    type="time"
                    value={timingShiftStart}
                    onChange={(e) => setTimingShiftStart(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-slate-800"
                    required
                  />
                  <span className="text-[11px] text-teal-700 font-semibold mt-1 block">
                    {to12Hour(timingShiftStart)}
                  </span>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Check-Out Time</label>
                  <input
                    type="time"
                    value={timingShiftEnd}
                    onChange={(e) => setTimingShiftEnd(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-slate-800"
                    required
                  />
                  <span className="text-[11px] text-teal-700 font-semibold mt-1 block">
                    {to12Hour(timingShiftEnd)}
                  </span>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Late Threshold</label>
                  <input
                    type="time"
                    value={timingLateThreshold}
                    onChange={(e) => setTimingLateThreshold(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-slate-800"
                    required
                  />
                  <span className="text-[11px] text-amber-600 font-semibold mt-1 block">
                    Late &gt; {to12Hour(timingLateThreshold)}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsTimingsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={timingSaving}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold transition"
                >
                  {timingSaving ? 'Saving...' : 'Save Scheduled Timings'}
                </button>
              </div>
            </form>
          )}

          {/* Tab 2: Write / Change Attendance Record */}
          {timingsTab === 'attendance' && (
            <form onSubmit={handleSaveAttendanceTimings} className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <div>
                  <label className="block font-bold text-slate-800 text-[11px] mb-0.5">Select Date</label>
                  <p className="text-[10px] text-slate-500">Pick date to view, write, or change attendance timings</p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={attDate}
                    onChange={(e) => handleAttDateChange(e.target.value)}
                    className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 font-mono text-slate-800 text-xs font-semibold focus:outline-none focus:border-teal-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => handleAttDateChange(getTodayDateStringIST())}
                    className="px-2.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-700 font-semibold text-[11px] transition"
                  >
                    Today
                  </button>
                </div>
              </div>

              {/* Status pill for existing record */}
              <div className="flex items-center justify-between px-3 py-2 bg-slate-50/80 rounded-xl border border-slate-100 text-[11px]">
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${attRecordId ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                  <span className="font-semibold text-slate-700">
                    {attLoading ? 'Checking records...' : attRecordId ? 'Existing Record Found (Editing mode)' : 'No Record for this Date (New entry mode)'}
                  </span>
                </div>
                {attRecordId && (
                  <span className="text-[10px] font-mono text-slate-400">Record #{attRecordId}</span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Check In */}
                <div className="p-3 rounded-2xl bg-white border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-800 text-xs">Check-In Time</label>
                    <span className="text-[10px] font-mono text-teal-700 font-semibold">
                      {attCheckIn ? to12Hour(attCheckIn) : 'Not set'}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={attCheckIn}
                    onChange={(e) => setAttCheckIn(e.target.value)}
                    placeholder="09:30 AM"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-xs"
                  />
                  <div className="flex items-center gap-1.5 pt-1">
                    <input
                      type="time"
                      value={to24Hour(attCheckIn)}
                      onChange={(e) => setAttCheckIn(to12Hour(e.target.value))}
                      className="bg-slate-100 border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setAttCheckIn(to12Hour(activeUser?.shift_start_time || '09:30'))}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-semibold"
                    >
                      Shift Default
                    </button>
                  </div>
                </div>

                {/* Check Out */}
                <div className="p-3 rounded-2xl bg-white border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-800 text-xs">Check-Out Time</label>
                    <span className="text-[10px] font-mono text-teal-700 font-semibold">
                      {attCheckOut ? to12Hour(attCheckOut) : 'Not set'}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={attCheckOut}
                    onChange={(e) => setAttCheckOut(e.target.value)}
                    placeholder="06:30 PM"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono text-xs"
                  />
                  <div className="flex items-center gap-1.5 pt-1">
                    <input
                      type="time"
                      value={to24Hour(attCheckOut)}
                      onChange={(e) => setAttCheckOut(to12Hour(e.target.value))}
                      className="bg-slate-100 border border-slate-200 rounded-lg px-2 py-1 text-[11px] font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setAttCheckOut(to12Hour(activeUser?.shift_end_time || '18:30'))}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-semibold"
                    >
                      Shift Default
                    </button>
                    {attCheckOut && (
                      <button
                        type="button"
                        onClick={() => setAttCheckOut('')}
                        className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[10px] font-semibold"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Attendance Status</label>
                  <select
                    value={attStatus}
                    onChange={(e) => setAttStatus(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium"
                  >
                    <option value="Present">Present</option>
                    <option value="Late">Late</option>
                    <option value="Overtime">Overtime</option>
                    <option value="Half-Day">Half-Day</option>
                    <option value="Absent">Absent</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Notes / Reason <span className="text-slate-400 font-normal">(Optional)</span></label>
                  <input
                    type="text"
                    value={attNotes}
                    onChange={(e) => setAttNotes(e.target.value)}
                    placeholder="e.g. Timings updated by admin"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                {attRecordId ? (
                  <button
                    type="button"
                    onClick={handleDeleteAttendanceTiming}
                    disabled={timingSaving}
                    className="text-rose-600 hover:text-rose-700 font-semibold text-[11px] hover:underline"
                  >
                    Delete Record
                  </button>
                ) : <span />}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsTimingsModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={timingSaving}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold transition"
                  >
                    {timingSaving ? 'Saving...' : attRecordId ? 'Update Attendance Timings' : 'Save Attendance Record'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </div>
  );
}
