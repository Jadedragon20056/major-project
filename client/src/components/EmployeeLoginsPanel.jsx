import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { sounds } from '../services/soundEffects';
import { KeyRound, Plus, Trash2, Edit3, CheckCircle2, AlertCircle, UserCheck, Lock, Eye, EyeOff } from 'lucide-react';

/**
 * Reusable admin panel to create, update, and remove employee scanner login accounts.
 */
export default function EmployeeLoginsPanel({ employees = [], prefillEmployee = null }) {
  const [logins, setLogins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  // Create form
  const [name, setName] = useState('');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  useEffect(() => {
    if (prefillEmployee) {
      setName(prefillEmployee.name || '');
      setLoginId(prefillEmployee.email || (prefillEmployee.employee_id ? `${prefillEmployee.employee_id.toLowerCase()}@attendance.com` : ''));
      setPassword('');
      setError(null);
      setMessage(null);
    }
  }, [prefillEmployee]);

  // Inline password/edit state
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editLoginId, setEditLoginId] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);

  const loadLogins = async () => {
    try {
      setLoading(true);
      const res = await api.getEmployeeLogins();
      if (res.success) {
        setLogins(res.logins || []);
      }
    } catch (err) {
      const msg = err.status === 404
        ? 'Employee login endpoint not found (404). Please restart the backend server to load the latest routes.'
        : (err.message || 'Failed to load employee logins');
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogins();
  }, []);

  const handlePrefillEmployee = (empId) => {
    if (!empId) return;
    const emp = employees.find(u => u.id === Number(empId));
    if (emp) {
      setName(emp.name);
      setLoginId(emp.email || `${emp.employee_id.toLowerCase()}@attendance.com`);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim() || !loginId.trim() || !password) {
      setError('Name, login email/username, and password are required.');
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      setMessage(null);
      const res = await api.createEmployeeLogin({
        name: name.trim(),
        email: loginId.trim(),
        password
      });
      if (res.success) {
        sounds.playSuccess();
        setMessage(`Employee login "${res.login.email}" created.`);
        setName('');
        setLoginId('');
        setPassword('');
        await loadLogins();
      }
    } catch (err) {
      sounds.playError();
      const msg = err.status === 404
        ? 'Employee login endpoint not found (404). Please restart the backend server to load the latest routes.'
        : (err.message || 'Failed to create employee login.');
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditLoginId(item.email);
    setEditPassword('');
    setError(null);
    setMessage(null);
  };

  const handleSaveEdit = async (id) => {
    try {
      setSubmitting(true);
      setError(null);
      const res = await api.updateEmployeeLogin(id, {
        name: editName.trim(),
        email: editLoginId.trim(),
        ...(editPassword ? { password: editPassword } : {})
      });
      if (res.success) {
        sounds.playSuccess();
        setEditingId(null);
        setMessage(`Updated login "${res.login.email}".`);
        await loadLogins();
      }
    } catch (err) {
      sounds.playError();
      setError(err.message || 'Failed to update employee login.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete employee login "${item.email}"?`)) return;
    try {
      setError(null);
      await api.deleteEmployeeLogin(item.id);
      setMessage(`Deleted login "${item.email}".`);
      await loadLogins();
    } catch (err) {
      setError(err.message || 'Failed to delete employee login.');
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {message && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2 font-medium">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Create New Employee Login */}
      <form onSubmit={handleCreate} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-teal-600" />
            <span>Create New Employee Login</span>
          </h4>

          {employees.length > 0 && (
            <select
              defaultValue=""
              onChange={(e) => handlePrefillEmployee(e.target.value)}
              className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-slate-700"
            >
              <option value="">Prefill from employee...</option>
              {employees.map(emp => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.employee_id})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Display Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rahul Sharma or Front Desk"
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 font-medium text-slate-800 focus:outline-none focus:border-teal-500"
              required
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Login Email / Username</label>
            <input
              type="text"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              placeholder="e.g. rahul@company.com or emp009"
              className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 font-medium text-slate-800 focus:outline-none focus:border-teal-500"
              required
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Password</label>
            <div className="relative">
              <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showCreatePassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 4 characters"
                minLength={4}
                className="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-9 py-2 font-medium text-slate-800 focus:outline-none focus:border-teal-500"
                required
              />
              <button
                type="button"
                onClick={() => setShowCreatePassword(!showCreatePassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition p-0.5"
                title={showCreatePassword ? 'Hide password' : 'View password'}
              >
                {showCreatePassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 shadow-sm transition disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{submitting ? 'Creating...' : 'Create Employee Login'}</span>
          </button>
        </div>
      </form>

      {/* Existing Employee Logins */}
      <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
        <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
          <span className="font-bold text-slate-700 flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-teal-600" />
            Active Employee Logins ({logins.length})
          </span>
          <span className="text-[11px] text-slate-400">Used on Employee Portal tab</span>
        </div>

        {loading ? (
          <div className="p-6 text-center text-slate-400">Loading employee logins...</div>
        ) : logins.length === 0 ? (
          <div className="p-6 text-center text-slate-400">No employee login accounts created yet.</div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {logins.map((item) => (
              <div key={item.id} className="p-3.5">
                {editingId === item.id ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Display Name"
                        className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 font-medium"
                      />
                      <input
                        type="text"
                        value={editLoginId}
                        onChange={(e) => setEditLoginId(e.target.value)}
                        placeholder="Login Email / Username"
                        className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 font-mono"
                      />
                      <div className="relative">
                        <input
                          type={showEditPassword ? 'text' : 'password'}
                          value={editPassword}
                          onChange={(e) => setEditPassword(e.target.value)}
                          placeholder="New password (leave blank to keep)"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-2.5 pr-8 py-1.5"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEditPassword(!showEditPassword)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition p-0.5"
                          title={showEditPassword ? 'Hide password' : 'View password'}
                        >
                          {showEditPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1 rounded-lg bg-slate-100 text-slate-600 font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(item.id)}
                        disabled={submitting}
                        className="px-3 py-1 rounded-lg bg-teal-600 text-white font-semibold"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 truncate">{item.name}</p>
                      <p className="font-mono text-[11px] text-teal-700 truncate">{item.email}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold flex items-center gap-1 transition"
                        title="Edit login or reset password"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 transition"
                        title="Delete login"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
