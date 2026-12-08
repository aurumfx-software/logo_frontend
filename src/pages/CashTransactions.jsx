import React, { useState, useEffect, useCallback } from 'react';
import {
  HiOutlineCash,
  HiOutlineRefresh,
  HiOutlineSearch,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineCheckCircle,
  HiCheckCircle,
  HiOutlineClock,
  HiOutlineExclamationCircle,
  HiOutlineClipboardCopy,
  HiOutlineCheck,
  HiOutlineEye,
  HiOutlineX,
} from 'react-icons/hi';
import PageHeader from '../components/UI/PageHeader';
import CircularSpinner from '../components/UI/CircularSpinner';
import { fetchAdminRazorpayTransactions } from '../api/walletApi';
import { fetchMerchantsList } from '../api/merchantApi';
import { fetchUsersList } from '../api/userApi';
import { useAuth } from '../context/AuthContext';
import { canAccessModule, isMainSuperAdmin, filterCreatedByCurrentUser } from '../utils/rbac';

const STATUS_BADGE_MAP = {
  PAID: { label: 'Paid', bg: '#dcfce7', color: '#15803d', border: '#86efac', icon: HiOutlineCheckCircle },
  CREATED: { label: 'Pending (Created)', bg: '#fef3c7', color: '#b45309', border: '#fcd34d', icon: HiOutlineClock },
  FAILED: { label: 'Failed', bg: '#fee2e2', color: '#b91c1c', border: '#fca5a5', icon: HiOutlineExclamationCircle },
};

const PAYMENT_TYPE_LABEL = {
  SUBSCRIPTION: { label: 'Subscription', bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  WALLET_TOPUP: { label: 'Wallet Top-up', bg: '#f5f3ff', color: '#6d28d9', border: '#ddd6fe' },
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
  });
}

