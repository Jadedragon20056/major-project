const API_BASE = '/api';

function getAuthHeaders() {
  const token = localStorage.getItem('attendance_token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
  };
}

async function request(url, options = {}) {
  const headers = { ...getAuthHeaders(), ...options.headers };
  const res = await fetch(`${API_BASE}${url}`, { ...options, headers });
  
  if (res.status === 401) {
    // If token invalid, remove it
    localStorage.removeItem('attendance_token');
    localStorage.removeItem('attendance_admin');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.message || 'Request failed');
    error.status = res.status;
    error.data = data;
    throw error;
  }
  return data;
}

export const api = {
  // Auth
  async login(email, password, location = null) {
    return request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, location })
    });
  },
  async getMe() {
    return request('/auth/me');
  },
  async forgotPassword(email) {
    return request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
  },
  async getEmployeeLogins() {
    return request('/auth/employee-logins');
  },
  async createEmployeeLogin(data) {
    return request('/auth/employee-logins', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },
  async updateEmployeeLogin(id, data) {
    return request(`/auth/employee-logins/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },
  async deleteEmployeeLogin(id) {
    return request(`/auth/employee-logins/${id}`, {
      method: 'DELETE'
    });
  },

  // Users
  async getUsers(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/users${query ? `?${query}` : ''}`);
  },
  async getUser(id) {
    return request(`/users/${id}`);
  },
  async getNextEmployeeId() {
    return request('/users/next-id');
  },
  async createUser(userData) {
    return request('/users', {
      method: 'POST',
      body: JSON.stringify(userData)
    });
  },
  async updateUser(id, userData) {
    return request(`/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(userData)
    });
  },
  async deleteUser(id) {
    return request(`/users/${id}`, {
      method: 'DELETE'
    });
  },
  async toggleUserStatus(id, status) {
    return request(`/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },

  // Face Recognition
  async getFaceDescriptors() {
    return request('/face/descriptors');
  },
  async registerFace(userId, faceEmbedding, profileImage) {
    return request('/face/register', {
      method: 'POST',
      body: JSON.stringify({ userId, faceEmbedding, profileImage })
    });
  },
  async updateFace(userId, faceEmbedding, profileImage) {
    return request(`/face/${userId}`, {
      method: 'PUT',
      body: JSON.stringify({ faceEmbedding, profileImage })
    });
  },
  async resetFace(userId) {
    return request(`/face/${userId}`, {
      method: 'DELETE'
    });
  },
  async matchFace(descriptor, threshold) {
    return request('/face/match', {
      method: 'POST',
      body: JSON.stringify({ descriptor, threshold })
    });
  },

  // Attendance
  async markAttendance(userId, confidence, notes, location = null) {
    return request('/attendance/mark', {
      method: 'POST',
      body: JSON.stringify({ userId, confidence, notes, location })
    });
  },
  async checkIn(userId, confidence, notes, location = null) {
    return request('/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({ userId, confidence, notes, location })
    });
  },
  async checkOut(userId, notes, location = null) {
    return request('/attendance/check-out', {
      method: 'POST',
      body: JSON.stringify({ userId, notes, location })
    });
  },
  async getAttendance(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/attendance${query ? `?${query}` : ''}`);
  },
  async getUserAttendance(userId) {
    return request(`/attendance/${userId}`);
  },
  async getTodayStatus(userId) {
    return request(`/attendance/today-status/${userId}`);
  },
  async createManualAttendance(data) {
    return request('/attendance/manual', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },
  async updateAttendance(id, data) {
    return request(`/attendance/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },
  async deleteAttendance(id) {
    return request(`/attendance/${id}`, {
      method: 'DELETE'
    });
  },

  // Dashboard
  async getDashboardStats() {
    return request('/dashboard/stats');
  },
  async getRecentAttendance() {
    return request('/dashboard/recent-attendance');
  },

  // Reports
  async getDailyReport(date) {
    return request(`/reports/daily?date=${date}`);
  },
  async getMonthlyReport(month) {
    return request(`/reports/monthly?month=${month}`);
  },

  // Settings
  async getSettings() {
    return request('/settings');
  },
  async updateSettings(data) {
    return request('/settings', {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  // Advances
  async getAdvances(params = {}) {
    const query = new URLSearchParams(params).toString();
    return request(`/advances${query ? `?${query}` : ''}`);
  },
  async addAdvance(data) {
    return request('/advances', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },
  async deleteAdvance(id) {
    return request(`/advances/${id}`, { method: 'DELETE' });
  },

  // Google Maps / Place Location Resolution
  async resolveMapLocation(query) {
    return request('/location/resolve', {
      method: 'POST',
      body: JSON.stringify({ query })
    });
  }
};
