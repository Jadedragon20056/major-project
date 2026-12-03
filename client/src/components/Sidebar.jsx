import React from 'react';
import { 
  LayoutDashboard, 
  ScanFace, 
  UserPlus, 
  CalendarCheck, 
  Users, 
  FileBarChart, 
  Settings, 
  LogOut,
  ChevronRight,
  ShieldAlert
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'attendance-kiosk', label: 'Mark Attendance', icon: ScanFace, highlight: true },
  { id: 'face-registration', label: 'Face Registration', icon: UserPlus },
  { id: 'attendance-records', label: 'Attendance Records', icon: CalendarCheck },
  { id: 'users', label: 'Employees / Users', icon: Users },
  { id: 'reports', label: 'Reports & Analytics', icon: FileBarChart },
  { id: 'settings', label: 'System Settings', icon: Settings },
];

export default function Sidebar({ activePage, setActivePage, sidebarOpen, setSidebarOpen }) {
  const { logout } = useAuth();

  const handleSelect = (id) => {
    setActivePage(id);
    if (window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  };

  return (
    <>
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div 
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-30 lg:hidden transition-opacity"
        />
      )}

      <aside className={`
        fixed top-0 bottom-0 left-0 z-40 w-64 bg-white border-r border-slate-200/90
        flex flex-col transition-transform duration-300 ease-in-out lg:translate-x-0
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        {/* Sidebar Header */}
        <div className="h-16 flex items-center px-6 border-b border-slate-100 gap-3">
          <div className="w-9 h-9 rounded-xl bg-teal-600 flex items-center justify-center text-white shadow-md shadow-teal-600/30">
            <ScanFace className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-slate-900 text-base tracking-tight">FaceTrack Pro</h1>
            <p className="text-[11px] text-teal-600 font-medium">Biometric Portal</p>
          </div>
        </div>

        {/* Navigation list */}
        <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-1">
          <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Main Navigation</p>
          
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;

            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                className={`
                  w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all group
                  ${isActive 
                    ? 'bg-teal-50 text-teal-700 shadow-sm font-semibold' 
                    : item.highlight
                      ? 'text-teal-600 hover:bg-teal-50/60'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                  }
                `}
              >
                <div className="flex items-center gap-3">
                  <span className={`
                    p-1.5 rounded-lg transition-colors
                    ${isActive 
                      ? 'bg-teal-600 text-white shadow-sm' 
                      : item.highlight
                        ? 'bg-teal-100 text-teal-700'
                        : 'text-slate-400 group-hover:text-slate-600 group-hover:bg-slate-200/50'
                    }
                  `}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <span>{item.label}</span>
                </div>
                {item.highlight && !isActive && (
                  <span className="w-2 h-2 rounded-full bg-teal-500 animate-ping"></span>
                )}
                {isActive && <ChevronRight className="w-4 h-4 text-teal-600" />}
              </button>
            );
          })}
        </div>

        {/* Status card / Privacy pill */}
        <div className="p-4 mx-3 mb-2 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Biometric Engine Online</span>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Local browser face embeddings. 128-dimensional vectors encrypted.
          </p>
        </div>

        {/* Sidebar Footer */}
        <div className="p-3 border-t border-slate-100">
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition"
          >
            <LogOut className="w-4 h-4 text-slate-400 group-hover:text-rose-600" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
