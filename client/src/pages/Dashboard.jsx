import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { api } from '../services/api';
import StatCard from '../components/StatCard';
import { 
  Users, 
  CheckCircle2, 
  Clock, 
  AlertOctagon, 
  Percent, 
  ScanFace, 
  UserPlus, 
  FileDown, 
  ArrowUpRight,
  TrendingUp,
  Building2,
  Calendar
} from 'lucide-react';

export default function Dashboard({ setActivePage }) {
  const [stats, setStats] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [trend, setTrend] = useState([]);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [statsRes, recentRes] = await Promise.all([
        api.getDashboardStats(),
        api.getRecentAttendance()
      ]);

      if (statsRes.success) {
        setStats(statsRes.stats);
        setDepartments(statsRes.departmentBreakdown || []);
        setTrend(statsRes.trend || []);
      }
      if (recentRes.success) {
        setRecent(recentRes.recent || []);
      }
    } catch (err) {
      console.error('Error fetching dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
    const interval = setInterval(fetchDashboardData, 15000); // auto-refresh every 15s
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-6">
      {/* Top Welcome & Quick Actions Bar */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 rounded-3xl p-6 lg:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-teal-500/10 blur-3xl pointer-events-none" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 text-xs font-semibold mb-3 border border-teal-500/30">
              <span className="w-2 h-2 rounded-full bg-teal-400 animate-ping" />
              <span>Real-Time Biometric Attendance</span>
            </div>
            <h1 className="text-2xl lg:text-3xl font-extrabold tracking-tight">
              Attendance Dashboard
            </h1>
            <p className="text-slate-400 text-xs sm:text-sm mt-1 max-w-xl leading-relaxed">
              Automated facial recognition check-in kiosk and employee attendance analytics overview.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setActivePage('attendance-kiosk')}
              className="px-5 py-3 rounded-2xl bg-teal-500 hover:bg-teal-400 active:scale-95 text-slate-950 font-bold text-xs sm:text-sm shadow-lg shadow-teal-500/25 flex items-center gap-2 transition"
            >
              <ScanFace className="w-4 h-4" />
              <span>Launch Kiosk</span>
            </button>

            <button
              onClick={() => setActivePage('face-registration')}
              className="px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/15 active:scale-95 text-white font-semibold text-xs sm:text-sm border border-white/10 flex items-center gap-2 transition backdrop-blur-md"
            >
              <UserPlus className="w-4 h-4 text-teal-300" />
              <span>Register Face</span>
            </button>

            <button
              onClick={() => setActivePage('reports')}
              className="px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/15 active:scale-95 text-white font-semibold text-xs sm:text-sm border border-white/10 flex items-center gap-2 transition backdrop-blur-md"
            >
              <FileDown className="w-4 h-4 text-slate-300" />
              <span>Reports</span>
            </button>
          </div>
        </div>
      </div>

      {/* 6 Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard
          title="Total Employees"
          value={stats ? stats.totalEmployees : '...'}
          subtitle="Registered staff"
          icon={Users}
          color="indigo"
        />
        <StatCard
          title="Present Today"
          value={stats ? stats.presentToday : '...'}
          subtitle="On-time arrivals"
          icon={CheckCircle2}
          color="emerald"
        />
        <StatCard
          title="Late Today"
          value={stats ? stats.lateToday : '...'}
          subtitle="After threshold"
          icon={Clock}
          color="amber"
        />
        <StatCard
          title="Overtime Today"
          value={stats ? (stats.overtimeToday ?? 0) : '...'}
          subtitle="Past shift end"
          icon={Clock}
          color="purple"
        />
        <StatCard
          title="Absent Today"
          value={stats ? stats.absentToday : '...'}
          subtitle="Pending check-in"
          icon={AlertOctagon}
          color="rose"
        />
        <StatCard
          title="Attendance Rate"
          value={stats ? `${stats.attendancePercentage}%` : '...'}
          subtitle="Daily turnout"
          icon={Percent}
          color="teal"
          trend="+5.2%"
        />
      </div>

      {/* Main Grid: Recent Activity Stream & Department Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Live Attendance Activity */}
        <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Today's Live Check-In Stream</h3>
                <p className="text-xs text-slate-500">Verified via browser facial recognition</p>
              </div>
              <button
                onClick={() => setActivePage('attendance-records')}
                className="text-xs font-semibold text-teal-600 hover:text-teal-700 flex items-center gap-1 group"
              >
                <span>View All Records</span>
                <ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </button>
            </div>

            {recent.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                <ScanFace className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                No attendance marked yet today. Open the Kiosk to scan employee faces.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recent.map((item) => (
                  <div key={item.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {item.profile_image ? (
                        <img 
                          src={item.profile_image} 
                          alt={item.name} 
                          className="w-10 h-10 rounded-full object-cover border border-slate-200" 
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-slate-100 text-teal-700 font-bold flex items-center justify-center text-sm border border-slate-200">
                          {item.name.charAt(0)}
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-slate-800 text-sm">{item.name}</h4>
                          <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                            {item.employee_id}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">{item.department}</p>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <span className={`
                          px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider
                          ${item.status === 'Overtime' ? 'bg-purple-100 text-purple-800 border border-purple-200' :
                            item.status === 'Present' ? 'bg-emerald-100 text-emerald-800' :
                            item.status === 'Late' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-800'}
                        `}>
                          {item.status}
                        </span>
                        <span className="font-mono text-xs font-semibold text-slate-700">{item.check_in}</span>
                      </div>
                      {item.recognition_confidence && (
                        <p className="text-[10px] text-teal-600 font-medium mt-0.5">
                          Match: {(item.recognition_confidence * 100).toFixed(0)}%
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Real-time polling active</span>
            <button 
              onClick={fetchDashboardData}
              className="text-teal-600 hover:underline font-medium"
            >
              Refresh Now
            </button>
          </div>
        </div>

        {/* Right 1 Col: Department Distribution */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Building2 className="w-5 h-5 text-teal-600" />
              <div>
                <h3 className="font-bold text-slate-900 text-base">Department Turnout</h3>
                <p className="text-xs text-slate-500">Presence by organizational unit</p>
              </div>
            </div>

            <div className="space-y-4">
              {departments.map((dept) => {
                const percentage = dept.total_employees > 0
                  ? Math.round((dept.present_count / dept.total_employees) * 100)
                  : 0;

                return (
                  <div key={dept.department} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">{dept.department}</span>
                      <span className="font-mono text-slate-500">
                        {dept.present_count} / {dept.total_employees} ({percentage}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-teal-500 rounded-full transition-all duration-500"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100">
            <button
              onClick={() => setActivePage('users')}
              className="w-full py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-xs transition"
            >
              Manage Employees
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
