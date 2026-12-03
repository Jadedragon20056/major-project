import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { formatCoords } from '../utils/location';
import { getTodayDateStringIST, getCurrentMonthStringIST } from '../utils/time';
import { 
  FileBarChart, 
  Calendar, 
  Download, 
  Printer, 
  TrendingUp, 
  Users, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  FileSpreadsheet,
  IndianRupee,
  Plus,
  Trash2,
  MapPin
} from 'lucide-react';

export default function Reports() {
  const [reportType, setReportType] = useState('daily');
  const [selectedDate, setSelectedDate] = useState(getTodayDateStringIST());
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthStringIST());

  const [dailyData, setDailyData] = useState(null);
  const [monthlyData, setMonthlyData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [openPopover, setOpenPopover] = useState(null); // employee id whose late detail popover is open
  const [openAdvPopover, setOpenAdvPopover] = useState(null); // employee id for advances popover
  const [openLocPopover, setOpenLocPopover] = useState(null); // employee id for scan locations popover
  const [openOtPopover, setOpenOtPopover] = useState(null); // employee id for overtime breakdown popover
  const [advForm, setAdvForm] = useState({ amount: '', date: getTodayDateStringIST(), note: '' });
  const [advSubmitting, setAdvSubmitting] = useState(false);

  // Close popovers on outside click
  useEffect(() => {
    const handler = () => {
      setOpenPopover(null);
      setOpenAdvPopover(null);
      setOpenLocPopover(null);
      setOpenOtPopover(null);
    };
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, []);

  const handleAddAdvance = async (employeeId) => {
    if (!advForm.amount || isNaN(Number(advForm.amount)) || Number(advForm.amount) <= 0) {
      alert('Please enter a valid positive amount');
      return;
    }
    try {
      setAdvSubmitting(true);
      await api.addAdvance({
        user_id: employeeId,
        amount: Number(advForm.amount),
        date: advForm.date,
        note: advForm.note
      });
      setAdvForm({ amount: '', date: getTodayDateStringIST(), note: '' });
      await fetchMonthlyReport(); // refresh to show updated data
    } catch (e) {
      alert(e.message || 'Failed to add advance');
    } finally {
      setAdvSubmitting(false);
    }
  };

  const handleDeleteAdvance = async (advId) => {
    if (!window.confirm('Delete this advance entry?')) return;
    try {
      await api.deleteAdvance(advId);
      await fetchMonthlyReport();
    } catch (e) {
      alert(e.message || 'Failed to delete advance');
    }
  };

  const fetchDailyReport = async () => {
    try {
      setLoading(true);
      const res = await api.getDailyReport(selectedDate);
      if (res.success) {
        setDailyData(res);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchMonthlyReport = async () => {
    try {
      setLoading(true);
      const res = await api.getMonthlyReport(selectedMonth);
      if (res.success) {
        setMonthlyData(res);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (reportType === 'daily') {
      fetchDailyReport();
    } else {
      fetchMonthlyReport();
    }
  }, [reportType, selectedDate, selectedMonth]);

  const handleExportCSV = () => {
    if (reportType === 'daily') {
      window.open(`/api/reports/export?startDate=${selectedDate}&endDate=${selectedDate}`, '_blank');
    } else {
      window.open(`/api/reports/export?type=monthly&month=${selectedMonth}`, '_blank');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 rounded-lg bg-teal-50 text-teal-600">
              <FileBarChart className="w-5 h-5" />
            </span>
            <h2 className="text-xl font-bold text-slate-900">Attendance Reports & Exports</h2>
          </div>
          <p className="text-xs text-slate-500">
            Generate formal daily roster reports, monthly aggregated attendance sheets, and CSV downloads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleExportCSV}
            className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition"
          >
            <Download className="w-4 h-4" />
            <span>Download CSV</span>
          </button>

          <button
            onClick={handlePrint}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-2 transition"
          >
            <Printer className="w-4 h-4" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Report Type Selector & Controls (Hidden in print) */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4 print:hidden">
        {/* Toggle Daily vs Monthly */}
        <div className="flex bg-slate-100 p-1 rounded-2xl text-xs font-semibold w-full sm:w-auto">
          <button
            onClick={() => setReportType('daily')}
            className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl transition ${
              reportType === 'daily' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Daily Roster Report
          </button>
          <button
            onClick={() => setReportType('monthly')}
            className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl transition ${
              reportType === 'monthly' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Monthly Aggregate Report
          </button>
        </div>

        {/* Date / Month Picker */}
        <div className="flex items-center gap-3 w-full sm:w-auto">
          {reportType === 'daily' ? (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800"
            />
          ) : (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800"
            />
          )}
        </div>
      </div>

      {/* Report Document Content */}
      <div className="bg-white rounded-3xl p-6 lg:p-8 border border-slate-200/80 shadow-sm space-y-6">
        {/* Document Header for Print / Export */}
        <div className="border-b border-slate-200 pb-5 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {reportType === 'daily' ? `Daily Attendance Roster - ${selectedDate}` : `Monthly Attendance Summary - ${selectedMonth}`}
            </h3>
            <p className="text-xs text-slate-500">VisionCorp Technologies • Biometric Verification System</p>
          </div>
          <div className="text-right text-xs font-mono text-slate-500">
            Generated: {new Date().toLocaleDateString()}
          </div>
        </div>

        {/* DAILY REPORT CONTENT */}
        {reportType === 'daily' && dailyData && (
          <div className="space-y-6">
            {/* Daily Summary Stat Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Total Employees</span>
                <span className="text-xl font-extrabold text-slate-800">{dailyData.summary.total}</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
                <span className="text-[10px] text-emerald-600 uppercase font-bold block">Present</span>
                <span className="text-xl font-extrabold text-emerald-700">{dailyData.summary.present}</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-center">
                <span className="text-[10px] text-amber-600 uppercase font-bold block">Late</span>
                <span className="text-xl font-extrabold text-amber-700">{dailyData.summary.late}</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-200 text-center">
                <span className="text-[10px] text-purple-600 uppercase font-bold block">Overtime</span>
                <span className="text-xl font-extrabold text-purple-700">{dailyData.summary.overtime || 0}</span>
              </div>
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-center">
                <span className="text-[10px] text-rose-600 uppercase font-bold block">Absent</span>
                <span className="text-xl font-extrabold text-rose-700">{dailyData.summary.absent}</span>
              </div>
            </div>

            {/* Daily Table */}
            <div className="border border-slate-200 rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Employee Name</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Check-In</th>
                    <th className="px-4 py-3">Check-Out</th>
                    <th className="px-4 py-3">Overtime</th>
                    <th className="px-4 py-3">Area Coordinates</th>
                    <th className="px-4 py-3">Sign-In Location</th>
                    <th className="px-4 py-3">Sign-Out Location</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dailyData.records.map((r) => (
                    <tr key={r.user_id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-700">{r.employee_id}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{r.name}</td>
                      <td className="px-4 py-3 text-slate-600">{r.department}</td>
                      <td className="px-4 py-3 font-mono text-slate-700">{r.check_in}</td>
                      <td className="px-4 py-3 font-mono text-slate-700">{r.check_out}</td>
                      <td className="px-4 py-3">
                        {r.overtime_formatted && r.overtime_formatted !== '-' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 font-bold text-[11px] font-mono border border-purple-200">
                            <Clock className="w-3 h-3" />
                            +{r.overtime_formatted}
                          </span>
                        ) : (
                          <span className="text-slate-400 font-mono">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[11px]">
                        {r.target_latitude !== null && r.target_latitude !== undefined ? (
                          <div>
                            {r.target_location_name && <span className="font-semibold text-slate-700 block">{r.target_location_name}</span>}
                            <span className="font-mono text-slate-500">{formatCoords(r.target_latitude, r.target_longitude)}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Not set</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[11px]">
                        {r.check_in_lat !== null && r.check_in_lat !== undefined ? (
                          <div>
                            <span className="font-mono text-slate-700 block">{formatCoords(r.check_in_lat, r.check_in_lng)}</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-teal-700">
                              <MapPin className="w-3 h-3" />
                              {r.check_in_distance_meters !== null && r.check_in_distance_meters !== undefined
                                ? `${Math.round(r.check_in_distance_meters)} m away`
                                : 'GPS recorded'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[11px]">
                        {r.check_out_lat !== null && r.check_out_lat !== undefined ? (
                          <div>
                            <span className="font-mono text-slate-700 block">{formatCoords(r.check_out_lat, r.check_out_lng)}</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                              <MapPin className="w-3 h-3" />
                              {r.check_out_distance_meters !== null && r.check_out_distance_meters !== undefined
                                ? `${Math.round(r.check_out_distance_meters)} m away`
                                : 'GPS recorded'}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          r.attendance_status === 'Overtime' ? 'bg-purple-100 text-purple-800 border border-purple-200' :
                          r.attendance_status === 'Present' ? 'bg-emerald-100 text-emerald-800' :
                          r.attendance_status === 'Late' ? 'bg-amber-100 text-amber-800' :
                          r.attendance_status === 'Half-Day' ? 'bg-blue-100 text-blue-800' :
                          'bg-rose-100 text-rose-800'
                        }`}>
                          {r.attendance_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-teal-600 font-medium">
                        {r.confidence > 0 ? `${(r.confidence * 100).toFixed(0)}%` : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MONTHLY REPORT CONTENT */}
        {reportType === 'monthly' && monthlyData && (
          <div className="space-y-6">
            <div className="border border-slate-200 rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Employee Name</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Area Coordinates</th>
                    <th className="px-4 py-3">Scan Distance</th>
                    <th className="px-4 py-3">Working Days</th>
                    <th className="px-4 py-3">Present</th>
                    <th className="px-4 py-3">Late Days</th>
                    <th className="px-4 py-3">Late Hours</th>
                    <th className="px-4 py-3">Overtime Days</th>
                    <th className="px-4 py-3">Overtime Hours</th>
                    <th className="px-4 py-3">Absent</th>
                    <th className="px-4 py-3">Attendance %</th>
                    <th className="px-4 py-3">Advances</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthlyData.report.map((r) => (
                    <tr key={r.id} className={`hover:bg-slate-50 ${(openAdvPopover === r.id || openLocPopover === r.id) ? 'relative z-20' : ''}`}>
                      <td className="px-4 py-3 font-mono font-semibold text-slate-700">{r.employee_id}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{r.name}</td>
                      <td className="px-4 py-3 text-slate-600">{r.department}</td>
                      <td className="px-4 py-3 text-[11px]">
                        {r.assigned_latitude !== null && r.assigned_latitude !== undefined ? (
                          <div>
                            {r.assigned_area_name && <span className="font-semibold text-slate-700 block">{r.assigned_area_name}</span>}
                            <span className="font-mono text-slate-500">{formatCoords(r.assigned_latitude, r.assigned_longitude)}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Not set</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {r.location_scans && r.location_scans.length > 0 ? (
                          <div className="relative inline-block" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenLocPopover(openLocPopover === r.id ? null : r.id);
                                setOpenPopover(null);
                                setOpenAdvPopover(null);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 hover:bg-teal-100 text-teal-800 font-bold text-[11px] font-mono transition border border-teal-200"
                              title="Click to inspect daily scan coordinates and meters away"
                            >
                              <MapPin className="w-3 h-3" />
                              {r.avg_distance_meters !== null && r.avg_distance_meters !== undefined
                                ? `${r.avg_distance_meters} m avg`
                                : `${r.location_scans.length} scans`}
                            </button>

                            {openLocPopover === r.id && (
                              <div className="absolute z-50 left-0 top-7 w-80 bg-white border border-slate-200 rounded-2xl shadow-xl p-3 space-y-1.5 max-h-64 overflow-y-auto">
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Scan Locations — {r.name}</span>
                                </div>
                                {r.location_scans.map((scan, idx) => (
                                  <div key={idx} className="bg-slate-50 rounded-xl px-2.5 py-2 border border-slate-100 space-y-1 text-[11px]">
                                    <div className="font-mono font-bold text-slate-700">{scan.date}</div>
                                    {scan.check_in_lat !== null && (
                                      <div className="flex items-center justify-between text-slate-600">
                                        <span>In ({formatCoords(scan.check_in_lat, scan.check_in_lng, 4)})</span>
                                        <span className="font-mono font-bold text-teal-700">
                                          {scan.check_in_distance_meters !== null ? `${scan.check_in_distance_meters} m away` : 'GPS'}
                                        </span>
                                      </div>
                                    )}
                                    {scan.check_out_lat !== null && (
                                      <div className="flex items-center justify-between text-slate-600">
                                        <span>Out ({formatCoords(scan.check_out_lat, scan.check_out_lng, 4)})</span>
                                        <span className="font-mono font-bold text-amber-700">
                                          {scan.check_out_distance_meters !== null ? `${scan.check_out_distance_meters} m away` : 'GPS'}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono">{r.total_days}</td>
                      <td className="px-4 py-3 font-mono text-emerald-600 font-bold">{r.present_days}</td>
                      <td className="px-4 py-3">
                        {r.late_days > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px]">
                            <Clock className="w-3 h-3" />
                            {r.late_days} {r.late_days === 1 ? 'day' : 'days'}
                          </span>
                        ) : (
                          <span className="text-slate-400 font-mono">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {r.late_hours_formatted && r.late_hours_formatted !== '-' ? (
                          <div
                            className="relative inline-block"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              onClick={() => setOpenPopover(openPopover === r.id ? null : r.id)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-100 hover:bg-orange-200 text-orange-800 font-bold text-[11px] font-mono transition cursor-pointer border border-orange-200"
                              title="Click to see per-day breakdown"
                            >
                              <Clock className="w-3 h-3" />
                              {r.late_hours_formatted}
                            </button>

                            {/* Per-day breakdown popover */}
                            {openPopover === r.id && (
                              <div className="absolute z-50 left-0 top-7 w-64 bg-white border border-slate-200 rounded-2xl shadow-xl p-3 space-y-1.5">
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Late Day Breakdown</span>
                                  <span className="text-[10px] font-bold text-orange-600 bg-orange-50 px-1.5 py-0.5 rounded-lg">Total: {r.late_hours_formatted}</span>
                                </div>
                                {r.late_details && r.late_details.map((d, i) => (
                                  <div key={i} className="flex items-center justify-between bg-slate-50 rounded-xl px-2.5 py-1.5 border border-slate-100">
                                    <div>
                                      <span className="font-mono text-[11px] font-semibold text-slate-700">{d.date}</span>
                                      <span className="text-[10px] text-slate-400 ml-1.5">in: {d.check_in}</span>
                                    </div>
                                    <span className="font-mono font-bold text-[11px] text-orange-700 bg-orange-100 px-1.5 py-0.5 rounded-lg">
                                      +{d.formatted} late
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 font-mono">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {r.overtime_days > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 font-bold text-[11px]">
                            <Clock className="w-3 h-3" />
                            {r.overtime_days} {r.overtime_days === 1 ? 'day' : 'days'}
                          </span>
                        ) : (
                          <span className="text-slate-400 font-mono">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {r.overtime_hours_formatted && r.overtime_hours_formatted !== '-' ? (
                          <div
                            className="relative inline-block"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              onClick={() => {
                                setOpenOtPopover(openOtPopover === r.id ? null : r.id);
                                setOpenPopover(null);
                                setOpenAdvPopover(null);
                                setOpenLocPopover(null);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 hover:bg-purple-200 text-purple-800 font-bold text-[11px] font-mono transition cursor-pointer border border-purple-200"
                              title="Click to see per-day overtime breakdown"
                            >
                              <Clock className="w-3 h-3" />
                              {r.overtime_hours_formatted}
                            </button>

                            {/* Per-day overtime breakdown popover */}
                            {openOtPopover === r.id && (
                              <div className="absolute z-50 left-0 top-7 w-64 bg-white border border-slate-200 rounded-2xl shadow-xl p-3 space-y-1.5 max-h-60 overflow-y-auto">
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Overtime Day Breakdown</span>
                                  <span className="text-[10px] font-bold text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded-lg">Total: {r.overtime_hours_formatted}</span>
                                </div>
                                {r.overtime_details && r.overtime_details.map((d, i) => (
                                  <div key={i} className="flex items-center justify-between bg-slate-50 rounded-xl px-2.5 py-1.5 border border-slate-100">
                                    <div>
                                      <span className="font-mono text-[11px] font-semibold text-slate-700">{d.date}</span>
                                      <span className="text-[10px] text-slate-400 ml-1.5">out: {d.check_out}</span>
                                    </div>
                                    <span className="font-mono font-bold text-[11px] text-purple-700 bg-purple-100 px-1.5 py-0.5 rounded-lg">
                                      +{d.formatted} OT
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 font-mono">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-rose-600 font-bold">{r.absent_days}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-800">{r.attendance_percentage}%</span>
                          <div className="w-16 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div 
                              className="h-full bg-teal-500 rounded-full" 
                              style={{ width: `${r.attendance_percentage}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* ── Advances Column ── */}
                      <td className="px-4 py-3">
                        <div
                          className="relative inline-block"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() => {
                              setOpenAdvPopover(openAdvPopover === r.id ? null : r.id);
                              setOpenPopover(null);
                              setAdvForm({ amount: '', date: getTodayDateStringIST(), note: '' });
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[11px] font-mono transition border ${
                              r.advances_total > 0
                                ? 'bg-violet-100 hover:bg-violet-200 text-violet-800 border-violet-200'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-500 border-slate-200'
                            }`}
                            title="Click to manage advances"
                          >
                            <IndianRupee className="w-3 h-3" />
                            {r.advances_total > 0 ? r.advances_total.toLocaleString('en-IN') : 'Add'}
                          </button>

                          {/* Advances Popover */}
                          {openAdvPopover === r.id && (
                            <div className="absolute z-50 right-0 top-7 w-72 bg-white border border-slate-200 rounded-2xl shadow-xl p-3 space-y-2">
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Advances — {r.name}</span>
                                {r.advances_total > 0 && (
                                  <span className="text-[10px] font-bold text-violet-700 bg-violet-50 px-1.5 py-0.5 rounded-lg">
                                    Total: ₹{r.advances_total.toLocaleString('en-IN')}
                                  </span>
                                )}
                              </div>

                              {/* Existing advances list */}
                              {r.advances_details && r.advances_details.length > 0 ? (
                                <div className="space-y-1 max-h-36 overflow-y-auto">
                                  {r.advances_details.map((adv) => (
                                    <div key={adv.id} className="flex items-center justify-between bg-slate-50 rounded-xl px-2.5 py-1.5 border border-slate-100">
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5">
                                          <span className="font-mono font-bold text-[11px] text-violet-700">₹{adv.amount.toLocaleString('en-IN')}</span>
                                          <span className="text-[10px] text-slate-400 font-mono">{adv.date}</span>
                                        </div>
                                        {adv.note && <p className="text-[10px] text-slate-500 truncate mt-0.5">{adv.note}</p>}
                                      </div>
                                      <button
                                        onClick={() => handleDeleteAdvance(adv.id)}
                                        className="ml-2 p-1 rounded-lg text-rose-400 hover:bg-rose-50 hover:text-rose-600 transition flex-shrink-0"
                                        title="Delete advance"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-[11px] text-slate-400 text-center py-1">No advances recorded yet.</p>
                              )}

                              {/* Add new advance form */}
                              <div className="border-t border-slate-100 pt-2 space-y-1.5">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Add Advance</p>
                                <div className="flex gap-1.5">
                                  <div className="relative flex-1">
                                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 text-[11px] font-bold">₹</span>
                                    <input
                                      type="number"
                                      min="1"
                                      placeholder="Amount"
                                      value={advForm.amount}
                                      onChange={(e) => setAdvForm(f => ({ ...f, amount: e.target.value }))}
                                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-5 pr-2 py-1.5 text-[11px] font-mono font-semibold text-slate-800 focus:outline-none focus:border-violet-400"
                                    />
                                  </div>
                                  <input
                                    type="date"
                                    value={advForm.date}
                                    onChange={(e) => setAdvForm(f => ({ ...f, date: e.target.value }))}
                                    className="bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5 text-[11px] font-mono text-slate-700 focus:outline-none focus:border-violet-400"
                                  />
                                </div>
                                <input
                                  type="text"
                                  placeholder="Note (optional)"
                                  value={advForm.note}
                                  onChange={(e) => setAdvForm(f => ({ ...f, note: e.target.value }))}
                                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-[11px] text-slate-700 focus:outline-none focus:border-violet-400"
                                />
                                <button
                                  onClick={() => handleAddAdvance(r.id)}
                                  disabled={advSubmitting}
                                  className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold text-[11px] transition disabled:opacity-60"
                                >
                                  <Plus className="w-3 h-3" />
                                  {advSubmitting ? 'Saving...' : 'Add Advance'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
