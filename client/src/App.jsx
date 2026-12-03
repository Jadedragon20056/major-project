import React, { useState } from 'react';
import { LogOut, ScanFace } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import MarkAttendance from './pages/MarkAttendance';
import FaceRegistration from './pages/FaceRegistration';
import AttendanceRecords from './pages/AttendanceRecords';
import UserManagement from './pages/UserManagement';
import Reports from './pages/Reports';
import Settings from './pages/Settings';

import AttendanceHelp from './components/AttendanceHelp';

export default function App() {
  const { isAuthenticated, loading, admin, logout } = useAuth();
  const isEmployee = admin?.role === 'employee';
  const [activePage, setActivePage] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white">
        <div className="w-12 h-12 rounded-2xl bg-teal-600 animate-spin flex items-center justify-center mb-4">
          <div className="w-4 h-4 bg-white rounded-full"></div>
        </div>
        <p className="text-sm font-semibold text-slate-300">Loading FaceTrack Biometric System...</p>
      </div>
    );
  }

  // If not authenticated, show login page
  if (!isAuthenticated) {
    return (
      <Login
        onLoginSuccess={(role) => setActivePage(role === 'employee' ? 'attendance-kiosk' : 'dashboard')}
      />
    );
  }

  if (isEmployee) {
    return (
      <div className="min-h-screen bg-slate-50">
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 sm:px-8 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-md shadow-teal-600/20">
              <ScanFace className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-slate-900 leading-tight">Mark Attendance</h1>
              <p className="text-xs text-slate-500">Employee scanner</p>
            </div>
          </div>
          <button
            onClick={logout}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600 transition"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </header>
        <main className="p-4 sm:p-6 max-w-3xl mx-auto">
          <MarkAttendance kiosk />
          <AttendanceHelp />
        </main>
      </div>
    );
  }

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <Dashboard setActivePage={setActivePage} />;
      case 'attendance-kiosk':
        return <MarkAttendance />;
      case 'face-registration':
        return <FaceRegistration setActivePage={setActivePage} />;
      case 'attendance-records':
        return <AttendanceRecords />;
      case 'users':
        return <UserManagement setActivePage={setActivePage} />;
      case 'reports':
        return <Reports />;
      case 'settings':
        return <Settings />;
      default:
        return <Dashboard setActivePage={setActivePage} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <AttendanceHelp />
      <Navbar
        activePage={activePage}
        setActivePage={setActivePage}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
      />

      <div className="flex-1 flex">
        <Sidebar
          activePage={activePage}
          setActivePage={setActivePage}
          sidebarOpen={sidebarOpen}
          setSidebarOpen={setSidebarOpen}
        />

        {/* Main Content Area */}
        <main className="flex-1 lg:pl-64 transition-all">
          <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
            {renderPage()}
          </div>
        </main>
      </div>
    </div>
  );
}
