import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  HiOutlineUser,
  HiOutlinePhone,
  HiOutlineMail,
  HiOutlineLocationMarker,
  HiOutlineSearch,
  HiOutlineRefresh,
  HiOutlineCreditCard,
  HiOutlineEye,
  HiOutlinePencil,
  HiOutlineTrash,
  HiOutlineCheckCircle,
  HiOutlineBan,
  HiOutlineUserGroup,
  HiOutlineFilter,
  HiOutlineLogin,
  HiOutlinePlus,
  HiOutlineEyeOff,
} from 'react-icons/hi';
import PageHeader from '../components/UI/PageHeader';
import DataTable from '../components/UI/DataTable';
import StatusBadge from '../components/UI/StatusBadge';
import Modal from '../components/UI/Modal';
import CircularSpinner from '../components/UI/CircularSpinner';
import {
  fetchUsersList,
  toggleUserStatus,
  deleteAdminOrStaffAccount,
  updateAdminOrStaffAccount,
  impersonateMemberApi,
} from '../api/userApi';
import { apiFetch, getAccessToken, getRefreshToken } from '../api/apiClient';
import { setCustomerSession } from '../api/customerApi';
import { fetchMerchantsList } from '../api/merchantApi';
import { useAuth } from '../context/AuthContext';
import {
  matchesUserLocation,
  isMainSuperAdmin,
  canCreateInModule,
  recordCreatedByUser,
  filterCreatedByCurrentUser,
  submitForAdminApproval,
  removeStaffSubmissionByRecord,
  canStaffEditOrDeleteRow,
  hasPendingStaffSubmission,
} from '../utils/rbac';
import { adminAdjustWallet } from '../api/walletApi';

const KERALA_DISTRICTS = [
  'Alappuzha',
  'Ernakulam',
  'Idukki',
  'Kannur',
  'Kasaragod',
  'Kollam',
  'Kottayam',
  'Kozhikode',
  'Malappuram',
  'Palakkad',
  'Pathanamthitta',
  'Thiruvananthapuram',
  'Thrissur',
  'Wayanad',
];

