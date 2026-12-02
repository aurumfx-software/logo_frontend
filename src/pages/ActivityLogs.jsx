import React, { useState, useEffect, useCallback } from 'react';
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
} from 'react-icons/hi';
import PageHeader from '../components/UI/PageHeader';
import CircularSpinner from '../components/UI/CircularSpinner';
import { fetchAdminActivityLogs, fetchActivityLogActions } from '../api/activityLogApi';

const METHOD_COLORS = {
  GET: { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  POST: { bg: '#dcfce7', color: '#15803d', border: '#86efac' },
  PUT: { bg: '#fef3c7', color: '#b45309', border: '#fcd34d' },
  PATCH: { bg: '#fef3c7', color: '#b45309', border: '#fcd34d' },
  DELETE: { bg: '#fee2e2', color: '#b91c1c', border: '#fca5a5' },
};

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

function getStatusBadge(statusCode) {
  const code = Number(statusCode);
  if (!code) return null;
  if (code >= 200 && code < 300) {
    return { bg: '#dcfce7', color: '#15803d', border: '#86efac', text: String(code) };
  }
  if (code >= 400 && code < 500) {
    return { bg: '#fef3c7', color: '#b45309', border: '#fcd34d', text: String(code) };
  }
  if (code >= 500) {
    return { bg: '#fee2e2', color: '#b91c1c', border: '#fca5a5', text: String(code) };
  }
  return { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1', text: String(code) };
}

export default function ActivityLogs() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ total_items: 0, page: 1, page_size: 50, total_pages: 1 });
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const [actionFilter, setActionFilter] = useState('');
  const [entityTypeFilter, setEntityTypeFilter] = useState('');
  const [userIdInput, setUserIdInput] = useState('');
  const [userIdFilter, setUserIdFilter] = useState('');
  const [availableActions, setAvailableActions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const skip = (page - 1) * pageSize;
      const res = await fetchAdminActivityLogs({
        action: actionFilter,
        entityType: entityTypeFilter,
        userId: userIdFilter,
        skip,
        limit: pageSize,
      });
      setItems(res.items);
      setPagination(res.pagination);
    } catch (err) {
      setError(err.message || 'Failed to load activity logs');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, actionFilter, entityTypeFilter, userIdFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  useEffect(() => {
    fetchActivityLogActions().then(setAvailableActions).catch(() => {});
  }, []);

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setUserIdFilter(userIdInput.trim());
  };

  const handleClearFilters = () => {
    setActionFilter('');
    setEntityTypeFilter('');
    setUserIdInput('');
    setUserIdFilter('');
    setPage(1);
  };

  const totalPages = Math.max(1, Number(pagination?.total_pages || Math.ceil((pagination?.total_items || 0) / pageSize) || 1));

  return (
    <div style={{ width: '100%' }}>
      <PageHeader
        title="Activity Logs"
        subtitle="Audit trail of versioned HTTP API requests, status codes, latency, caller IDs, and IP addresses"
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

      {/* Filter Bar */}
      <form
        onSubmit={handleFilterSubmit}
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
        <select
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          style={{
            padding: '9px 12px',
            borderRadius: 9,
            border: '1px solid #cbd5e1',
            fontSize: 13,
            color: '#0f172a',
            background: '#ffffff',
            minWidth: 180,
          }}
        >
          <option value="">All Actions</option>
          {availableActions.map((act) => (
            <option key={act} value={act}>
              {act}
            </option>
          ))}
        </select>

        <select
          value={entityTypeFilter}
          onChange={(e) => {
            setEntityTypeFilter(e.target.value);
            setPage(1);
          }}
          style={{
            padding: '9px 12px',
            borderRadius: 9,
            border: '1px solid #cbd5e1',
            fontSize: 13,
            color: '#0f172a',
            background: '#ffffff',
            minWidth: 170,
          }}
        >
          <option value="">All Entity Types</option>
          <option value="API_REQUEST">API_REQUEST</option>
          <option value="MERCHANT">MERCHANT</option>
          <option value="USER">USER</option>
          <option value="ORDER">ORDER</option>
        </select>

        <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 260 }}>
          <HiOutlineSearch
            size={16}
            style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
          />
          <input
            type="number"
            min="1"
            value={userIdInput}
            onChange={(e) => setUserIdInput(e.target.value)}
            placeholder="Filter by Caller User ID..."
            style={{
              width: '100%',
              padding: '9px 12px 9px 34px',
              borderRadius: 9,
              border: '1px solid #cbd5e1',
              fontSize: 13,
              boxSizing: 'border-box',
            }}
          />
        </div>

        <button
          type="submit"
          style={{
            padding: '9px 16px',
            borderRadius: 9,
            border: 'none',
            background: '#2563eb',
            color: '#ffffff',
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          Apply
        </button>

        {(actionFilter || entityTypeFilter || userIdFilter) && (
          <button
            type="button"
            onClick={handleClearFilters}
            style={{
              padding: '9px 14px',
              borderRadius: 9,
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              color: '#475569',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Reset
          </button>
        )}

        <div style={{ marginLeft: 'auto', fontSize: 12.5, color: '#64748b', fontWeight: 600 }}>
          Total: {Number(pagination?.total_items || 0).toLocaleString('en-IN')} record(s)
        </div>
      </form>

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
        ) : items.length === 0 ? (
          <div style={{ padding: '48px 20px', textAlign: 'center', color: '#64748b' }}>
            <HiOutlineClipboardList size={36} style={{ margin: '0 auto 8px', opacity: 0.45 }} />
            <div style={{ fontSize: 15, fontWeight: 700, color: '#334155' }}>No activity logs found</div>
            <div style={{ fontSize: 13, marginTop: 4 }}>Try clearing filters or refreshing.</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '12px 14px' }}>Timestamp</th>
                  <th style={{ padding: '12px 14px' }}>Method / Action</th>
                  <th style={{ padding: '12px 14px' }}>Endpoint / Entity</th>
                  <th style={{ padding: '12px 14px' }}>Status</th>
                  <th style={{ padding: '12px 14px' }}>Duration</th>
                  <th style={{ padding: '12px 14px' }}>Caller</th>
                  <th style={{ padding: '12px 14px' }}>IP Address</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right' }}>Details</th>
                </tr>
              </thead>
              <tbody>
                {items.map((log) => {
                  const details = log.details || {};
                  const method = String(details.method || '').toUpperCase();
                  const methodStyle = METHOD_COLORS[method] || { bg: '#f1f5f9', color: '#334155', border: '#cbd5e1' };
                  const statusBadge = getStatusBadge(details.status_code);

                  return (
                    <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', color: '#475569', fontSize: 12.5 }}>
                        {formatDateTime(log.created_at)}
                      </td>
                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                        {method ? (
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 9px',
                              borderRadius: 6,
                              fontSize: 11.5,
                              fontWeight: 800,
                              background: methodStyle.bg,
                              color: methodStyle.color,
                              border: `1px solid ${methodStyle.border}`,
                            }}
                          >
                            {method}
                          </span>
                        ) : (
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 9px',
                              borderRadius: 6,
                              fontSize: 11.5,
                              fontWeight: 700,
                              background: '#f5f3ff',
                              color: '#6d28d9',
                              border: '1px solid #ddd6fe',
                            }}
                          >
                            {log.action}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '12px 14px', maxWidth: 340, wordBreak: 'break-word' }}>
                        <div style={{ fontWeight: 700, color: '#0f172a', fontFamily: details.path ? 'monospace' : 'inherit', fontSize: 12.5 }}>
                          {details.path || log.entity_type}
                        </div>
                        {details.path && (
                          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                            {log.action} • {log.entity_type}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                        {statusBadge ? (
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '3px 9px',
                              borderRadius: 999,
                              fontSize: 11.5,
                              fontWeight: 800,
                              background: statusBadge.bg,
                              color: statusBadge.color,
                              border: `1px solid ${statusBadge.border}`,
                            }}
                          >
                            {statusBadge.text}
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>—</span>
                        )}
                      </td>
                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', color: '#334155', fontWeight: 600 }}>
                        {details.duration_ms !== undefined && details.duration_ms !== null ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <HiOutlineClock size={14} style={{ color: '#64748b' }} />
                            {Number(details.duration_ms).toFixed(2)} ms
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                        {log.user_id ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <HiOutlineUser size={14} style={{ color: '#64748b' }} />
                            <span style={{ fontWeight: 700, color: '#0f172a' }}>
                              {log.user_name ? `${log.user_name} (#${log.user_id})` : `User #${log.user_id}`}
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: 12 }}>Anonymous</span>
                        )}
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

        {/* Pagination */}
        {totalPages > 1 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              borderTop: '1px solid #e2e8f0',
              background: '#f8fafc',
              fontSize: 13,
            }}
          >
            <span style={{ color: '#64748b', fontWeight: 600 }}>
              Page {page} of {totalPages}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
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
                  cursor: page <= 1 ? 'not-allowed' : 'pointer',
                  opacity: page <= 1 ? 0.5 : 1,
                }}
              >
                <HiOutlineChevronLeft size={15} /> Prev
              </button>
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
                  cursor: page >= totalPages ? 'not-allowed' : 'pointer',
                  opacity: page >= totalPages ? 0.5 : 1,
                }}
              >
                Next <HiOutlineChevronRight size={15} />
              </button>
            </div>
          </div>
        )}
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
              <div style={{ fontWeight: 700, fontSize: 15 }}>Activity Log #{selectedLog.id}</div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer', fontSize: 20 }}
              >
                <HiOutlineX />
              </button>
            </div>
            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
              <div><strong>Action:</strong> {selectedLog.action}</div>
              <div><strong>Entity Type:</strong> {selectedLog.entity_type} {selectedLog.entity_id ? `(#${selectedLog.entity_id})` : ''}</div>
              <div><strong>Caller:</strong> {selectedLog.user_id ? `${selectedLog.user_name || 'User'} (#${selectedLog.user_id})` : 'Anonymous'}</div>
              <div><strong>IP Address:</strong> {selectedLog.ip_address || '—'}</div>
              <div><strong>Timestamp:</strong> {formatDateTime(selectedLog.created_at)}</div>
              <div>
                <strong>Details:</strong>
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
