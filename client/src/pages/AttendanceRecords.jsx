import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { formatDistance } from '../utils/location';
import { getTodayDateStringIST } from '../utils/time';
import Modal from '../components/Modal';
import { 
  CalendarCheck, 
  Search, 
  Filter, 
  Download, 
  Plus, 
  Edit3, 
  Trash2, 
  RefreshCw,
  Calendar,
  Building,
  CheckCircle2,
  Clock,
  AlertCircle,
  MapPin
} from 'lucide-react';

export default function AttendanceRecords() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [departments, setDepartments] = useState(['Engineering', 'Marketing', 'Sales', 'Human Resources', 'Finance', 'Design']);

  // Modals
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [usersList, setUsersList] = useState([]);

  // Manual Attendance Form State
  const [manualUserId, setManualUserId] = useState('');
  const [manualDate, setManualDate] = useState(getTodayDateStringIST());
  const [manualCheckIn, setManualCheckIn] = useState('09:30 AM');
  const [manualCheckOut, setManualCheckOut] = useState('06:30 PM');
  const [manualStatus, setManualStatus] = useState('Present');
  const [manualNotes, setManualNotes] = useState('Manual record added by Admin');

  // Edit Record Form State
  const [editCheckIn, setEditCheckIn] = useState('');
  const [editCheckOut, setEditCheckOut] = useState('');
  const [editStatus, setEditStatus] = useState('Present');
  const [editNotes, setEditNotes] = useState('');

  const fetchRecords = async () => {
    try {
      setLoading(true);
      const params = {};
      if (search) params.search = search;
      if (selectedDate) params.date = selectedDate;
      if (selectedDepartment !== 'All') params.department = selectedDepartment;
      if (selectedStatus !== 'All') params.status = selectedStatus;

      const res = await api.getAttendance(params);
      if (res.success) {
        setRecords(res.records || []);
        setTotalCount(res.pagination?.total || res.records.length);
      }
    } catch (err) {
      console.error('Error fetching records:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [selectedDate, selectedDepartment, selectedStatus]);

  // Initial load of users & settings
  useEffect(() => {
    async function loadMeta() {
      try {
        const [usersRes, settingsRes] = await Promise.all([
          api.getUsers(),
          api.getSettings()
        ]);
        if (usersRes.success) {
          setUsersList(usersRes.users || []);
          if (usersRes.users.length > 0) setManualUserId(usersRes.users[0].id);
        }
        if (settingsRes.success && settingsRes.settings.departments) {
          setDepartments(settingsRes.settings.departments);
        }
      } catch (e) {}
    }
    loadMeta();
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchRecords();
  };

  const handleExportCSV = () => {
    const params = new URLSearchParams();
    if (selectedDate) params.append('startDate', selectedDate);
    if (selectedDepartment !== 'All') params.append('department', selectedDepartment);
    window.open(`/api/reports/export?${params.toString()}`, '_blank');
  };

  const handleSaveManualAttendance = async (e) => {
    e.preventDefault();
    try {
      await api.createManualAttendance({
        userId: manualUserId,
        date: manualDate,
        checkIn: manualCheckIn,
        checkOut: manualCheckOut,
        status: manualStatus,
        notes: manualNotes
      });
      setIsManualModalOpen(false);
      fetchRecords();
    } catch (err) {
      alert(err.message || 'Failed to save manual record');
    }
  };

  const handleOpenEdit = (rec) => {
    setSelectedRecord(rec);
    setEditCheckIn(rec.check_in || '');
    setEditCheckOut(rec.check_out || '');
    setEditStatus(rec.status || 'Present');
    setEditNotes(rec.notes || '');
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!selectedRecord) return;
    try {
      await api.updateAttendance(selectedRecord.id, {
        checkIn: editCheckIn,
        checkOut: editCheckOut,
        status: editStatus,
        notes: editNotes
      });
      setIsEditModalOpen(false);
      fetchRecords();
    } catch (err) {
      alert(err.message || 'Failed to update record');
    }
  };

  const handleDeleteRecord = async (id) => {
    if (window.confirm('Are you sure you want to delete this attendance record?')) {
      try {
        await api.deleteAttendance(id);
        fetchRecords();
      } catch (err) {
        alert(err.message || 'Failed to delete record');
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
              <CalendarCheck className="w-5 h-5" />
            </span>
            <h2 className="text-xl font-bold text-slate-900">Attendance Records</h2>
          </div>
          <p className="text-xs text-slate-500">
            Search, filter, audit, and export employee facial check-in and check-out logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setIsManualModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Manual Entry</span>
          </button>

          <button
            onClick={handleExportCSV}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-2 transition"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Search */}
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, ID..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-500"
            />
          </form>

          {/* Date Picker */}
          <div className="relative">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-500"
            />
          </div>

          {/* Department Filter */}
          <div>
            <select
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-500"
            >
              <option value="All">All Departments</option>
              {departments.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-500"
            >
              <option value="All">All Statuses</option>
              <option value="Present">Present</option>
              <option value="Late">Late</option>
              <option value="Overtime">Overtime</option>
              <option value="Half-Day">Half-Day</option>
              <option value="Absent">Absent</option>
            </select>
          </div>
        </div>

        {/* Quick Reset Filters Pill */}
        {(selectedDate || selectedDepartment !== 'All' || selectedStatus !== 'All' || search) && (
          <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
            <span className="text-slate-500">Active filters applied</span>
            <button
              onClick={() => { setSelectedDate(''); setSelectedDepartment('All'); setSelectedStatus('All'); setSearch(''); }}
              className="text-teal-600 hover:underline font-semibold"
            >
              Reset Filters
            </button>
          </div>
        )}
      </div>

      {/* Records Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px] font-semibold">
              <tr>
                <th className="px-5 py-3.5">Employee ID</th>
                <th className="px-5 py-3.5">Employee Name</th>
                <th className="px-5 py-3.5">Department</th>
                <th className="px-5 py-3.5">Date</th>
                <th className="px-5 py-3.5">Check-In</th>
                <th className="px-5 py-3.5">Check-Out</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Location</th>
                <th className="px-5 py-3.5">Confidence</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.length === 0 ? (
                <tr>
                  <td colSpan="10" className="px-5 py-12 text-center text-slate-400">
                    {loading ? 'Loading attendance logs...' : 'No attendance records match your filters.'}
                  </td>
                </tr>
              ) : (
                records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/80 transition group">
                    <td className="px-5 py-3.5 font-mono font-semibold text-slate-700">
                      {rec.employee_id}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        {rec.profile_image ? (
                          <img src={rec.profile_image} alt="" className="w-7 h-7 rounded-full object-cover border border-slate-200" />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-slate-100 text-teal-700 font-bold flex items-center justify-center text-[10px]">
                            {rec.name.charAt(0)}
                          </div>
                        )}
                        <div>
                          <span className="font-semibold text-slate-900 block leading-tight">{rec.name}</span>
                          <span className="text-[10px] text-slate-400">{rec.designation}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{rec.department}</td>
                    <td className="px-5 py-3.5 font-mono text-slate-600">{rec.date}</td>
                    <td className="px-5 py-3.5 font-mono font-semibold text-slate-800">
                      {rec.check_in || '-'}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-slate-600">
                      <div>{rec.check_out || '-'}</div>
                      {rec.overtime_minutes > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-purple-700 font-bold">
                          +{Math.floor(rec.overtime_minutes / 60) > 0 ? `${Math.floor(rec.overtime_minutes / 60)}h ` : ''}{rec.overtime_minutes % 60}m OT
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`
                        px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1
                        ${rec.status === 'Overtime' ? 'bg-purple-100 text-purple-800 border border-purple-200' : ''}
                        ${rec.status === 'Present' ? 'bg-emerald-100 text-emerald-800' : ''}
                        ${rec.status === 'Late' ? 'bg-amber-100 text-amber-800' : ''}
                        ${rec.status === 'Half-Day' ? 'bg-indigo-100 text-indigo-800' : ''}
                        ${rec.status === 'Absent' ? 'bg-rose-100 text-rose-800' : ''}
                      `}>
                        {rec.status === 'Overtime' && <Clock className="w-3 h-3 text-purple-700" />}
                        {rec.status === 'Present' && <CheckCircle2 className="w-3 h-3" />}
                        {rec.status === 'Late' && <Clock className="w-3 h-3" />}
                        <span>{rec.status}</span>
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {rec.check_in_lat !== null && rec.check_in_lat !== undefined ? (
                        <div className="inline-flex items-center gap-1 text-[11px]" title={`${rec.check_in_lat}, ${rec.check_in_lng}`}>
                          <MapPin className={`w-3.5 h-3.5 shrink-0 ${rec.location_verified ? 'text-emerald-600' : 'text-teal-600'}`} />
                          <span>
                            {rec.location_distance_meters !== null && rec.location_distance_meters !== undefined
                              ? `${formatDistance(rec.location_distance_meters)} away`
                              : `${Number(rec.check_in_lat).toFixed(3)}, ${Number(rec.check_in_lng).toFixed(3)}`}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-teal-600 font-medium">
                      {rec.recognition_confidence ? `${(rec.recognition_confidence * 100).toFixed(0)}%` : 'Manual'}
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-1.5">
                      <button
                        onClick={() => handleOpenEdit(rec)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-slate-100 transition"
                        title="Edit Record"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteRecord(rec.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                        title="Delete Record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer info */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <span>Showing {records.length} of {totalCount} total records</span>
          <button onClick={fetchRecords} className="flex items-center gap-1 text-teal-600 hover:underline">
            <RefreshCw className="w-3 h-3" /> Refresh
          </button>
        </div>
      </div>

      {/* Modal: Manual Attendance Entry */}
      <Modal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
        title="Add Manual Attendance Entry"
        subtitle="Create an attendance record with administrator authority."
      >
        <form onSubmit={handleSaveManualAttendance} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Select Employee</label>
            <select
              value={manualUserId}
              onChange={(e) => setManualUserId(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium"
              required
            >
              {usersList.map(u => (
                <option key={u.id} value={u.id}>{u.name} ({u.employee_id}) - {u.department}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Status</label>
              <select
                value={manualStatus}
                onChange={(e) => setManualStatus(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium"
              >
                <option value="Present">Present</option>
                <option value="Late">Late</option>
              <option value="Overtime">Overtime</option>
                <option value="Half-Day">Half-Day</option>
                <option value="Absent">Absent</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Check-In Time</label>
              <input
                type="text"
                value={manualCheckIn}
                onChange={(e) => setManualCheckIn(e.target.value)}
                placeholder="09:30 AM"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Check-Out Time</label>
              <input
                type="text"
                value={manualCheckOut}
                onChange={(e) => setManualCheckOut(e.target.value)}
                placeholder="06:30 PM"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Notes / Reason</label>
            <input
              type="text"
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
              placeholder="e.g. Excused delay or biometric scanner maintenance"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsManualModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold shadow-sm"
            >
              Save Record
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Edit Attendance Record */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title="Edit Attendance Log"
        subtitle={selectedRecord ? `${selectedRecord.name} (${selectedRecord.employee_id}) on ${selectedRecord.date}` : ''}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Check-In Time</label>
              <input
                type="text"
                value={editCheckIn}
                onChange={(e) => setEditCheckIn(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Check-Out Time</label>
              <input
                type="text"
                value={editCheckOut}
                onChange={(e) => setEditCheckOut(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Attendance Status</label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value)}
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
            <label className="block font-semibold text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
            />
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
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold shadow-sm"
            >
              Update Record
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
