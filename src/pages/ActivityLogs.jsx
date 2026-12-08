import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  HiOutlineClipboardList,
  HiOutlineRefresh,
  HiOutlineSearch,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineClock,
  HiOutlineGlobe,
  HiOutlineUser,
  HiOutlineEye,
  HiOutlineX,
  HiOutlineShieldCheck,
  HiOutlineUserAdd,
  HiOutlineCheckCircle,
} from 'react-icons/hi';
import PageHeader from '../components/UI/PageHeader';
import CircularSpinner from '../components/UI/CircularSpinner';
import { fetchAdminActivityLogs } from '../api/activityLogApi';
import { useAuth } from '../context/AuthContext';
import { filterCreatedByCurrentUser } from '../utils/rbac';

function formatDateTime(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function describeActivity(log) {
  const action = String(log?.action || '').toUpperCase();
  const entity = String(log?.entity_type || '').toUpperCase();
  const details = log?.details || {};
  const method = String(details.method || '').toUpperCase();
  const path = String(details.path || '').toLowerCase();
  const targetId = log?.entity_id ? ` #${log.entity_id}` : '';

  if (action.includes('MERCHANT_APPROVED') || (method === 'POST' && path.includes('/merchants') && path.includes('approve'))) {
    return { title: `Approved Merchant${targetId}`, subtitle: 'Merchant registration approved', category: 'APPROVAL', badge: { bg: '#dcfce7', color: '#15803d', border: '#86efac', label: 'Approved' } };
  }
  if (action.includes('MERCHANT_REJECTED') || (method === 'POST' && path.includes('/merchants') && path.includes('reject'))) {
    return { title: `Rejected Merchant${targetId}`, subtitle: 'Merchant registration rejected', category: 'APPROVAL', badge: { bg: '#fee2e2', color: '#b91c1c', border: '#fca5a5', label: 'Rejected' } };
  }
  if (action.includes('APPROVE') || path.includes('approve')) {
    return { title: `Approved Request${targetId}`, subtitle: path || action, category: 'APPROVAL', badge: { bg: '#dcfce7', color: '#15803d', border: '#86efac', label: 'Approved' } };
  }
  if (action.includes('REJECT') || path.includes('reject')) {
    return { title: `Rejected Request${targetId}`, subtitle: path || action, category: 'APPROVAL', badge: { bg: '#fee2e2', color: '#b91c1c', border: '#fca5a5', label: 'Rejected' } };
  }
  if (method === 'POST' && (path.includes('/admin/users') || path.includes('/users'))) {
    return { title: `Created Admin / Staff Account${targetId}`, subtitle: 'New sub-admin or staff member added', category: 'ADMIN_ACTION', badge: { bg: '#ede9fe', color: '#6d28d9', border: '#ddd6fe', label: 'Account Created' } };
  }
  if ((method === 'PUT' || method === 'PATCH') && (path.includes('/admin/users') || path.includes('/users'))) {
    return { title: `Updated Admin / Staff Account${targetId}`, subtitle: 'Modified permissions, location, or status', category: 'ADMIN_ACTION', badge: { bg: '#fef3c7', color: '#b45309', border: '#fcd34d', label: 'Account Updated' } };
  }
  if (method === 'DELETE' && (path.includes('/admin/users') || path.includes('/users'))) {
    return { title: `Deleted Admin / Staff Account${targetId}`, subtitle: 'Removed account from directory', category: 'ADMIN_ACTION', badge: { bg: '#fee2e2', color: '#b91c1c', border: '#fca5a5', label: 'Account Deleted' } };
  }
  if (path.includes('/auth/login') || action.includes('LOGIN')) {
    return { title: 'Signed In to Portal', subtitle: 'Authentication session started', category: 'SECURITY', badge: { bg: '#e0f2fe', color: '#0369a1', border: '#bae6fd', label: 'Sign In' } };
  }
  if (method === 'POST' && path.includes('/merchants')) {
    return { title: `Created / Updated Merchant${targetId}`, subtitle: 'Merchant onboarding or profile update', category: 'ADMIN_ACTION', badge: { bg: '#dcfce7', color: '#15803d', border: '#86efac', label: 'Merchant Action' } };
  }
  if (method === 'POST' && path.includes('/wallet')) {
    return { title: 'Performed Wallet / Payout Action', subtitle: path, category: 'ADMIN_ACTION', badge: { bg: '#fef3c7', color: '#b45309', border: '#fcd34d', label: 'Wallet Action' } };
  }
  if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
    const verb = method === 'DELETE' ? 'Deleted' : method === 'POST' ? 'Created / Triggered' : 'Updated';
    const cleanPath = (details.path || entity || 'Record').replace('/api/v1/', '').replace(/\//g, ' › ');
    return { title: `${verb}: ${cleanPath}`, subtitle: `${method} request`, category: 'ADMIN_ACTION', badge: { bg: '#fef3c7', color: '#b45309', border: '#fcd34d', label: verb } };
  }

  // Readable GET views
  let viewLabel = 'Viewed System Data';
  if (path.includes('/merchants')) viewLabel = 'Viewed Merchants Directory';
  else if (path.includes('/admin/users')) viewLabel = 'Viewed Staff & Admin Accounts';
  else if (path.includes('/customers') || path.includes('/users')) viewLabel = 'Viewed Customers Directory';
  else if (path.includes('/wallet')) viewLabel = 'Viewed Platform Wallet & Payouts';
  else if (path.includes('/subscriptions') || path.includes('/subscribers')) viewLabel = 'Viewed Subscriptions / Subscribers';
  else if (path.includes('/activity-logs')) viewLabel = 'Viewed Activity Logs';
  else if (path.includes('/categories')) viewLabel = 'Viewed Categories';
  else if (path.includes('/products')) viewLabel = 'Viewed Products & Orders';
  else if (path.includes('/complaints')) viewLabel = 'Viewed Complaints';
  else if (path.includes('/dashboard')) viewLabel = 'Viewed Dashboard Analytics';

  return {
    title: viewLabel,
    subtitle: details.path || `${action} (${entity})`,
    category: 'VIEW',
    badge: { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1', label: 'Viewed' },
  };
}

export default function ActivityLogs() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ total_items: 0, page: 1, page_size: 50, total_pages: 1 });
  const [page, setPage] = useState(1);
  const pageSize = 100;

  const [categoryTab, setCategoryTab] = useState('ALL'); // 'ALL' | 'ACTIONS_ONLY' | 'APPROVAL' | 'ADMIN_ACTION' | 'SECURITY'
  const [callerFilter, setCallerFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const skip = (page - 1) * pageSize;
      const res = await fetchAdminActivityLogs({
        skip,
        limit: pageSize,
      });
      const scopedLogs = filterCreatedByCurrentUser('activity_logs', res.items || [], user, { allowUserIdMatch: true });
      setItems(scopedLogs);
      setPagination(res.pagination);
    } catch (err) {
      setError(err.message || 'Failed to load activity logs');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const enrichedItems = useMemo(() => {
    return items.map((log) => ({
      ...log,
      readable: describeActivity(log),
    }));
  }, [items]);

  const callersList = useMemo(() => {
    const map = new Map();
    items.forEach((log) => {
      if (log.user_id) {
        const key = String(log.user_id);
        if (!map.has(key)) {
          map.set(key, log.user_name ? `${log.user_name} (#${log.user_id})` : `User #${log.user_id}`);
        }
      }
    });
    return Array.from(map.entries());
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedItems.filter((log) => {
      if (callerFilter && String(log.user_id || '') !== callerFilter) return false;
      if (categoryTab === 'ACTIONS_ONLY' && log.readable.category === 'VIEW') return false;
      if (
        categoryTab !== 'ALL' &&
        categoryTab !== 'ACTIONS_ONLY' &&
        log.readable.category !== categoryTab
      ) {
        return false;
      }
      if (q) {
        const hay = `${log.user_name || ''} ${log.user_id || ''} ${log.readable.title} ${log.readable.subtitle} ${log.ip_address || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedItems, callerFilter, categoryTab, searchQuery]);

  const summaryCounts = useMemo(() => {
    let approvals = 0;
    let adminActions = 0;
    let logins = 0;
    enrichedItems.forEach((l) => {
      if (l.readable.category === 'APPROVAL') approvals += 1;
      if (l.readable.category === 'ADMIN_ACTION') adminActions += 1;
      if (l.readable.category === 'SECURITY') logins += 1;
    });
    return { approvals, adminActions, logins };
  }, [enrichedItems]);

  const totalPages = Math.max(1, Number(pagination?.total_pages || Math.ceil((pagination?.total_items || 0) / pageSize) || 1));

  return (
    <div style={{ width: '100%' }}>
      <PageHeader
        title="Sub-Admin & System Activity Logs"
        subtitle="Track what each sub-admin and staff member approved, created, updated, or viewed across the platform"
        action={
          <button
            type="button"
            onClick={loadLogs}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '9px 16px',
              borderRadius: 10,
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#0f172a',
              fontSize: 13.5,
              fontWeight: 700,
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            <HiOutlineRefresh size={16} />
            <span>Refresh</span>
          </button>
        }
      />

      {/* Executive Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 14,
          marginBottom: 16,
        }}
      >
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '14px 18px' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>Total Logged Events</div>
          <div style={{ fontSize: 22, fontWeight: 900, color: '#0f172a', marginTop: 4 }}>
            {Number(pagination?.total_items || items.length).toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>Showing {filteredItems.length} on this page</div>
        </div>
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 14, padding: '14px 18px' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#15803d', display: 'flex', alignItems: 'center', gap: 6 }}>
            <HiOutlineCheckCircle size={15} /> Approvals & Rejections
          </div>
          <div style={{ fontSize: 22, fontWeight: 900, color: '#14532d', marginTop: 4 }}>{summaryCounts.approvals}</div>
          <div style={{ fontSize: 11.5, color: '#16a34a', marginTop: 2 }}>Merchant & request decisions</div>
        </div>
        <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: 14, padding: '14px 18px' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#6d28d9', display: 'flex', alignItems: 'center', gap: 6 }}>
            <HiOutlineUserAdd size={15} /> Creations & Edits
          </div>
          <div style={{ fontSize: 22, fontWeight: 900, color: '#4c1d95', marginTop: 4 }}>{summaryCounts.adminActions}</div>
          <div style={{ fontSize: 11.5, color: '#7c3aed', marginTop: 2 }}>Admins, staff, merchants & updates</div>
        </div>
        <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 14, padding: '14px 18px' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#1d4ed8', display: 'flex', alignItems: 'center', gap: 6 }}>
            <HiOutlineShieldCheck size={15} /> Portal Sign-Ins
          </div>
          <div style={{ fontSize: 22, fontWeight: 900, color: '#1e3a8a', marginTop: 4 }}>{summaryCounts.logins}</div>
          <div style={{ fontSize: 11.5, color: '#2563eb', marginTop: 2 }}>Recent admin & user logins</div>
        </div>
      </div>

      {/* Category Tabs & Sub-Admin Filter */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 14,
          padding: 14,
          marginBottom: 16,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[
            { key: 'ACTIONS_ONLY', label: 'Important Actions Only' },
            { key: 'APPROVAL', label: 'Approvals / Rejections' },
            { key: 'ADMIN_ACTION', label: 'Admin & Account Changes' },
            { key: 'SECURITY', label: 'Sign-Ins' },
            { key: 'ALL', label: 'All Logs (incl. Views)' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setCategoryTab(tab.key)}
              style={{
                padding: '7px 13px',
                borderRadius: 999,
                border: categoryTab === tab.key ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                background: categoryTab === tab.key ? '#2563eb' : '#f8fafc',
                color: categoryTab === tab.key ? '#ffffff' : '#334155',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          value={callerFilter}
          onChange={(e) => setCallerFilter(e.target.value)}
          style={{
            padding: '8px 12px',
            borderRadius: 9,
            border: '1px solid #cbd5e1',
            fontSize: 13,
            color: '#0f172a',
            background: '#ffffff',
            minWidth: 190,
          }}
        >
          <option value="">All Sub-Admins / Callers</option>
          {callersList.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>

        <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 300, marginLeft: 'auto' }}>
          <HiOutlineSearch
            size={16}
            style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search sub-admin, action, IP..."
            style={{
              width: '100%',
              padding: '8px 12px 8px 34px',
              borderRadius: 9,
              border: '1px solid #cbd5e1',
              fontSize: 13,
              boxSizing: 'border-box',
            }}
          />
        </div>
      </div>

      {error && (
        <div
          style={{
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            borderRadius: 12,
            padding: '12px 16px',
            marginBottom: 16,
            fontSize: 13.5,
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      {/* Table */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)',
        }}
      >
        {loading ? (
          <div style={{ padding: '48px 20px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <CircularSpinner size={28} color="#2563eb" />
            <span style={{ fontSize: 13.5, color: '#64748b', fontWeight: 600 }}>Loading activity logs...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div style={{ padding: '48px 20px', textAlign: 'center', color: '#64748b' }}>
            <HiOutlineClipboardList size={36} style={{ margin: '0 auto 8px', opacity: 0.45 }} />
            <div style={{ fontSize: 15, fontWeight: 700, color: '#334155' }}>No matching activity found</div>
            <div style={{ fontSize: 13, marginTop: 4 }}>Try switching to &quot;All Logs (incl. Views)&quot; or clearing filters.</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '12px 14px' }}>When</th>
                  <th style={{ padding: '12px 14px' }}>Sub-Admin / User</th>
                  <th style={{ padding: '12px 14px' }}>Category</th>
                  <th style={{ padding: '12px 14px' }}>What They Did</th>
                  <th style={{ padding: '12px 14px' }}>Result</th>
                  <th style={{ padding: '12px 14px' }}>IP Address</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right' }}>Details</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((log) => {
                  const details = log.details || {};
                  const statusCode = Number(details.status_code || 0);
                  const isSuccess = !statusCode || (statusCode >= 200 && statusCode < 400);
                  const { title, subtitle, badge } = log.readable;

                  return (
                    <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', color: '#475569', fontSize: 12.5 }}>
                        {formatDateTime(log.created_at)}
                      </td>
                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                        {log.user_id ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <HiOutlineUser size={14} style={{ color: '#4f46e5' }} />
                            <span style={{ fontWeight: 700, color: '#0f172a' }}>
                              {log.user_name ? `${log.user_name} (#${log.user_id})` : `User #${log.user_id}`}
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: 12 }}>Public / Guest</span>
                        )}
                      </td>
                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 10px',
                            borderRadius: 999,
                            fontSize: 11.5,
                            fontWeight: 800,
                            background: badge.bg,
                            color: badge.color,
                            border: `1px solid ${badge.border}`,
                          }}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', maxWidth: 360 }}>
                        <div style={{ fontWeight: 700, color: '#0f172a', fontSize: 13 }}>{title}</div>
                        <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2, fontFamily: 'monospace', wordBreak: 'break-word' }}>
                          {subtitle}
                        </div>
                      </td>
                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 9px',
                            borderRadius: 999,
                            fontSize: 11.5,
                            fontWeight: 700,
                            background: isSuccess ? '#dcfce7' : '#fee2e2',
                            color: isSuccess ? '#15803d' : '#b91c1c',
                          }}
                        >
                          {isSuccess ? 'Success' : `Failed (${statusCode})`}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', color: '#475569', fontFamily: 'monospace', fontSize: 12 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <HiOutlineGlobe size={14} style={{ color: '#94a3b8' }} />
                          {log.ip_address || '—'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '5px 10px',
                            borderRadius: 7,
                            border: '1px solid #cbd5e1',
                            background: '#ffffff',
                            color: '#334155',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          <HiOutlineEye size={14} />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination (100 per page) */}
        {items.length > 0 && (() => {
          const totalItems = Number(pagination?.total_items || items.length);
          const startItem = (page - 1) * pageSize + 1;
          const endItem = Math.min(totalItems, page * pageSize);
          const pageNumbers = [];
          const maxButtons = 5;
          let startPage = Math.max(1, page - 2);
          let endPage = Math.min(totalPages, startPage + maxButtons - 1);
          if (endPage - startPage + 1 < maxButtons) {
            startPage = Math.max(1, endPage - maxButtons + 1);
          }
          for (let i = startPage; i <= endPage; i += 1) pageNumbers.push(i);

          return (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
                padding: '12px 16px',
                borderTop: '1px solid #e2e8f0',
                background: '#f8fafc',
                fontSize: 13,
              }}
            >
              <span style={{ color: '#64748b', fontWeight: 600 }}>
                Showing {startItem}–{endItem} of {totalItems.toLocaleString('en-IN')} • Page {page} of {totalPages} (100/page)
              </span>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    fontWeight: 700,
                    cursor: page <= 1 ? 'not-allowed' : 'pointer',
                    opacity: page <= 1 ? 0.5 : 1,
                  }}
                >
                  <HiOutlineChevronLeft size={15} /> Prev
                </button>
                {pageNumbers.map((num) => (
                  <button
                    key={num}
                    type="button"
                    disabled={loading}
                    onClick={() => setPage(num)}
                    style={{
                      minWidth: 32,
                      height: 32,
                      padding: '0 8px',
                      borderRadius: 8,
                      border: num === page ? '1px solid #2563EB' : '1px solid #cbd5e1',
                      background: num === page ? '#2563EB' : '#ffffff',
                      color: num === page ? '#ffffff' : '#334155',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    fontWeight: 700,
                    cursor: page >= totalPages ? 'not-allowed' : 'pointer',
                    opacity: page >= totalPages ? 0.5 : 1,
                  }}
                >
                  Next <HiOutlineChevronRight size={15} />
                </button>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Details Modal */}
      {selectedLog && (
        <div
          onClick={() => setSelectedLog(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1200,
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              borderRadius: 16,
              width: '100%',
              maxWidth: 540,
              overflow: 'hidden',
              boxShadow: '0 24px 50px rgba(15, 23, 42, 0.3)',
            }}
          >
            <div
              style={{
                padding: '16px 20px',
                background: '#0f172a',
                color: '#ffffff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 15 }}>{selectedLog.readable?.title || `Activity #${selectedLog.id}`}</div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer', fontSize: 20 }}
              >
                <HiOutlineX />
              </button>
            </div>
            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
              <div><strong>Sub-Admin / Caller:</strong> {selectedLog.user_id ? `${selectedLog.user_name || 'User'} (#${selectedLog.user_id})` : 'Public / Guest'}</div>
              <div><strong>Action:</strong> {selectedLog.action}</div>
              <div><strong>Entity Type:</strong> {selectedLog.entity_type} {selectedLog.entity_id ? `(#${selectedLog.entity_id})` : ''}</div>
              <div><strong>IP Address:</strong> {selectedLog.ip_address || '—'}</div>
              <div><strong>Timestamp:</strong> {formatDateTime(selectedLog.created_at)}</div>
              {selectedLog.details?.duration_ms !== undefined && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <HiOutlineClock size={14} style={{ color: '#64748b' }} />
                  <strong>Response Time:</strong> {Number(selectedLog.details.duration_ms).toFixed(2)} ms
                </div>
              )}
              <div>
                <strong>Technical Details:</strong>
                <pre
                  style={{
                    marginTop: 6,
                    padding: 12,
                    borderRadius: 10,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    fontSize: 12,
                    overflowX: 'auto',
                  }}
                >
                  {JSON.stringify(selectedLog.details || {}, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
