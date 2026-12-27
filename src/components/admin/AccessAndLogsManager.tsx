import React, { useState } from 'react';
import { AdminRole, AdminUser, AuditLog } from '../../types';
import {
  adminGrantAdmin,
  adminRevokeAdmin,
  BOOTSTRAPPED_ADMIN_EMAIL,
} from '../../firebase/adminService';
import { auth } from '../../firebase/config';
import { Plus, Shield, Trash2, X } from 'lucide-react';

interface AccessAndLogsManagerProps {
  admins: AdminUser[];
  auditLogs: AuditLog[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
  onConfirm: (opts: { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void> }) => void;
}

export const AccessAndLogsManager: React.FC<AccessAndLogsManagerProps> = ({
  admins,
  auditLogs,
  loading,
  onRefresh,
  onToast,
  onConfirm,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    uid: '',
    name: '',
    email: '',
    role: 'admin' as AdminRole,
  });

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminGrantAdmin(form);
      onToast(`Granted ${form.role} access to ${form.email}`);
      setShowAdd(false);
      setForm({ uid: '', name: '', email: '', role: 'admin' });
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to grant admin role.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = (admin: AdminUser) => {
    onConfirm({
      title: 'Revoke admin access',
      message: `Remove ${admin.email} from the trusted admins list? They will immediately lose Admin Panel write permissions.`,
      confirmLabel: 'Revoke access',
      onConfirm: async () => {
        try {
          await adminRevokeAdmin(admin.uid, admin.email);
          onToast(`Revoked access for ${admin.email}`);
          await onRefresh();
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Failed to revoke admin.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-8">
      {/* Trusted Admins */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Administrator access</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enforced server-side by Firestore security rules. Owner account ({BOOTSTRAPPED_ADMIN_EMAIL}) is always authorized when email-verified.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add admin
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-6">Administrator</th>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4">UID</th>
                <th className="py-2.5 px-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr className="bg-slate-50/40">
                <td className="py-3 px-6">
                  <div className="font-medium text-slate-900">Project Owner</div>
                  <div className="text-xs text-slate-500">{BOOTSTRAPPED_ADMIN_EMAIL}</div>
                </td>
                <td className="py-3 px-4 text-xs font-medium text-emerald-700 whitespace-nowrap">Super Admin</td>
                <td className="py-3 px-4 font-mono text-xs text-slate-500">Verified email policy</td>
                <td className="py-3 px-6 text-right text-xs text-slate-400">Protected</td>
              </tr>

              {admins.map(a => (
                <tr key={a.uid} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-6">
                    <div className="font-medium text-slate-900">{a.name}</div>
                    <div className="text-xs text-slate-500">{a.email}</div>
                  </td>
                  <td className="py-3 px-4 text-xs font-medium text-slate-700 whitespace-nowrap capitalize">
                    {a.role.replace('_', ' ')}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-500">{a.uid}</td>
                  <td className="py-3 px-6 text-right whitespace-nowrap">
                    {a.uid === auth.currentUser?.uid ? (
                      <span className="text-xs text-slate-400">Current session</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRevoke(a)}
                        className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                        title="Revoke admin"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Immutable Audit Log */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Audit log</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Append-only log of administrator updates. Entries cannot be modified or deleted.
          </p>
        </div>

        {loading ? (
          <div className="p-6 text-sm text-slate-500">Loading audit logs...</div>
        ) : auditLogs.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <Shield className="w-5 h-5 text-slate-400" />
            <span>No audit entries recorded yet.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-6">Action</th>
                  <th className="py-2.5 px-4">Resource</th>
                  <th className="py-2.5 px-4">Summary</th>
                  <th className="py-2.5 px-4">Actor</th>
                  <th className="py-2.5 px-6 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map(log => (
                  <tr key={log.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-2.5 px-6 font-mono text-xs text-slate-800 whitespace-nowrap">{log.action}</td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {log.resourceType}/{log.resourceId}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 max-w-sm truncate">{log.summary}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap">{log.actorEmail}</td>
                    <td className="py-2.5 px-6 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {log.createdAt ? new Date(log.createdAt).toLocaleString() : 'Just now'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Add administrator</h3>
              <button type="button" onClick={() => setShowAdd(false)} className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleGrant} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Firebase Auth UID</label>
                <input
                  type="text"
                  required
                  value={form.uid}
                  onChange={e => setForm({ ...form, uid: e.target.value })}
                  placeholder="Copy UID from Students table"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full name</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email address</label>
                <input
                  type="email"
                  required
                  maxLength={150}
                  value={form.email}
                  onChange={e => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
                <select
                  value={form.role}
                  onChange={e => setForm({ ...form, role: e.target.value as AdminRole })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="admin">Admin</option>
                  <option value="editor">Editor</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Granting...' : 'Grant access'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
