import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  ScanFace, 
  Clock, 
  LogOut, 
  User, 
  ShieldCheck, 
  Menu, 
  X,
  Maximize2,
  Minimize2,
  Sparkles
} from 'lucide-react';

export default function Navbar({ activePage, setActivePage, sidebarOpen, setSidebarOpen }) {
  const { admin, logout } = useAuth();
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
        setIsFullscreen(false);
      }
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 lg:px-8 py-3 transition-all">
      <div className="flex items-center justify-between">
        {/* Left: Mobile hamburger & branding */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="lg:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition"
            aria-label="Toggle Navigation"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <div className="flex items-center gap-2.5 cursor-pointer" onClick={() => setActivePage('dashboard')}>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-teal-600 to-emerald-400 flex items-center justify-center text-white shadow-md shadow-teal-500/20">
              <ScanFace className="w-6 h-6 animate-pulse-slow" />
            </div>
            <div>
              <div className="font-bold text-slate-900 text-lg leading-tight flex items-center gap-1.5">
                <span>FaceTrack</span>
                <span className="text-[10px] font-semibold uppercase tracking-wider bg-teal-100 text-teal-800 px-1.5 py-0.5 rounded-md">Pro</span>
              </div>
              <p className="text-xs text-slate-500 hidden sm:block">Facial Biometric Attendance Management</p>
            </div>
          </div>
        </div>

        {/* Center: Live clock */}
        <div className="hidden md:flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-100/80 border border-slate-200 text-slate-700 text-xs font-mono font-medium shadow-inner">
          <Clock className="w-3.5 h-3.5 text-teal-600 animate-spin-slow" />
          <span>
            {currentTime.toLocaleTimeString('en-US', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
          </span>
          <span className="text-slate-400">|</span>
          <span className="text-slate-600">
            {currentTime.toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
          </span>
        </div>

        {/* Right: Kiosk Mode shortcut & user profile */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setActivePage('attendance-kiosk')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 active:scale-95 text-white text-xs font-semibold shadow-sm shadow-teal-600/30 transition"
          >
            <ScanFace className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Kiosk Mode</span>
          </button>

          <button
            onClick={toggleFullscreen}
            className="hidden sm:flex p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Kiosk'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {admin && (
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-slate-800 text-teal-300 flex items-center justify-center font-semibold text-xs shadow-sm">
                {admin.name ? admin.name.charAt(0).toUpperCase() : 'A'}
              </div>
              <div className="hidden lg:block text-left text-xs">
                <p className="font-semibold text-slate-800 leading-none">{admin.name}</p>
                <span className="text-[10px] text-emerald-600 font-medium flex items-center gap-1">
                  <ShieldCheck className="w-2.5 h-2.5" /> Administrator
                </span>
              </div>
              <button
                onClick={logout}
                className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition ml-1"
                title="Log Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
