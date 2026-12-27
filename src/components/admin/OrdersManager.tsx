import React, { useMemo, useState } from 'react';
import { EnrollmentOrder, ManagedCourse, User } from '../../types';
import { adminManualGrantEnrollment, adminUpdateOrderStatus } from '../../firebase/adminService';
import { CheckCircle2, Plus, Receipt, RotateCcw, Search, ShieldOff, X } from 'lucide-react';

interface OrdersManagerProps {
  orders: EnrollmentOrder[];
  courses: ManagedCourse[];
  users: User[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

const METHOD_LABELS: Record<string, string> = {
  razorpay: 'Razorpay',
  upi: 'UPI',
  card: 'Card',
  free: 'Free',
  manual: 'Manual',
  demo: 'Manual',
};

export const OrdersManager: React.FC<OrdersManagerProps> = ({
  orders,
  courses,
  users,
  loading,
  onRefresh,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'revoked'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Manual grant modal
  const [showGrant, setShowGrant] = useState(false);
  const [grantStudentId, setGrantStudentId] = useState('');
  const [grantCourseId, setGrantCourseId] = useState('');
  const [grantAmount, setGrantAmount] = useState('0');
  const [grantMethod, setGrantMethod] = useState<EnrollmentOrder['paymentMethod']>('manual');
  const [granting, setGranting] = useState(false);

  const stats = useMemo(() => {
    const active = orders.filter(o => o.status === 'active');
    const pending = orders.filter(o => o.status === 'pending');
    const paid = active.filter(o => o.pricePaid > 0);
    const revenue = paid.reduce((sum, o) => sum + (o.pricePaid || 0), 0);
    return {
      revenue,
      activeCount: active.length,
      pendingCount: pending.length,
      paidCount: paid.length,
    };
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter(o => {
      const matchCourse = courseFilter === 'all' || o.courseId === courseFilter;
      const matchStatus = statusFilter === 'all' || o.status === statusFilter;
      const matchQ =
        !q ||
        o.studentName.toLowerCase().includes(q) ||
        (o.studentEmail || '').toLowerCase().includes(q) ||
        o.courseTitle.toLowerCase().includes(q) ||
        (o.couponCode || '').toLowerCase().includes(q) ||
        (o.paymentId || '').toLowerCase().includes(q) ||
        (o.utrNumber || '').toLowerCase().includes(q);
      return matchCourse && matchStatus && matchQ;
    });
  }, [orders, search, courseFilter, statusFilter]);

  const handleSetStatus = async (order: EnrollmentOrder, next: 'active' | 'revoked') => {
    setBusyId(order.id);
    try {
      await adminUpdateOrderStatus(order, next);
      onToast(
        next === 'revoked'
          ? `Revoked access for ${order.studentName}`
          : order.status === 'pending'
            ? `Approved payment & unlocked batch for ${order.studentName}`
            : `Restored access for ${order.studentName}`
      );
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update enrollment.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const student = users.find(u => u.id === grantStudentId);
    const course = courses.find(c => c.id === grantCourseId);
    if (!student || !course) {
      onToast('Select both a student and a course.', 'error');
      return;
    }
    setGranting(true);
    try {
      await adminManualGrantEnrollment(student, course, Number(grantAmount) || 0, grantMethod);
      onToast(`Granted "${course.title}" to ${student.name}`);
      setShowGrant(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to grant access.', 'error');
    } finally {
      setGranting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Total Revenue</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            ₹{stats.revenue.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Active Enrollments</div>
          <div className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {stats.activeCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Pending Approvals</div>
          <div className={`mt-2 font-mono text-2xl font-bold tabular-nums ${stats.pendingCount > 0 ? 'text-amber-600' : 'text-slate-900'}`}>
            {stats.pendingCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Verified Paid Orders</div>
          <div className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.paidCount}
          </div>
        </div>
      </div>

      {/* Filters & Action */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search student, batch, UTR, or payment ID..."
              className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
            />
          </div>
          <select
            value={courseFilter}
            onChange={e => setCourseFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800"
          >
            <option value="all">All batches</option>
            {courses.map(c => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as 'all' | 'active' | 'pending' | 'revoked')}
            className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-800"
          >
            <option value="all">All status</option>
            <option value="pending">Pending ({stats.pendingCount})</option>
            <option value="active">Active</option>
            <option value="revoked">Revoked</option>
          </select>
        </div>

        <button
          type="button"
          disabled={users.length === 0 || courses.length === 0}
          onClick={() => {
            setGrantStudentId(users[0]?.id || '');
            setGrantCourseId(courses[0]?.id || '');
            setGrantAmount(String(courses[0]?.isFree ? 0 : courses[0]?.price || 0));
            setShowGrant(true);
          }}
          className="h-9 px-4 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          Grant Access
        </button>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
        {loading && orders.length === 0 ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-12 bg-slate-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <Receipt className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-900">
              {orders.length === 0 ? 'No enrollments recorded yet' : 'No orders match your filter'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Razorpay orders, Direct UPI UTR submissions, and manual grants appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Student</th>
                  <th className="py-3 px-4">Batch &amp; Reference</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(o => (
                  <tr key={o.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-5">
                      <div className="font-semibold text-slate-900 text-xs">{o.studentName}</div>
                      {o.studentEmail && (
                        <div className="text-[11px] text-slate-500 truncate max-w-[180px]">{o.studentEmail}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-medium text-slate-900 max-w-[220px] truncate">{o.courseTitle}</div>
                      {o.couponCode && (
                        <div className="text-[11px] text-emerald-700 font-mono">Coupon: {o.couponCode}</div>
                      )}
                      {o.paymentId && (
                        <div className="text-[11px] text-slate-500 font-mono">Pay ID: {o.paymentId}</div>
                      )}
                      {o.utrNumber && (
                        <div className="text-[11px] text-amber-700 font-mono font-semibold">UTR: {o.utrNumber}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {o.pricePaid === 0 ? (
                        <span className="text-emerald-700 font-semibold">Free</span>
                      ) : (
                        <span className="font-semibold text-slate-900">
                          ₹{o.pricePaid.toLocaleString('en-IN')}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {METHOD_LABELS[o.paymentMethod] || o.paymentMethod}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          o.status === 'active'
                            ? 'text-emerald-700'
                            : o.status === 'pending'
                              ? 'text-amber-700'
                              : 'text-rose-600'
                        }
                      >
                        {o.status === 'active' ? 'Active' : o.status === 'pending' ? 'Pending' : 'Revoked'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[11px] font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {o.createdAt ? new Date(o.createdAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      {o.status === 'pending' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === o.id}
                            onClick={() => handleSetStatus(o, 'active')}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 text-white bg-emerald-600 hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Approve &amp; Unlock
                          </button>
                          <button
                            type="button"
                            disabled={busyId === o.id}
                            onClick={() => handleSetStatus(o, 'revoked')}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 text-rose-700 bg-rose-50 hover:bg-rose-100"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === o.id}
                          onClick={() => handleSetStatus(o, o.status === 'active' ? 'revoked' : 'active')}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                            o.status === 'active'
                              ? 'text-rose-700 bg-rose-50 hover:bg-rose-100'
                              : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                          }`}
                        >
                          {o.status === 'active' ? (
                            <>
                              <ShieldOff className="w-3 h-3" />
                              Revoke
                            </>
                          ) : (
                            <>
                              <RotateCcw className="w-3 h-3" />
                              Restore
                            </>
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manual Grant Modal */}
      {showGrant && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Grant Batch Access</h3>
              <button
                type="button"
                onClick={() => setShowGrant(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleGrantSubmit} className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Student</label>
                <select
                  value={grantStudentId}
                  onChange={e => setGrantStudentId(e.target.value)}
                  className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-white text-xs"
                >
                  {users.map(u => (
                    <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Course / Batch</label>
                <select
                  value={grantCourseId}
                  onChange={e => {
                    const id = e.target.value;
                    setGrantCourseId(id);
                    const c = courses.find(x => x.id === id);
                    if (c) setGrantAmount(String(c.isFree ? 0 : c.price || 0));
                  }}
                  className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-white text-xs"
                >
                  {courses.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.isFree ? 'Free' : `₹${c.price}`})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Amount Paid (INR)</label>
                  <input
                    type="number"
                    min={0}
                    max={500000}
                    value={grantAmount}
                    onChange={e => setGrantAmount(e.target.value)}
                    className="w-full h-10 px-3 border border-slate-200 rounded-xl font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Method</label>
                  <select
                    value={grantMethod}
                    onChange={e => setGrantMethod(e.target.value as EnrollmentOrder['paymentMethod'])}
                    className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-white text-xs"
                  >
                    <option value="manual">Manual / Offline</option>
                    <option value="razorpay">Razorpay</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                    <option value="free">Free</option>
                  </select>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowGrant(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={granting}
                  className="px-4 py-2 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold rounded-xl disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {granting ? 'Granting...' : 'Grant Access'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
