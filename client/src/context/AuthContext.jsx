import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../services/api';
import { getBrowserLocationOptional } from '../utils/location';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(() => {
    const saved = localStorage.getItem('attendance_admin');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('attendance_token'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function verifySession() {
      if (token) {
        try {
          const res = await api.getMe();
          if (res.admin) {
            setAdmin(res.admin);
            localStorage.setItem('attendance_admin', JSON.stringify(res.admin));
          }
        } catch (err) {
          console.warn('Session verification failed, logging out.');
          logout();
        }
      }
      setLoading(false);
    }
    verifySession();
  }, [token]);

  const login = async (email, password, providedLocation = null) => {
    const location = providedLocation || (await getBrowserLocationOptional());
    const res = await api.login(email, password, location);
    if (res.success && res.token) {
      setToken(res.token);
      setAdmin(res.admin);
      localStorage.setItem('attendance_token', res.token);
      localStorage.setItem('attendance_admin', JSON.stringify(res.admin));
      if (res.trackedLocation) {
        localStorage.setItem('attendance_login_location', JSON.stringify(res.trackedLocation));
      } else {
        localStorage.removeItem('attendance_login_location');
      }
      return res;
    }
    throw new Error(res.message || 'Login failed');
  };

  const logout = () => {
    setToken(null);
    setAdmin(null);
    localStorage.removeItem('attendance_token');
    localStorage.removeItem('attendance_admin');
  };

  return (
    <AuthContext.Provider value={{
      admin,
      token,
      isAuthenticated: !!admin,
      loading,
      login,
      logout
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