function formatMoney(amount, currency = 'INR') {
  const num = Number(amount || 0);
  if (String(currency).toUpperCase() === 'INR') {
    return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `${currency} ${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function CashTransactions() {
  const { user } = useAuth();
  const canViewRazorpay = canAccessModule(user, 'razorpay_transactions');
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page: 1, page_size: 20, total_items: 0, total_pages: 1 });
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);

  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentType, setPaymentType] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [createdFrom, setCreatedFrom] = useState('');
  const [createdTo, setCreatedTo] = useState('');

  const [loading, setLoading] = useState(canViewRazorpay);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [selectedTx, setSelectedTx] = useState(null);

  // Main section tab: 'razorpay' | 'cash_in_hand'
  const [mainSection, setMainSection] = useState(() => (canViewRazorpay ? 'razorpay' : 'cash_in_hand'));
  const [cashInHandItems, setCashInHandItems] = useState([]);
  const [cashInHandLoading, setCashInHandLoading] = useState(false);
  const [cashInHandRole, setCashInHandRole] = useState('ALL'); // 'ALL' | 'MERCHANT' | 'CUSTOMER'
  const [cashInHandSearch, setCashInHandSearch] = useState('');

  const loadCashInHandApproved = useCallback(async () => {
    setCashInHandLoading(true);
    try {
      const [merchantsRes, usersRes] = await Promise.all([
        fetchMerchantsList({ status: 'APPROVED', limit: 2000 }).catch(() => []),
        fetchUsersList({ limit: 1000, sort: 'desc' }).catch(() => []),
      ]);
      const scopedMerchants = filterCreatedByCurrentUser('merchants', Array.isArray(merchantsRes) ? merchantsRes : [], user);
      const merchantRows = scopedMerchants.filter((m) => {
        const st = String(m.status || m.approval_status || '').toUpperCase();
        if (st !== 'APPROVED' && st !== 'ACTIVE') return false;
        const subs = Array.isArray(m.active_subscriptions) ? m.active_subscriptions : [];
        const cashSub = subs.find((s) => String(s.payment_reference || '').toUpperCase().startsWith('CASH_IN_HAND')) || subs[0];
        return Boolean(
          m.accepts_cash_in_hand ||
            m.raw?.accepts_cash_in_hand ||
            subs.some((s) => String(s.payment_reference || '').toUpperCase().startsWith('CASH_IN_HAND'))
        );
      }).map((m) => {
        const subs = Array.isArray(m.active_subscriptions) ? m.active_subscriptions : [];
        const cashSub = subs.find((s) => String(s.payment_reference || '').toUpperCase().startsWith('CASH_IN_HAND')) || subs[0];
        return {
          id: `M-${m.id}`,
          roleType: 'MERCHANT',
          loginId: m.login_id || m.raw?.login_id || m.user_code || `MRC_${m.id}`,
          name: m.business_name || m.name || 'Merchant',
          ownerName: m.owner_name || m.owner || '',
          email: m.email || '',
          phone: m.phone || m.contact_number || '',
          planName: m.subscription_plan_name || m.raw?.subscription_plan_name || cashSub?.package_name || 'Registration / Cash in Hand',
          amount: m.subscription_amount_paid ?? m.raw?.subscription_amount_paid ?? cashSub?.amount_paid ?? cashSub?.price ?? null,
          date: m.approved_at || m.created_at || m.raw?.created_at || null,
        };
      });

      const scopedUsers = filterCreatedByCurrentUser('customers', Array.isArray(usersRes) ? usersRes : [], user);
      const customerRows = scopedUsers.filter((u) => {
        const r = String(u.role || '').toUpperCase();
        if (r === 'ADMIN' || r === 'SUPER ADMIN' || r === 'MERCHANT') return false;
        return Boolean(u.cash_in_hand);
      }).map((u) => ({
        id: `C-${u.rawId || u.id}`,
        roleType: 'CUSTOMER',
        loginId: u.login_id || u.user_code || u.id,
        name: u.name || 'Customer',
        ownerName: '',
        email: u.email || '',
        phone: u.phone || '',
        planName: 'Customer Signup (Cash in Hand)',
        amount: null,
        date: u.joined || null,
      }));

      setCashInHandItems([...merchantRows, ...customerRows]);
    } catch (_) {
      setCashInHandItems([]);
    } finally {
      setCashInHandLoading(false);
    }
  }, []);
  const [verifiedMap, setVerifiedMap] = useState(() => {
    try {
      const saved = localStorage.getItem('admin_verified_razorpay_txs');
      return saved ? JSON.parse(saved) : {};
    } catch (_) {
      return {};
    }
  });

  const getTxVerifyKey = (tx) =>
    String(tx?.razorpay_order_id || `${tx?.payment_type || 'TX'}-${tx?.id || ''}`);

  const handleVerifyTx = (tx) => {
    const key = getTxVerifyKey(tx);
    if (!key || verifiedMap[key]) return;
    const label = tx.user_name || tx.merchant_business_name || `Transaction #${tx.id}`;
    const amtLabel = formatMoney(tx.amount, tx.currency);
    const confirmed = window.confirm(
      `Confirm verification for ${amtLabel} (${label})?`
    );
    if (!confirmed) return;
    setVerifiedMap((prev) => {
      const next = { ...prev, [key]: true };
      try {
        localStorage.setItem('admin_verified_razorpay_txs', JSON.stringify(next));
      } catch (_) {}
      return next;
    });
  };

  const handleCopy = (text, key) => {
    if (!text) return;
    try {
      navigator.clipboard?.writeText(String(text));
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch (_) {}
  };

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const fromIso = createdFrom ? new Date(`${createdFrom}T00:00:00`).toISOString() : '';
      const toIso = createdTo ? new Date(`${createdTo}T23:59:59`).toISOString() : '';
      const res = await fetchAdminRazorpayTransactions({
        page,
        pageSize,
        search: searchQuery,
        paymentType,
        status: statusFilter,
        createdFrom: fromIso,
        createdTo: toIso,
      });
      const scopedItems = filterCreatedByCurrentUser('cash_in_hand', res.items || [], user, { allowUserIdMatch: true });
      setItems(scopedItems);
      setMeta({
        page: res.meta?.page ?? page,
        page_size: res.meta?.page_size ?? pageSize,
        total_items: isMainSuperAdmin(user) ? (res.meta?.total_items ?? scopedItems.length) : scopedItems.length,
        total_pages: isMainSuperAdmin(user) ? Math.max(1, res.meta?.total_pages ?? 1) : 1,
      });
    } catch (err) {
      setError(err.message || 'Failed to load Razorpay transactions');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, searchQuery, paymentType, statusFilter, createdFrom, createdTo]);

  useEffect(() => {
    if (canViewRazorpay) loadTransactions();
  }, [canViewRazorpay, loadTransactions]);

  useEffect(() => {
    if (mainSection === 'cash_in_hand') {
      loadCashInHandApproved();
    }
  }, [mainSection, loadCashInHandApproved]);

  const filteredCashInHandItems = React.useMemo(() => {
    const q = cashInHandSearch.trim().toLowerCase();
    return cashInHandItems.filter((row) => {
      if (cashInHandRole !== 'ALL' && row.roleType !== cashInHandRole) return false;
      if (q) {
        const hay = `${row.loginId || ''} ${row.name || ''} ${row.ownerName || ''} ${row.email || ''} ${row.phone || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cashInHandItems, cashInHandRole, cashInHandSearch]);

  const cashInHandSummary = React.useMemo(() => {
    let totalAmount = 0;
    let merchantCount = 0;
    let merchantAmount = 0;
    let customerCount = 0;
    let customerAmount = 0;
    filteredCashInHandItems.forEach((row) => {
      const amt = Number(row.amount || 0);
      totalAmount += amt;
      if (row.roleType === 'MERCHANT') {
        merchantCount += 1;
        merchantAmount += amt;
      } else {
        customerCount += 1;
        customerAmount += amt;
      }
    });
    return {
      totalCount: filteredCashInHandItems.length,
      totalAmount,
      merchantCount,
      merchantAmount,
      customerCount,
      customerAmount,
    };
  }, [filteredCashInHandItems]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setSearchQuery(searchInput);
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setSearchQuery('');
    setPaymentType('ALL');
    setStatusFilter('ALL');
    setCreatedFrom('');
    setCreatedTo('');
    setPage(1);
  };

  const pagePaidSum = items
    .filter((t) => String(t.status || '').toUpperCase() === 'PAID')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const pagePaidCount = items.filter((t) => String(t.status || '').toUpperCase() === 'PAID').length;
  const pagePendingCount = items.filter((t) => String(t.status || '').toUpperCase() === 'CREATED').length;
  const pageFailedCount = items.filter((t) => String(t.status || '').toUpperCase() === 'FAILED').length;

  return (
    <div style={{ width: '100%' }}>
      <PageHeader
        title="Cash Transactions"
        subtitle={canViewRazorpay ? "All Razorpay subscription and wallet top-up transactions (Paid, Pending & Failed)" : "Approved Cash in Hand registrations"}
        action={
          <button
            type="button"
            onClick={() => (mainSection === 'cash_in_hand' ? loadCashInHandApproved() : loadTransactions())}
            disabled={loading || cashInHandLoading}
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
              cursor: loading || cashInHandLoading ? 'not-allowed' : 'pointer',
            }}
          >
            <HiOutlineRefresh size={16} />
            <span>Refresh</span>
          </button>
        }
      />

      {/* Main Section Switcher: Razorpay vs Cash in Hand */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
        {canViewRazorpay && (
          <button
          type="button"
          onClick={() => setMainSection('razorpay')}
          style={{
            padding: '10px 18px',
            borderRadius: 10,
            border: mainSection === 'razorpay' ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
            background: mainSection === 'razorpay' ? '#2563eb' : '#ffffff',
            color: mainSection === 'razorpay' ? '#ffffff' : '#334155',
            fontSize: 13.5,
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          💳 Razorpay Transactions
          </button>
        )}
        <button
          type="button"
          onClick={() => setMainSection('cash_in_hand')}
          style={{
            padding: '10px 18px',
            borderRadius: 10,
            border: mainSection === 'cash_in_hand' ? '1.5px solid #ca8a04' : '1px solid #cbd5e1',
            background: mainSection === 'cash_in_hand' ? 'linear-gradient(135deg, #facc15 0%, #eab308 100%)' : '#ffffff',
            color: mainSection === 'cash_in_hand' ? '#422006' : '#334155',
            fontSize: 13.5,
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          💵 Cash in Hand (Approved)
        </button>
      </div>

      {mainSection === 'cash_in_hand' ? (
        <div>
          {/* Cash in Hand Totals Summary */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 14,
              marginBottom: 16,
            }}
          >
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '16px 18px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>Total Approved (Cash in Hand)</div>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#0f172a', marginTop: 4 }}>
                {cashInHandSummary.totalCount}
              </div>
              <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>
                {cashInHandSummary.merchantCount} Merchant(s) • {cashInHandSummary.customerCount} Customer(s)
              </div>
            </div>

            <div style={{ background: '#fefce8', border: '1px solid #fde047', borderRadius: 14, padding: '16px 18px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#854d0e' }}>Total Cash in Hand Amount</div>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#713f12', marginTop: 4 }}>
                {formatMoney(cashInHandSummary.totalAmount, 'INR')}
              </div>
              <div style={{ fontSize: 11.5, color: '#a16207', marginTop: 2 }}>
                Sum of approved Cash in Hand plans
              </div>
            </div>

            <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 14, padding: '16px 18px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#1d4ed8' }}>Merchants (Cash in Hand)</div>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#1e3a8a', marginTop: 4 }}>
                {formatMoney(cashInHandSummary.merchantAmount, 'INR')}
              </div>
              <div style={{ fontSize: 11.5, color: '#3b82f6', marginTop: 2 }}>
                {cashInHandSummary.merchantCount} approved merchant(s)
              </div>
            </div>

            <div style={{ background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: 14, padding: '16px 18px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#6d28d9' }}>Customers (Cash in Hand)</div>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#4c1d95', marginTop: 4 }}>
                {formatMoney(cashInHandSummary.customerAmount, 'INR')}
              </div>
              <div style={{ fontSize: 11.5, color: '#7c3aed', marginTop: 2 }}>
                {cashInHandSummary.customerCount} approved customer(s)
              </div>
            </div>
          </div>

          <div
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 14,
              padding: 16,
              marginBottom: 16,
              display: 'flex',
              flexWrap: 'wrap',
              gap: 12,
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[
                { key: 'ALL', label: 'All (Customer & Merchant)' },
                { key: 'MERCHANT', label: 'Merchants' },
                { key: 'CUSTOMER', label: 'Customers' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setCashInHandRole(t.key)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: 999,
                    border: cashInHandRole === t.key ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                    background: cashInHandRole === t.key ? '#2563eb' : '#f8fafc',
                    color: cashInHandRole === t.key ? '#ffffff' : '#334155',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 380 }}>
              <HiOutlineSearch
                size={16}
                style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
              />
              <input
                type="text"
                value={cashInHandSearch}
                onChange={(e) => setCashInHandSearch(e.target.value)}
                placeholder="Search by Login ID, name, email, phone..."
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 36px',
                  borderRadius: 9,
                  border: '1px solid #cbd5e1',
                  fontSize: 13,
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>

          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, overflow: 'hidden' }}>
            {cashInHandLoading ? (
              <div style={{ padding: 48, display: 'flex', justifyContent: 'center' }}>
                <CircularSpinner />
              </div>
            ) : filteredCashInHandItems.length === 0 ? (
              <div style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
                <HiOutlineCash size={38} style={{ opacity: 0.45, marginBottom: 8 }} />
                <div style={{ fontSize: 15, fontWeight: 700, color: '#334155' }}>No approved Cash in Hand registrations found</div>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                      <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569', fontSize: 11.5 }}>LOGIN ID</th>
                      <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569', fontSize: 11.5 }}>USER / STORE</th>
                      <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569', fontSize: 11.5 }}>TYPE</th>
                      <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569', fontSize: 11.5 }}>PLAN / AMOUNT</th>
                      <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569', fontSize: 11.5 }}>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCashInHandItems.map((row) => (
                      <tr key={row.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontWeight: 800, color: '#2563eb' }}>
                          {row.loginId}
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontWeight: 800, color: '#0f172a' }}>{row.name}</div>
                          <div style={{ fontSize: 11.5, color: '#64748b' }}>
                            {row.email}{row.phone ? ` • ${row.phone}` : ''}
                          </div>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <span
                            style={{
                              padding: '3px 9px',
                              borderRadius: 999,
                              fontSize: 11.5,
                              fontWeight: 800,
                              background: row.roleType === 'MERCHANT' ? '#eff6ff' : '#f3e8ff',
                              color: row.roleType === 'MERCHANT' ? '#1d4ed8' : '#6b21a8',
                            }}
                          >
                            {row.roleType === 'MERCHANT' ? 'Merchant' : 'Customer'}
                          </span>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ fontWeight: 700, color: '#0f172a' }}>{row.planName}</div>
                          {row.amount !== null && row.amount !== undefined && (
                            <div style={{ fontSize: 12, fontWeight: 800, color: '#059669' }}>
                              ₹{Number(row.amount).toLocaleString('en-IN')}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '4px 10px',
                              borderRadius: 999,
                              fontSize: 11.5,
                              fontWeight: 800,
                              background: '#fef3c7',
                              color: '#92400e',
                              border: '1px solid #fde68a',
                            }}
                          >
                            <HiCheckCircle size={13} color="#16a34a" />
                            <span>Approved • Cash in Hand</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>

      {/* Quick Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 14,
          marginBottom: 18,
        }}
      >
        <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '14px 18px' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>Total Matching Records</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#0f172a', marginTop: 4 }}>
            {Number(meta.total_items || 0).toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
            Page {meta.page} of {meta.total_pages}
          </div>
        </div>
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 14, padding: '14px 18px' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#15803d' }}>Paid (This Page)</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#166534', marginTop: 4 }}>
            {formatMoney(pagePaidSum)}
          </div>
          <div style={{ fontSize: 11.5, color: '#15803d', marginTop: 2 }}>{pagePaidCount} paid transaction(s)</div>
        </div>
        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 14, padding: '14px 18px' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#b45309' }}>Pending / Created (This Page)</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#92400e', marginTop: 4 }}>{pagePendingCount}</div>
          <div style={{ fontSize: 11.5, color: '#b45309', marginTop: 2 }}>Awaiting Razorpay confirmation</div>
        </div>
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 14, padding: '14px 18px' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#b91c1c' }}>Failed (This Page)</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: '#991b1b', marginTop: 4 }}>{pageFailedCount}</div>
          <div style={{ fontSize: 11.5, color: '#b91c1c', marginTop: 2 }}>Unsuccessful attempts</div>
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 14,
          padding: 16,
          marginBottom: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {/* Status Pill Tabs */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {[
              { key: 'ALL', label: 'All Statuses' },
              { key: 'PAID', label: 'Paid' },
              { key: 'CREATED', label: 'Pending (Created)' },
              { key: 'FAILED', label: 'Failed' },
            ].map((tab) => {
              const active = statusFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.key);
                    setPage(1);
                  }}
                  style={{
                    padding: '7px 14px',
                    borderRadius: 999,
                    border: active ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                    background: active ? '#2563eb' : '#f8fafc',
                    color: active ? '#ffffff' : '#334155',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select
              value={paymentType}
              onChange={(e) => {
                setPaymentType(e.target.value);
                setPage(1);
              }}
              style={{
                padding: '7px 12px',
                borderRadius: 9,
                border: '1px solid #cbd5e1',
                fontSize: 12.5,
                fontWeight: 600,
                background: '#fff',
                color: '#0f172a',
              }}
            >
              <option value="ALL">All Payment Types</option>
              <option value="SUBSCRIPTION">Subscription</option>
              <option value="WALLET_TOPUP">Wallet Top-up</option>
            </select>
          </div>
        </div>

        {/* Search + Date Range */}
        <form
          onSubmit={handleSearchSubmit}
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}
        >
          <div style={{ position: 'relative', flex: '1 1 280px' }}>
            <HiOutlineSearch
              size={16}
              style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search user, merchant, receipt, Razorpay order ID, or payment ID..."
              style={{
                width: '100%',
                padding: '9px 12px 9px 36px',
                borderRadius: 9,
                border: '1px solid #cbd5e1',
                fontSize: 13,
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>From:</span>
            <input
              type="date"
              value={createdFrom}
              onChange={(e) => {
                setCreatedFrom(e.target.value);
                setPage(1);
              }}
              style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5 }}
            />
            <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>To:</span>
            <input
              type="date"
              value={createdTo}
              onChange={(e) => {
                setCreatedTo(e.target.value);
                setPage(1);
              }}
              style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 12.5 }}
            />
          </div>

          <button
            type="submit"
            style={{
              padding: '9px 16px',
              borderRadius: 9,
              border: 'none',
              background: '#2563eb',
              color: '#fff',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Search
          </button>

          {(searchQuery || paymentType !== 'ALL' || statusFilter !== 'ALL' || createdFrom || createdTo) && (
            <button
              type="button"
              onClick={handleClearFilters}
              style={{
                padding: '9px 12px',
                borderRadius: 9,
                border: '1px solid #cbd5e1',
                background: '#f8fafc',
                color: '#475569',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Clear
            </button>
          )}
        </form>
      </div>

      {/* Error Banner */}
      {error && (
        <div
          style={{
            marginBottom: 16,
            padding: '12px 16px',
            borderRadius: 12,
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            fontSize: 13.5,
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      {/* Transactions Table */}
      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 14,
          overflow: 'hidden',
        }}
      >
        {loading ? (
          <div style={{ padding: 48, display: 'flex', justifyContent: 'center' }}>
            <CircularSpinner />
          </div>
        ) : items.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center', color: '#64748b' }}>
            <HiOutlineCash size={38} style={{ opacity: 0.45, marginBottom: 8 }} />
            <div style={{ fontSize: 15, fontWeight: 700, color: '#334155' }}>No Razorpay transactions found</div>
            <div style={{ fontSize: 13, marginTop: 4 }}>Try adjusting your search or filter criteria.</div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                  <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569', fontSize: 11.5 }}>DATE</th>
                  <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569', fontSize: 11.5 }}>USER / MERCHANT</th>
                  <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569', fontSize: 11.5 }}>TYPE</th>
                  <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569', fontSize: 11.5 }}>AMOUNT</th>
                  <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569', fontSize: 11.5 }}>RAZORPAY IDS / RECEIPT</th>
                  <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569', fontSize: 11.5 }}>STATUS</th>
                  <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569', fontSize: 11.5, textAlign: 'right' }}>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {items.map((tx) => {
                  const stKey = String(tx.status || 'CREATED').toUpperCase();
                  const stInfo = STATUS_BADGE_MAP[stKey] || STATUS_BADGE_MAP.CREATED;
                  const StatusIcon = stInfo.icon;
                  const typeKey = String(tx.payment_type || '').toUpperCase();
                  const typeInfo = PAYMENT_TYPE_LABEL[typeKey] || {
                    label: tx.payment_type || 'Payment',
                    bg: '#f1f5f9',
                    color: '#334155',
                    border: '#cbd5e1',
                  };
                  const isVerified = !!verifiedMap[getTxVerifyKey(tx)];

                  return (
                    <tr key={`${typeKey}-${tx.id}-${tx.razorpay_order_id}`} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', color: '#334155' }}>
                        <div style={{ fontWeight: 700, fontSize: 12.5 }}>{formatDateTime(tx.created_at)}</div>
                        {tx.paid_at && (
                          <div style={{ fontSize: 11, color: '#059669', marginTop: 2 }}>
                            Paid: {formatDateTime(tx.paid_at)}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontWeight: 800, color: '#0f172a' }}>{tx.user_name || `User #${tx.user_id}`}</div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>
                          {tx.user_email}
                          {tx.user_phone ? ` • ${tx.user_phone}` : ''}
                        </div>
                        {tx.merchant_business_name && (
                          <div
                            style={{
                              display: 'inline-block',
                              marginTop: 4,
                              padding: '2px 7px',
                              borderRadius: 6,
                              background: '#eef2ff',
                              color: '#3730a3',
                              fontSize: 11,
                              fontWeight: 700,
                            }}
                          >
                            Store: {tx.merchant_business_name}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '4px 9px',
                            borderRadius: 999,
                            fontSize: 11.5,
                            fontWeight: 800,
                            background: typeInfo.bg,
                            color: typeInfo.color,
                            border: `1px solid ${typeInfo.border}`,
                          }}
                        >
                          {typeInfo.label}
                        </span>
                      </td>

                      <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 15, fontWeight: 900, color: '#0f172a' }}>
                          <span>{formatMoney(tx.amount, tx.currency)}</span>
                          {isVerified && (
                            <HiCheckCircle
                              size={17}
                              color="#16a34a"
                              title="Verified by Admin"
                              style={{ flexShrink: 0 }}
                            />
                          )}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>{tx.currency || 'INR'}</div>
                      </td>

                      <td style={{ padding: '12px 14px', fontSize: 11.5 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ color: '#64748b', fontWeight: 600 }}>Order:</span>
                          <code style={{ color: '#0f172a', fontWeight: 700 }}>{tx.razorpay_order_id || '—'}</code>
                          {tx.razorpay_order_id && (
                            <button
                              type="button"
                              onClick={() => handleCopy(tx.razorpay_order_id, `ord-${tx.id}`)}
                              title="Copy Order ID"
                              style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b', padding: 2 }}
                            >
                              {copiedKey === `ord-${tx.id}` ? <HiOutlineCheck size={13} color="#16a34a" /> : <HiOutlineClipboardCopy size={13} />}
                            </button>
                          )}
                        </div>
                        {tx.razorpay_payment_id && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                            <span style={{ color: '#64748b', fontWeight: 600 }}>Pay:</span>
                            <code style={{ color: '#059669', fontWeight: 700 }}>{tx.razorpay_payment_id}</code>
                            <button
                              type="button"
                              onClick={() => handleCopy(tx.razorpay_payment_id, `pay-${tx.id}`)}
                              title="Copy Payment ID"
                              style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b', padding: 2 }}
                            >
                              {copiedKey === `pay-${tx.id}` ? <HiOutlineCheck size={13} color="#16a34a" /> : <HiOutlineClipboardCopy size={13} />}
                            </button>
                          </div>
                        )}
                        {tx.receipt && (
                          <div style={{ color: '#64748b', marginTop: 2 }}>
                            Receipt: <span style={{ fontWeight: 600, color: '#334155' }}>{tx.receipt}</span>
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '12px 14px', maxWidth: 230 }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '4px 10px',
                            borderRadius: 999,
                            fontSize: 11.5,
                            fontWeight: 800,
                            background: stInfo.bg,
                            color: stInfo.color,
                            border: `1px solid ${stInfo.border}`,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <StatusIcon size={13} />
                          <span>{stInfo.label}</span>
                        </span>
                        {tx.failure_reason && (
                          <div
                            style={{
                              fontSize: 11,
                              color: '#b91c1c',
                              marginTop: 4,
                              maxWidth: 220,
                              wordBreak: 'break-word',
                              overflowWrap: 'anywhere',
                              lineHeight: 1.35,
                            }}
                          >
                            {tx.failure_reason}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            onClick={() => setSelectedTx(tx)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '6px 10px',
                              borderRadius: 8,
                              border: '1px solid #cbd5e1',
                              background: '#fff',
                              color: '#334155',
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            <HiOutlineEye size={14} />
                            <span>Details</span>
                          </button>

                          {isVerified ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '6px 10px',
                                borderRadius: 8,
                                border: '1px solid #86efac',
                                background: '#dcfce7',
                                color: '#15803d',
                                fontSize: 12,
                                fontWeight: 800,
                              }}
                            >
                              <HiCheckCircle size={14} />
                              <span>Verified</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleVerifyTx(tx)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '6px 11px',
                                borderRadius: 8,
                                border: '1px solid #2563eb',
                                background: '#2563eb',
                                color: '#ffffff',
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              <HiOutlineCheckCircle size={14} />
                              <span>Verify</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderTop: '1px solid #e2e8f0',
            background: '#f8fafc',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 12.5, color: '#64748b', fontWeight: 600 }}>
            Showing {items.length} of {meta.total_items} transaction(s)
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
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
                background: page <= 1 ? '#f1f5f9' : '#fff',
                color: page <= 1 ? '#94a3b8' : '#0f172a',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: page <= 1 ? 'not-allowed' : 'pointer',
              }}
            >
              <HiOutlineChevronLeft size={15} />
              <span>Prev</span>
            </button>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
              Page {meta.page} / {meta.total_pages}
            </span>
            <button
              type="button"
              disabled={page >= meta.total_pages || loading}
              onClick={() => setPage((p) => Math.min(meta.total_pages, p + 1))}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '6px 12px',
                borderRadius: 8,
                border: '1px solid #cbd5e1',
                background: page >= meta.total_pages ? '#f1f5f9' : '#fff',
                color: page >= meta.total_pages ? '#94a3b8' : '#0f172a',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: page >= meta.total_pages ? 'not-allowed' : 'pointer',
              }}
            >
              <span>Next</span>
              <HiOutlineChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>
        </>
      )}

      {/* Transaction Details Modal */}
      {selectedTx && (
        <div
          onClick={() => setSelectedTx(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              borderRadius: 16,
              maxWidth: 520,
              width: '100%',
              padding: 22,
              boxShadow: '0 20px 45px rgba(15, 23, 42, 0.25)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: '#0f172a' }}>
                Transaction Details #{selectedTx.id}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                style={{ border: 'none', background: '#f1f5f9', borderRadius: 8, padding: 6, cursor: 'pointer', color: '#475569' }}
              >
                <HiOutlineX size={18} />
              </button>
            </div>

            <div style={{ display: 'grid', gap: 10, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b', fontWeight: 600 }}>Amount</span>
                <span style={{ fontWeight: 900, color: '#0f172a', fontSize: 15 }}>
                  {formatMoney(selectedTx.amount, selectedTx.currency)}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b', fontWeight: 600 }}>Payment Type</span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>{selectedTx.payment_type}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b', fontWeight: 600 }}>Status</span>
                <span style={{ fontWeight: 800, color: (STATUS_BADGE_MAP[String(selectedTx.status || '').toUpperCase()] || STATUS_BADGE_MAP.CREATED).color }}>
                  {selectedTx.status}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b', fontWeight: 600 }}>User</span>
                <span style={{ fontWeight: 700, color: '#0f172a', textAlign: 'right' }}>
                  {selectedTx.user_name} ({selectedTx.user_email})
                </span>
              </div>
              {selectedTx.merchant_business_name && (
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                  <span style={{ color: '#64748b', fontWeight: 600 }}>Merchant</span>
                  <span style={{ fontWeight: 700, color: '#0f172a' }}>{selectedTx.merchant_business_name}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b', fontWeight: 600 }}>Razorpay Order ID</span>
                <code style={{ fontWeight: 700, color: '#0f172a' }}>{selectedTx.razorpay_order_id || '—'}</code>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b', fontWeight: 600 }}>Razorpay Payment ID</span>
                <code style={{ fontWeight: 700, color: '#059669' }}>{selectedTx.razorpay_payment_id || '—'}</code>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b', fontWeight: 600 }}>Receipt</span>
                <span style={{ fontWeight: 600, color: '#334155' }}>{selectedTx.receipt || '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b', fontWeight: 600 }}>Created At</span>
                <span style={{ fontWeight: 600, color: '#334155' }}>{formatDateTime(selectedTx.created_at)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                <span style={{ color: '#64748b', fontWeight: 600 }}>Paid At</span>
                <span style={{ fontWeight: 600, color: '#059669' }}>{formatDateTime(selectedTx.paid_at)}</span>
              </div>
              {selectedTx.failure_reason && (
                <div style={{ padding: '10px 12px', borderRadius: 10, background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: 12.5 }}>
                  <strong>Failure Reason:</strong> {selectedTx.failure_reason}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