export default function Customers() {
  const { user, login } = useAuth();
  const isSuperAdminUser = isMainSuperAdmin(user);
  const canCreateCustomer = canCreateInModule(user);
  const navigate = useNavigate();
  const [customers, setCustomers] = useState([]);

  const normalizedUserRole = String(user?.role || '')
    .toUpperCase()
    .trim()
    .replace(/\s+/g, '_');
  const isAdminOrSuper =
    normalizedUserRole === 'ADMIN' ||
    normalizedUserRole === 'SUPER_ADMIN' ||
    normalizedUserRole === 'SUPERADMIN';

  const handleImpersonateCustomer = async (cust) => {
    if (!cust || !isAdminOrSuper) return;
    const custId = cust.rawId || cust.user_id || cust.id;
    const name = cust.name || cust.full_name || cust.email || `Customer #${custId}`;
    if (!window.confirm(`Open customer profile page as "${name}"?`)) {
      return;
    }
    try {
      const res = await impersonateMemberApi(custId);
      // Backup current admin session
      const adminBackup = {
        user: localStorage.getItem('logo_admin_user'),
        userId: localStorage.getItem('user_id'),
        userCode: localStorage.getItem('user_code'),
        accessToken: getAccessToken(),
        refreshToken: getRefreshToken(),
      };
      localStorage.setItem('admin_session_backup', JSON.stringify(adminBackup));
      localStorage.setItem('is_impersonation', 'true');
      localStorage.setItem(
        'impersonated_user',
        JSON.stringify(res.user || { name, role: res.role, user_code: res.user_code, login_id: res.login_id })
      );

      login(
        res.user || { name, role: res.role, user_code: res.user_code, login_id: res.login_id },
        {
          accessToken: res.access_token,
          refreshToken: res.refresh_token,
        }
      );

      setCustomerSession(res);
      navigate('/dashboard?tab=profile');
    } catch (err) {
      alert(err.message || 'Failed to open customer profile');
    }
  };
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Selected customer for viewing details
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  // Edit customer state
  const [editModalCustomer, setEditModalCustomer] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    email: '',
    district: '',
    city: '',
    status: 'active',
  });
  const [editLoading, setEditLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState({ type: '', text: '' });

  // Wallet modal state
  const [walletModalCustomer, setWalletModalCustomer] = useState(null);
  const [selectedSourceWallet, setSelectedSourceWallet] = useState('added_fund'); // 'added_fund' | 'commission' | 'received_fund'
  const [addedFundBalance, setAddedFundBalance] = useState(() => {
    const saved = localStorage.getItem('admin_added_fund_balance');
    return saved !== null ? parseFloat(saved) : 50000.0;
  });
  const [walletOp, setWalletOp] = useState({ operation: 'credit', amount: '', note: '' });
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletMsg, setWalletMsg] = useState({ type: '', text: '' });

  // Add Customer modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addCustLoading, setAddCustLoading] = useState(false);
  const [addCustError, setAddCustError] = useState('');
  const [showAddPass, setShowAddPass] = useState(false);
  const [showAddConfirmPass, setShowAddConfirmPass] = useState(false);
  const [addCustForm, setAddCustForm] = useState({
    name: '',
    phone: '',
    email: '',
    district: 'Ernakulam',
    city: 'Kochi',
    password: '',
    confirm_password: '',
    cash_in_hand: false,
  });

  const handleAddCustomerSubmit = async (e) => {
    e.preventDefault();
    setAddCustError('');
    const cleanPhone = (addCustForm.phone || '').replace(/[^0-9]/g, '');
    if (!addCustForm.name.trim()) return setAddCustError('Please enter customer full name.');
    if (cleanPhone.length < 10) return setAddCustError('Please enter a valid 10-digit phone number.');
    if (!addCustForm.password || addCustForm.password.length < 4) {
      return setAddCustError('Password must be at least 4 characters.');
    }
    if (addCustForm.password !== addCustForm.confirm_password) {
      return setAddCustError('Passwords do not match.');
    }
    setAddCustLoading(true);
    try {
      const res = await apiFetch('/api/v1/customer/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: addCustForm.name.trim(),
          phone: cleanPhone,
          email: addCustForm.email.trim() ? addCustForm.email.trim().toLowerCase() : null,
          password: addCustForm.password,
          district: addCustForm.district || 'Ernakulam',
          city: addCustForm.city.trim() || addCustForm.district || 'Kochi',
          cash_in_hand: Boolean(addCustForm.cash_in_hand),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof data.detail === 'string' ? data.detail : data.message || 'Failed to create customer');
      }
      const createdLoginId = data?.user?.login_id || data?.login_id || '';
      submitForAdminApproval({
        moduleKey: 'customers',
        moduleLabel: 'Customers',
        user,
        recordIds: [
          data?.user?.id,
          data?.id,
          data?.user?.login_id,
          data?.user?.user_code,
          createdLoginId,
          addCustForm.email.trim().toLowerCase(),
        ],
        title: addCustForm.name.trim(),
        subtitle: `Phone: ${cleanPhone} • ${addCustForm.district || 'Ernakulam'}`,
      });
      setIsAddModalOpen(false);
      setAddCustForm({
        name: '',
        phone: '',
        email: '',
        district: 'Ernakulam',
        city: 'Kochi',
        password: '',
        confirm_password: '',
        cash_in_hand: false,
      });
      setActionMsg({
        type: 'success',
        text: createdLoginId
          ? `Customer created successfully! Login ID: ${createdLoginId}`
          : 'Customer created successfully!',
      });
      await loadCustomers();
    } catch (err) {
      setAddCustError(err.message || 'Failed to create customer');
    } finally {
      setAddCustLoading(false);
    }
  };

  const loadCustomers = async () => {
    setLoading(true);
    try {
      // Fetch users & merchants in parallel so merchant accounts are never listed in Customers
      const [allUsers, allMerchants] = await Promise.all([
        fetchUsersList({ sort: 'desc', limit: 1000 }),
        fetchMerchantsList().catch(() => []),
      ]);
      const merchantUserIds = new Set();
      const merchantEmails = new Set();
      const merchantPhones = new Set();
      (Array.isArray(allMerchants) ? allMerchants : []).forEach((m) => {
        if (m.user_id) merchantUserIds.add(String(m.user_id));
        if (m.email) merchantEmails.add(String(m.email).trim().toLowerCase());
        const ph = String(m.phone || m.phone_number || m.contact_number || '').replace(/\D/g, '').slice(-10);
        if (ph.length === 10) merchantPhones.add(ph);
      });

      // Filter out admin, staff, and merchant users so Customers list shows only genuine customers
      const custList = (allUsers || []).filter((u) => {
        const r = (u.role || '').toUpperCase();
        if (r === 'ADMIN' || r === 'SUPER_ADMIN' || r === 'SUPERADMIN' || r === 'MERCHANT') {
          return false;
        }
        const uid = String(u.rawId || u.id || '');
        const uEmail = String(u.email || '').trim().toLowerCase();
        const uPhone = String(u.phone || '').replace(/\D/g, '').slice(-10);
        if (uid && merchantUserIds.has(uid)) return false;
        if (uEmail && uEmail !== 'n/a' && merchantEmails.has(uEmail)) return false;
        if (uPhone.length === 10 && merchantPhones.has(uPhone)) return false;
        return true;
      });
      setCustomers(filterCreatedByCurrentUser('customers', custList, user));
    } catch (err) {
      console.error('Failed to load customers:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  const handleOpenEditModal = (customer) => {
    setEditModalCustomer(customer);
    setEditForm({
      name: customer.name || '',
      phone: customer.phone || '',
      email: customer.email && customer.email !== 'N/A' ? customer.email : '',
      district: customer.district || customer.city || 'Kannur',
      city: customer.city || customer.district || 'Payyanur',
      status: customer.status === 'suspended' ? 'suspended' : 'active',
    });
    setActionMsg({ type: '', text: '' });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editModalCustomer) return;
    setEditLoading(true);
    setActionMsg({ type: '', text: '' });
    try {
      const cleanId = editModalCustomer.rawId || editModalCustomer.id;
      await updateAdminOrStaffAccount(cleanId, editForm);
      setActionMsg({ type: 'success', text: `✓ Customer ${editForm.name} updated successfully!` });
      setTimeout(() => {
        setEditModalCustomer(null);
        setActionMsg({ type: '', text: '' });
      }, 1200);
      await loadCustomers();
    } catch (err) {
      setActionMsg({ type: 'error', text: err.message || 'Failed to update customer' });
    } finally {
      setEditLoading(false);
    }
  };

  const handleStatusToggle = async (customer) => {
    const cleanId = customer.rawId || customer.id;
    const currStatus = customer.status || (customer.is_active ? 'active' : 'suspended');
    const targetStatus = currStatus === 'active' ? 'suspended' : 'active';
    const confirmMsg = `Are you sure you want to ${targetStatus === 'suspended' ? 'suspend' : 'activate'} ${customer.name}?`;
    if (!window.confirm(confirmMsg)) return;

    try {
      await toggleUserStatus(cleanId, currStatus);
      await loadCustomers();
    } catch (err) {
      alert(err.message || 'Failed to update status');
    }
  };

  const handleDeleteCustomer = async (customer) => {
    const cleanId = customer.rawId || customer.id;
    if (!window.confirm(`Are you sure you want to permanently delete customer "${customer.name}"?`)) {
      return;
    }
    try {
      await deleteAdminOrStaffAccount(cleanId);
      removeStaffSubmissionByRecord('customers', [cleanId, customer.id, customer.login_id, customer.email]);
      await loadCustomers();
    } catch (err) {
      alert(err.message || 'Failed to delete customer');
    }
  };

  // Filtered customer list
  const filteredCustomers = customers.filter((c) => {
    if (isSuperAdminUser && !matchesUserLocation(user, c)) return false;
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      (c.name || '').toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.city || '').toLowerCase().includes(q) ||
      (c.district || '').toLowerCase().includes(q) ||
      (c.login_id || '').toLowerCase().includes(q) ||
      (c.user_code || '').toLowerCase().includes(q);

    const matchesDistrict =
      districtFilter === 'all' ||
      (c.district && c.district.toLowerCase() === districtFilter.toLowerCase()) ||
      (c.city && c.city.toLowerCase() === districtFilter.toLowerCase());

    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && (c.is_active || c.status === 'ACTIVE' || c.status === 'active')) ||
      (statusFilter === 'inactive' && (!c.is_active || c.status === 'INACTIVE' || c.status === 'suspended'));

    return matchesSearch && matchesDistrict && matchesStatus;
  });

  const districts = Array.from(
    new Set(customers.map((c) => c.district || c.city).filter(Boolean))
  ).sort();

  const handleWalletSubmit = async (e) => {
    e.preventDefault();
    const numericAmount = Number(walletOp.amount);
    if (!walletOp.amount || isNaN(numericAmount) || numericAmount <= 0) {
      setWalletMsg({ type: 'error', text: 'Please enter a valid amount in ₹' });
      return;
    }
    if (!walletModalCustomer?.id) {
      setWalletMsg({ type: 'error', text: 'Customer ID not found' });
      return;
    }

    // Check Added Fund balance if chosen as source
    if (selectedSourceWallet === 'added_fund' && numericAmount > addedFundBalance) {
      setWalletMsg({
        type: 'error',
        text: `Insufficient Added Fund balance. Available: ₹${addedFundBalance.toLocaleString('en-IN', {
          minimumFractionDigits: 2,
        })}`,
      });
      return;
    }

    const sourceWalletLabel =
      selectedSourceWallet === 'added_fund'
        ? 'Added Fund'
        : selectedSourceWallet === 'commission'
        ? 'Commission Fund'
        : 'Received Fund';

    setWalletLoading(true);
    setWalletMsg({ type: '', text: '' });
    try {
      let targetUserId = walletModalCustomer.rawId || walletModalCustomer.user_id || walletModalCustomer.userId;
      if (!targetUserId && walletModalCustomer.id) {
        const match = String(walletModalCustomer.id).match(/\d+/);
        if (match) {
          targetUserId = parseInt(match[0], 10);
        }
      } else if (typeof targetUserId === 'string') {
        const match = targetUserId.match(/\d+/);
        if (match) {
          targetUserId = parseInt(match[0], 10);
        }
      }
      targetUserId = Number(targetUserId);

      if (!targetUserId || isNaN(targetUserId)) {
        setWalletMsg({ type: 'error', text: 'Customer numeric ID not found' });
        setWalletLoading(false);
        return;
      }

      const custCode = walletModalCustomer.user_code || `USR_${walletModalCustomer.id}`;

      await adminAdjustWallet({
        user_id: targetUserId,
        operation: 'credit',
        amount: numericAmount,
        claim_mode: true,
        note: walletOp.note.trim()
          ? `${walletOp.note.trim()} (Sent from Admin ${sourceWalletLabel})`
          : `Admin cash sent from ${sourceWalletLabel}`,
      });

      // Deduct from Added Fund if chosen
      if (selectedSourceWallet === 'added_fund') {
        const newBal = Math.max(0, addedFundBalance - numericAmount);
        setAddedFundBalance(newBal);
        localStorage.setItem('admin_added_fund_balance', String(newBal));
      }

      // Record in local cash ledger
      const newCashOutEntry = {
        id: Date.now(),
        transaction_group_id: `SEND-${Date.now()}`,
        movement: 'SENT',
        direction: 'DEBIT',
        user_name: walletModalCustomer.name,
        user_role: 'USER',
        user_email: walletModalCustomer.email || walletModalCustomer.phone,
        type: 'ADMIN_SEND_FUNDS',
        amount: numericAmount,
        description: `Cash sent to ${walletModalCustomer.name} (${custCode}) from ${sourceWalletLabel}${
          walletOp.note ? ': ' + walletOp.note : ''
        }`,
        created_at: new Date().toISOString(),
      };
      const savedCustom = JSON.parse(localStorage.getItem('admin_custom_cash_entries') || '[]');
      savedCustom.unshift(newCashOutEntry);
      localStorage.setItem('admin_custom_cash_entries', JSON.stringify(savedCustom));

      setWalletMsg({
        type: 'success',
        text: `✅ ₹${numericAmount} sent to Redeem section for ${walletModalCustomer.name} from ${sourceWalletLabel}!`,
      });
      setWalletOp({ operation: 'credit', amount: '', note: '' });
      setTimeout(() => {
        setWalletModalCustomer(null);
        setWalletMsg({ type: '', text: '' });
      }, 1500);
    } catch (err) {
      setWalletMsg({ type: 'error', text: err.message || 'Wallet operation failed' });
    } finally {
      setWalletLoading(false);
    }
  };

  const columns = [
    {
      key: 'login_id',
      label: 'Login ID',
      render: (val, row) => (
        <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--primary)' }}>
          {val || row.user_code || `USR_${row.id}`}
        </span>
      ),
    },
    {
      key: 'name',
      label: 'Customer',
      render: (val, row) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #6366F1, #8B5CF6)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: 14,
            }}
          >
            {(val || 'C')[0].toUpperCase()}
          </div>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--text)' }}>{val || 'App Customer'}</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{row.email || '—'}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'phone',
      label: 'Phone',
      render: (val) => (
        <span style={{ fontWeight: 600, color: 'var(--text)' }}>
          {val ? `+91 ${val}` : '—'}
        </span>
      ),
    },
    {
      key: 'district',
      label: 'Location',
      render: (_, row) => (
        <div style={{ fontSize: 13, color: 'var(--text)' }}>
          <div>📍 {row.city || row.district || 'Kerala'}</div>
          {row.district && row.city && row.district !== row.city && (
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{row.district}</div>
          )}
        </div>
      ),
    },
    {
      key: 'created_at',
      label: 'Joined',
      render: (val) => (
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          {val ? new Date(val).toLocaleDateString('en-IN') : 'Recent'}
        </span>
      ),
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (val, row) => {
        if (hasPendingStaffSubmission('customers', row)) {
          return <StatusBadge status="pending" />;
        }
        const isActive = val !== false && row.status !== 'INACTIVE' && row.status !== 'suspended';
        return <StatusBadge status={isActive ? 'active' : 'suspended'} />;
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      sortable: false,
      render: (_, row) => {
        const isActive = row.status === 'active' || (row.is_active !== false && row.status !== 'INACTIVE' && row.status !== 'suspended');
        const canModifyRow = isSuperAdminUser || canStaffEditOrDeleteRow('customers', row, user);
        return (
          <div style={{ display: 'flex', gap: 6 }} onClick={(e) => e.stopPropagation()}>
            <button
              className="btn btn-outline btn-sm btn-icon"
              title="View Customer Details"
              onClick={() => setSelectedCustomer(row)}
            >
              <HiOutlineEye />
            </button>
            {canModifyRow && (
              <>
                <button
                  className="btn btn-outline btn-sm btn-icon"
                  title="Edit Customer"
                  style={{ color: 'var(--primary)', borderColor: 'var(--primary-light)' }}
                  onClick={() => handleOpenEditModal(row)}
                >
                  <HiOutlinePencil />
                </button>
                {isSuperAdminUser && (
                  <>
                    {isAdminOrSuper && (
                      <button
                        className="btn btn-outline btn-sm btn-icon"
                        title="Login as Customer (Impersonate Account)"
                        style={{
                          color: '#6D28D9',
                          borderColor: '#C4B5FD',
                          background: '#F5F3FF',
                        }}
                        onClick={() => handleImpersonateCustomer(row)}
                      >
                        <HiOutlineLogin />
                      </button>
                    )}
                    <button
                      className="btn btn-outline btn-sm btn-icon"
                      title="Customer Wallet (Send Cash / Credit)"
                      style={{ color: '#059669', borderColor: '#A7F3D0' }}
                      onClick={() => {
                        setWalletModalCustomer(row);
                        setWalletOp({ operation: 'credit', amount: '', note: '' });
                        setWalletMsg({ type: '', text: '' });
                      }}
                    >
                      <HiOutlineCreditCard />
                    </button>
                    {isActive ? (
                      <button
                        className="btn btn-outline btn-sm btn-icon"
                        title="Suspend Customer"
                        style={{ color: 'var(--danger)', borderColor: '#FCA5A5' }}
                        onClick={() => handleStatusToggle(row)}
                      >
                        <HiOutlineBan />
                      </button>
                    ) : (
                      <button
                        className="btn btn-outline btn-sm btn-icon"
                        title="Activate Customer"
                        style={{ color: 'var(--success)', borderColor: '#86EFAC' }}
                        onClick={() => handleStatusToggle(row)}
                      >
                        <HiOutlineCheckCircle />
                      </button>
                    )}
                  </>
                )}
                <button
                  className="btn btn-outline btn-sm btn-icon"
                  title="Delete Customer"
                  style={{ color: '#EF4444', borderColor: '#FCA5A5' }}
                  onClick={() => handleDeleteCustomer(row)}
                >
                  <HiOutlineTrash />
                </button>
              </>
            )}
          </div>
        );
      },
    },
  ];

  // Distinct districts combining active customers and Kerala districts
  const allDistrictsList = Array.from(
    new Set([...KERALA_DISTRICTS, ...customers.map((c) => c.district || c.city).filter(Boolean)])
  ).sort();

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} style={{ paddingBottom: 60 }}>
      <PageHeader
        title="Customers"
        subtitle="View, search, and manage registered mobile application users and customer wallets"
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {canCreateCustomer && (
            <button
              className="btn btn-primary"
              onClick={() => {
                setAddCustError('');
                setIsAddModalOpen(true);
              }}
              title="Create new customer account"
            >
              <HiOutlinePlus /> Add Customer
            </button>
          )}
          <button className="btn btn-outline" onClick={loadCustomers} title="Refresh customer list">
            <HiOutlineRefresh /> Refresh
          </button>
        </div>
      </PageHeader>

      {/* Overview Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 20 }}>
        <div className="card" style={{ padding: 18, borderRadius: 12, display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: '#EEF2FF', color: '#4F46E5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>
            <HiOutlineUserGroup />
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>Total Customers</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text)' }}>{customers.length}</div>
          </div>
        </div>

        <div className="card" style={{ padding: 18, borderRadius: 12, display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: '#ECFDF5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>
            <HiOutlineCheckCircle />
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>Active Users</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: '#059669' }}>
              {customers.filter((c) => c.is_active !== false && c.status !== 'INACTIVE' && c.status !== 'suspended').length}
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: 18, borderRadius: 12, display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: '#F5F3FF', color: '#7C3AED', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>
            <HiOutlineLocationMarker />
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>Districts Covered</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: '#7C3AED' }}>{allDistrictsList.length}</div>
          </div>
        </div>
      </div>

      {/* Modern Filter and Search Bar */}
      <div
        className="card"
        style={{
          padding: '14px 18px',
          marginBottom: 20,
          borderRadius: 14,
          boxShadow: '0 2px 10px rgba(0,0,0,0.04)',
          border: '1px solid #E2E8F0',
          background: '#FFFFFF',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
          {/* District Dropdown with Location Icon */}
          <div
            style={{
              minWidth: 180,
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <HiOutlineLocationMarker
              style={{
                position: 'absolute',
                left: 12,
                color: '#7C3AED',
                fontSize: 17,
                pointerEvents: 'none',
                zIndex: 2,
              }}
            />
            <select
              className="form-select"
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              style={{
                paddingLeft: 34,
                borderRadius: 10,
                border: '1.5px solid #E2E8F0',
                background: '#F8FAFC',
                fontWeight: 600,
                fontSize: 13,
                height: 42,
                color: '#1E293B',
                cursor: 'pointer',
              }}
            >
              <option value="all">📍 All Districts</option>
              {allDistrictsList.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {/* Status Dropdown with Check Icon */}
          <div
            style={{
              minWidth: 150,
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <HiOutlineFilter
              style={{
                position: 'absolute',
                left: 12,
                color: '#059669',
                fontSize: 16,
                pointerEvents: 'none',
                zIndex: 2,
              }}
            />
            <select
              className="form-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{
                paddingLeft: 34,
                borderRadius: 10,
                border: '1.5px solid #E2E8F0',
                background: '#F8FAFC',
                fontWeight: 600,
                fontSize: 13,
                height: 42,
                color: '#1E293B',
                cursor: 'pointer',
              }}
            >
              <option value="all">⚡ All Status</option>
              <option value="active">Active Only</option>
              <option value="inactive">Suspended Only</option>
            </select>
          </div>
        </div>
      </div>

      {/* Customers Data Table */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
          <CircularSpinner size={36} />
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={filteredCustomers}
          keyField="id"
          emptyMessage="No registered customers found"
        />
      )}

      {/* Customer Details Modal */}
      {selectedCustomer && (
        <Modal
          isOpen={!!selectedCustomer}
          onClose={() => setSelectedCustomer(null)}
          title={`Customer Profile — ${selectedCustomer.name || 'User'}`}
          maxWidth="500px"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, paddingBottom: 14, borderBottom: '1px solid var(--border)' }}>
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #6366F1, #8B5CF6)',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: 22,
                }}
              >
                {(selectedCustomer.name || 'C')[0].toUpperCase()}
              </div>
              <div>
                <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--text)' }}>
                  {selectedCustomer.name}
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                  {selectedCustomer.login_id || selectedCustomer.user_code || `USR_${selectedCustomer.id}`}
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div style={{ background: '#F8FAFC', padding: 12, borderRadius: 8 }}>
                <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Phone</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', marginTop: 2 }}>
                  {selectedCustomer.phone ? `+91 ${selectedCustomer.phone}` : '—'}
                </div>
              </div>
              <div style={{ background: '#F8FAFC', padding: 12, borderRadius: 8 }}>
                <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Email</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', marginTop: 2, wordBreak: 'break-all' }}>
                  {selectedCustomer.email || '—'}
                </div>
              </div>
              <div style={{ background: '#F8FAFC', padding: 12, borderRadius: 8 }}>
                <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>District / City</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#0F172A', marginTop: 2 }}>
                  {selectedCustomer.city || selectedCustomer.district || 'Kerala'}
                </div>
              </div>
              <div style={{ background: '#F8FAFC', padding: 12, borderRadius: 8 }}>
                <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600 }}>Account Status</div>
                <div style={{ marginTop: 4 }}>
                  <StatusBadge status={selectedCustomer.is_active !== false ? 'active' : 'suspended'} />
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 14 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setWalletModalCustomer(selectedCustomer);
                  setSelectedCustomer(null);
                  setWalletOp({ operation: 'credit', amount: '', note: '' });
                }}
              >
                💳 Adjust Customer Wallet
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Customer Wallet Modal */}
      {walletModalCustomer && (
        <Modal
          isOpen={!!walletModalCustomer}
          onClose={() => setWalletModalCustomer(null)}
          title={`💳 Wallet — ${walletModalCustomer.name || 'Customer'}`}
          maxWidth="500px"
        >
          <form onSubmit={handleWalletSubmit}>
            <div style={{ marginBottom: 16, background: '#F8FAFC', padding: '12px 16px', borderRadius: 10, border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: 13, color: '#64748B' }}>Customer Account:</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#0F172A', marginTop: 2 }}>
                {walletModalCustomer.name}
              </div>
              <div style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>
                ID: <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{walletModalCustomer.user_code || `USR_${walletModalCustomer.id}`}</span> | Phone: {walletModalCustomer.phone || '—'}
              </div>
            </div>

            {walletMsg.text && (
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: 8,
                  marginBottom: 16,
                  fontSize: 13,
                  fontWeight: 600,
                  background: walletMsg.type === 'error' ? '#FEE2E2' : '#DCFCE7',
                  color: walletMsg.type === 'error' ? '#991B1B' : '#166534',
                  border: `1px solid ${walletMsg.type === 'error' ? '#FCA5A5' : '#86EFAC'}`,
                }}
              >
                {walletMsg.text}
              </div>
            )}

            {/* Step: Choose Source Admin Wallet */}
            <div style={{ marginBottom: 18 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#334155', marginBottom: 8 }}>
                Deduct From Which Admin Wallet?
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                {/* Option A: Added Fund */}
                <div
                  onClick={() => setSelectedSourceWallet('added_fund')}
                  style={{
                    padding: '12px 10px',
                    borderRadius: 10,
                    border: `2px solid ${selectedSourceWallet === 'added_fund' ? '#4F46E5' : '#E2E8F0'}`,
                    background: selectedSourceWallet === 'added_fund' ? '#EEF2FF' : '#FFFFFF',
                    cursor: 'pointer',
                    textAlign: 'center',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#4F46E5', textTransform: 'uppercase' }}>
                    🟣 Added Fund
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 900, color: '#1E1B4B', marginTop: 4 }}>
                    ₹{Number(addedFundBalance || 0).toFixed(2)}
                  </div>
                  <div style={{ fontSize: 10, color: '#6366F1', marginTop: 2 }}>Admin Capital</div>
                </div>

                {/* Option B: Commission Fund */}
                <div
                  onClick={() => setSelectedSourceWallet('commission')}
                  style={{
                    padding: '12px 10px',
                    borderRadius: 10,
                    border: `2px solid ${selectedSourceWallet === 'commission' ? '#0284C7' : '#E2E8F0'}`,
                    background: selectedSourceWallet === 'commission' ? '#F0F9FF' : '#FFFFFF',
                    cursor: 'pointer',
                    textAlign: 'center',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#0284C7', textTransform: 'uppercase' }}>
                    🔵 Commission
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 900, color: '#0C4A6E', marginTop: 4 }}>
                    Platform Fee
                  </div>
                  <div style={{ fontSize: 10, color: '#0284C7', marginTop: 2 }}>Earnings</div>
                </div>

                {/* Option C: Received Fund */}
                <div
                  onClick={() => setSelectedSourceWallet('received_fund')}
                  style={{
                    padding: '12px 10px',
                    borderRadius: 10,
                    border: `2px solid ${selectedSourceWallet === 'received_fund' ? '#059669' : '#E2E8F0'}`,
                    background: selectedSourceWallet === 'received_fund' ? '#ECFDF5' : '#FFFFFF',
                    cursor: 'pointer',
                    textAlign: 'center',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#059669', textTransform: 'uppercase' }}>
                    🟢 Received Fund
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 900, color: '#064E3B', marginTop: 4 }}>
                    User Inflows
                  </div>
                  <div style={{ fontSize: 10, color: '#059669', marginTop: 2 }}>Payout Reserve</div>
                </div>
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label" style={{ fontWeight: 600, fontSize: 13 }}>Amount to Send (₹) *</label>
              <input
                type="number"
                step="any"
                min="1"
                placeholder="e.g. 100"
                className="form-input"
                style={{ fontSize: 16, fontWeight: 700 }}
                value={walletOp.amount}
                onChange={(e) => setWalletOp({ ...walletOp, amount: e.target.value })}
                required
              />
              <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                {[100, 200, 500, 1000, 2000, 5000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setWalletOp({ ...walletOp, amount: String(amt) })}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 11.5,
                      fontWeight: 700,
                      background: Number(walletOp.amount) === amt ? '#EEF2FF' : '#F1F5F9',
                      border: `1px solid ${Number(walletOp.amount) === amt ? '#6366F1' : '#E2E8F0'}`,
                      color: Number(walletOp.amount) === amt ? '#4F46E5' : '#475569',
                      cursor: 'pointer',
                    }}
                  >
                    +₹{amt.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 20 }}>
              <label className="form-label" style={{ fontWeight: 600, fontSize: 13 }}>Note / Description (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Promotional cashback / Customer loyalty reward"
                className="form-input"
                value={walletOp.note}
                onChange={(e) => setWalletOp({ ...walletOp, note: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setWalletModalCustomer(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={walletLoading}
                style={{
                  background: '#059669',
                  borderColor: '#059669',
                }}
              >
                {walletLoading
                  ? 'Processing...'
                  : `Send ₹${walletOp.amount || '0'} to Customer`}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Customer Modal */}
      {editModalCustomer && (
        <Modal
          isOpen={!!editModalCustomer}
          onClose={() => setEditModalCustomer(null)}
          title={`✏️ Edit Customer — ${editModalCustomer.name || 'User'}`}
          maxWidth="520px"
        >
          <form onSubmit={handleEditSubmit}>
            {actionMsg.text && (
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: 8,
                  marginBottom: 16,
                  fontSize: 13,
                  fontWeight: 600,
                  background: actionMsg.type === 'error' ? '#FEE2E2' : '#DCFCE7',
                  color: actionMsg.type === 'error' ? '#991B1B' : '#166534',
                  border: `1px solid ${actionMsg.type === 'error' ? '#FCA5A5' : '#86EFAC'}`,
                }}
              >
                {actionMsg.text}
              </div>
            )}

            <div className="form-group" style={{ marginBottom: 14 }}>
              <label className="form-label" style={{ fontWeight: 600, fontSize: 13 }}>Full Name *</label>
              <input
                type="text"
                className="form-input"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                required
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 600, fontSize: 13 }}>Phone Number</label>
                <input
                  type="text"
                  className="form-input"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 600, fontSize: 13 }}>Email Address</label>
                <input
                  type="email"
                  className="form-input"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 600, fontSize: 13 }}>District</label>
                <select
                  className="form-select"
                  value={editForm.district}
                  onChange={(e) => setEditForm({ ...editForm, district: e.target.value })}
                >
                  {KERALA_DISTRICTS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 600, fontSize: 13 }}>City / Town</label>
                <input
                  type="text"
                  className="form-input"
                  value={editForm.city}
                  onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 20 }}>
              <label className="form-label" style={{ fontWeight: 600, fontSize: 13 }}>Account Status</label>
              <select
                className="form-select"
                value={editForm.status}
                onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setEditModalCustomer(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={editLoading}
              >
                {editLoading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {/* Add Customer Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => !addCustLoading && setIsAddModalOpen(false)}
        title="Add New Customer"
        maxWidth={560}
      >
        <form onSubmit={handleAddCustomerSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {addCustError && (
            <div style={{ padding: '10px 12px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 13, fontWeight: 600 }}>
              {addCustError}
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 4 }}>Full Name *</label>
              <input
                type="text"
                required
                className="form-input"
                placeholder="e.g. Rahul Nair"
                value={addCustForm.name}
                onChange={(e) => setAddCustForm({ ...addCustForm, name: e.target.value })}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 4 }}>Phone Number *</label>
              <input
                type="tel"
                required
                maxLength={10}
                className="form-input"
                placeholder="10-digit mobile number"
                value={addCustForm.phone}
                onChange={(e) => setAddCustForm({ ...addCustForm, phone: e.target.value.replace(/[^0-9]/g, '') })}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 4 }}>Email Address (Optional)</label>
            <input
              type="email"
              className="form-input"
              placeholder="customer@example.com"
              value={addCustForm.email}
              onChange={(e) => setAddCustForm({ ...addCustForm, email: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 4 }}>District *</label>
              <select
                className="form-input"
                value={addCustForm.district}
                onChange={(e) => setAddCustForm({ ...addCustForm, district: e.target.value })}
              >
                {KERALA_DISTRICTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 4 }}>City / Town *</label>
              <input
                type="text"
                required
                className="form-input"
                placeholder="e.g. Kochi"
                value={addCustForm.city}
                onChange={(e) => setAddCustForm({ ...addCustForm, city: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 4 }}>Password *</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showAddPass ? 'text' : 'password'}
                  required
                  minLength={4}
                  className="form-input"
                  style={{ paddingRight: 36 }}
                  placeholder="Min 4 characters"
                  value={addCustForm.password}
                  onChange={(e) => setAddCustForm({ ...addCustForm, password: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setShowAddPass((v) => !v)}
                  style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748B' }}
                >
                  {showAddPass ? <HiOutlineEyeOff size={16} /> : <HiOutlineEye size={16} />}
                </button>
              </div>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 4 }}>Confirm Password *</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showAddConfirmPass ? 'text' : 'password'}
                  required
                  minLength={4}
                  className="form-input"
                  style={{ paddingRight: 36 }}
                  placeholder="Re-enter password"
                  value={addCustForm.confirm_password}
                  onChange={(e) => setAddCustForm({ ...addCustForm, confirm_password: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setShowAddConfirmPass((v) => !v)}
                  style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748B' }}
                >
                  {showAddConfirmPass ? <HiOutlineEyeOff size={16} /> : <HiOutlineEye size={16} />}
                </button>
              </div>
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={addCustForm.cash_in_hand}
              onChange={(e) => setAddCustForm({ ...addCustForm, cash_in_hand: e.target.checked })}
            />
            <span>Cash in hand</span>
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <button type="button" className="btn btn-outline" onClick={() => setIsAddModalOpen(false)} disabled={addCustLoading}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={addCustLoading}>
              {addCustLoading ? 'Creating...' : 'Create Customer'}
            </button>
          </div>
        </form>
      </Modal>
    </motion.div>
  );
}
