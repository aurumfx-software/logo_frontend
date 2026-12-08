import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HiOutlineEye,
  HiOutlineBan,
  HiOutlineMail,
  HiOutlineUserAdd,
  HiOutlineShieldCheck,
  HiOutlineCheckCircle,
  HiOutlineX,
  HiOutlineBadgeCheck,
  HiOutlineLockClosed,
  HiOutlineCheck,
  HiOutlineUserGroup,
  HiOutlineCog,
  HiOutlineTrash,
  HiOutlinePencil,
  HiOutlineLogin,
} from 'react-icons/hi';
import { useLocation, useNavigate } from 'react-router-dom';
import PageHeader from '../components/UI/PageHeader';
import DataTable from '../components/UI/DataTable';
import StatusBadge from '../components/UI/StatusBadge';
import MultiSelectLocationPicker from '../components/UI/MultiSelectLocationPicker';
import CircularSpinner from '../components/UI/CircularSpinner';
import { useAuth } from '../context/AuthContext';
import { createAdminOrStaffAccount, fetchUsersList, toggleUserStatus, deleteAdminOrStaffAccount, updateAdminOrStaffAccount, impersonateMemberApi, STAFF_TYPES, getStaffTypeLabel } from '../api/userApi';
import { getAccessToken, getRefreshToken } from '../api/apiClient';
import { uploadMerchantMedia } from '../api/merchantApi';
import { toggleUserSellerPermission } from '../api/productApi';
import { getStaffPermissions, saveStaffPermissions, MODULE_NAMES, isAdmin, isMainSuperAdmin, getDefaultPortalRoute, canCreateInModule, recordCreatedByUser, filterCreatedByCurrentUser } from '../utils/rbac';
import {
  STATE_DISTRICT_REGIONS,
  DEFAULT_STATE,
  DEFAULT_DISTRICT,
  getStateForDistrict,
  getStatesList,
  getDistrictsForState,
  getCitiesForDistrict,
  getDistrictsForStates,
  getCitiesForDistricts,
} from '../utils/locations';

export default function Users() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, login } = useAuth();
  const isUserAdmin = isAdmin(user);
  const isSuperAdminUser = isMainSuperAdmin(user);
  const canCreateAccount = canCreateInModule(user);
  const [uploadingAadhaar, setUploadingAadhaar] = useState({});

  const handleAadhaarUpload = async (file, field, isEdit = false) => {
    if (!file) return;
    const key = `${isEdit ? 'edit' : 'create'}_${field}`;
    setUploadingAadhaar((prev) => ({ ...prev, [key]: true }));
    try {
      const res = await uploadMerchantMedia(file, 'kyc');
      const url = res?.url || res?.secure_url || res?.file_url || '';
      if (!url) throw new Error('Upload succeeded but no URL was returned.');
      if (isEdit) {
        setEditFormData((prev) => ({ ...prev, [field]: url }));
      } else {
        setFormData((prev) => ({ ...prev, [field]: url }));
      }
      showToast('Aadhaar photo uploaded successfully.');
    } catch (err) {
      showToast(`Upload failed: ${err.message || 'Could not upload image'}`);
    } finally {
      setUploadingAadhaar((prev) => ({ ...prev, [key]: false }));
    }
  };

  const handleImpersonateAccount = async (row) => {
    if (!row || !isUserAdmin) return;
    const targetId = row.rawId || row.id;
    const displayName = row.name || row.email || `Account #${targetId}`;
    if (!window.confirm(`Switch into "${displayName}" (${row.role}) account?`)) {
      return;
    }
    try {
      const res = await impersonateMemberApi(targetId);
      const adminBackup = {
        user: localStorage.getItem('logo_admin_user'),
        userId: localStorage.getItem('user_id'),
        userCode: localStorage.getItem('user_code'),
        accessToken: getAccessToken(),
        refreshToken: getRefreshToken(),
      };
      localStorage.setItem('admin_session_backup', JSON.stringify(adminBackup));
      localStorage.setItem('is_impersonation', 'true');
      const targetRole = String(res.role || res.user?.role || row.role || '').toUpperCase();
      const isPortalStaffAccount =
        targetRole !== 'MERCHANT' &&
        Boolean(
          row.staff_type ||
            res.user?.staff_type ||
            ['ADMIN', 'STAFF'].includes(targetRole) ||
            (Array.isArray(res.user?.module_access) && res.user.module_access.length > 0) ||
            String(row.user_code || row.id || '').startsWith('FLS_') ||
            String(row.user_code || row.id || '').startsWith('ADM_')
        );

      const impersonatedObj = {
        ...(res.user || {
          name: displayName,
          role: res.role,
          user_code: res.user_code,
          login_id: res.login_id,
          staff_type: row.staff_type || null,
          module_access: row.module_access || row.moduleAccess || [],
        }),
        staff_type: res.user?.staff_type || row.staff_type || null,
        is_portal_staff: isPortalStaffAccount,
      };

      localStorage.setItem('impersonated_user', JSON.stringify(impersonatedObj));
      login(impersonatedObj, {
        accessToken: res.access_token,
        refreshToken: res.refresh_token,
      });
      showToast(`Now viewing as ${displayName}`);
      navigate(isPortalStaffAccount ? getDefaultPortalRoute(impersonatedObj) : '/dashboard');
    } catch (err) {
      showToast(err.message || 'Failed to impersonate account');
    }
  };

  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'admins' | 'staff' | 'permissions'
  const [activeStaffType, setActiveStaffType] = useState('all'); // 'all' | 'UNASSIGNED' | STAFF_TYPES[].value
  const [allUsersCache, setAllUsersCache] = useState([]);
  const [data, setData] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [detailUser, setDetailUser] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [modalError, setModalError] = useState('');

  // Edit User Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [editFormData, setEditFormData] = useState({ id: '', rawId: '', name: '', email: '', phone: '', states: [DEFAULT_STATE], districts: [DEFAULT_DISTRICT], regions: [], status: 'active', role: 'Staff' });
  const [editModalError, setEditModalError] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  // Staff Dynamic Permissions State (Controlled by Admin)
  const [staffPermissions, setStaffPermissionsState] = useState(() => getStaffPermissions());

  // Auto-generate a staff user code
  const generateUserCode = (role = 'Admin') => {
    const prefix = role === 'Admin' ? 'ADM' : 'STF';
    const ts = Date.now().toString(36).toUpperCase().slice(-4);
    const rand = Math.random().toString(36).toUpperCase().slice(2, 5);
    return `${prefix}-${ts}${rand}`;
  };

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    house_phone: '',
    address: '',
    place: '',
    aadhar_number: '',
    aadhar_front_url: '',
    aadhar_back_url: '',
    role: 'FIELD_STAFF',
    staff_type: 'FIELD_CEO',
    states: [DEFAULT_STATE],
    districts: [DEFAULT_DISTRICT],
    regions: [],                  // multi-select cities
    userCode: generateUserCode('Staff'), // auto-generated
    password: '',
    sendEmail: true,              // send credentials to email
    moduleAccess: {},             // per-user module visibility overrides
  });

  // Load users on mount & when activeStaffType changes (Staff & Admin roles only; exclude Merchants & plain Customers)
  const isStaffOrAdminRow = (u) => {
    if (!u) return false;
    const r = String(u.role || '').toUpperCase().trim();
    if (r === 'MERCHANT') return false;
    if (['ADMIN', 'SUPER_ADMIN', 'SUPER ADMIN', 'SUPERADMIN', 'STAFF'].includes(r)) return true;
    if (u.staff_type) return true;
    if (Array.isArray(u.module_access) && u.module_access.length > 0) return true;
    return false;
  };

  useEffect(() => {
    async function loadUsers() {
      try {
        setLoadingUsers(true);
        const apiUsers = await fetchUsersList({ limit: 1000 });
        const rawList = (Array.isArray(apiUsers) ? apiUsers : []).filter(isStaffOrAdminRow);
        const list = filterCreatedByCurrentUser('users', rawList, user);
        setAllUsersCache(list);
        if (activeStaffType === 'all') {
          setData(list);
        } else if (activeStaffType === 'UNASSIGNED') {
          setData(list.filter((u) => !u.staff_type));
        } else {
          setData(list.filter((u) => u.staff_type === activeStaffType));
        }
      } catch (err) {
        console.warn('Backend users list error:', err);
        setData([]);
      } finally {
        setLoadingUsers(false);
      }
    }
    loadUsers();
  }, [activeStaffType]);

  // Handle URL query parameters for modal
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('addAdmin') === 'true' || params.get('addRole') === 'admin') {
      setFormData((prev) => ({ ...prev, role: 'Admin', userCode: generateUserCode('Admin') }));
      setIsAddModalOpen(true);
    } else if (params.get('addFieldStaff') === 'true' || params.get('addRole') === 'staff') {
      setFormData((prev) => ({ ...prev, role: 'Staff', userCode: generateUserCode('Staff') }));
      setIsAddModalOpen(true);
    }
  }, [location]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 4000);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleToggleStaffPermission = (moduleKey) => {
    if (!isUserAdmin) {
      showToast('Only Admin has permission to modify Staff access settings.');
      return;
    }
    const updated = {
      ...staffPermissions,
      [moduleKey]: !staffPermissions[moduleKey],
    };
    setStaffPermissionsState(updated);
    saveStaffPermissions(updated);
    const modLabel = MODULE_NAMES.find((m) => m.key === moduleKey)?.label || moduleKey;
    showToast(`Staff access for "${modLabel}" is now ${updated[moduleKey] ? 'ENABLED' : 'DISABLED'}`);
  };

  const applyPermissionPreset = (presetType) => {
    if (!isUserAdmin) return;
    let newPerms = { ...staffPermissions };
    if (presetType === 'all') {
      MODULE_NAMES.forEach((m) => {
        newPerms[m.key] = true;
      });
      showToast('All modules ENABLED for Staff role');
    } else if (presetType === 'minimal') {
      MODULE_NAMES.forEach((m) => {
        newPerms[m.key] = m.key === 'dashboard' || m.key === 'merchants';
      });
      showToast('Minimal Access preset applied to Staff role');
    } else if (presetType === 'standard') {
      MODULE_NAMES.forEach((m) => {
        newPerms[m.key] = ['dashboard', 'merchants', 'categories', 'geography', 'reports'].includes(m.key);
      });
      showToast('Standard Staff Access preset applied');
    }
    setStaffPermissionsState(newPerms);
    saveStaffPermissions(newPerms);
  };

  const handleAddAccountSubmit = async (e) => {
    e.preventDefault();
    setModalError('');

    if (!formData.name || !formData.email) {
      setModalError('Please enter both name and email address.');
      return;
    }

    const selectedStates = (formData.states && formData.states.length > 0) ? formData.states : [DEFAULT_STATE];
    const selectedDistricts = (formData.districts && formData.districts.length > 0) ? formData.districts : [DEFAULT_DISTRICT];
    const regionLabel = formData.regions.length > 0 ? formData.regions.join(', ') : selectedDistricts.join(', ');

    const effectiveModuleAccess = MODULE_NAMES.filter((mod) =>
      formData.moduleAccess.hasOwnProperty(mod.key)
        ? Boolean(formData.moduleAccess[mod.key])
        : Boolean(staffPermissions[mod.key])
    ).map((m) => m.key);

    const payload = {
      name: formData.name,
      email: formData.email,
      phone: formData.phone,
      house_phone: formData.house_phone?.trim() || null,
      address: formData.address?.trim() || null,
      place: formData.place?.trim() || null,
      aadhar_number: formData.aadhar_number?.trim() || null,
      aadhar_front_url: formData.aadhar_front_url || null,
      aadhar_back_url: formData.aadhar_back_url || null,
      role: formData.role || 'FIELD_STAFF',
      staff_type: formData.staff_type || null,
      password: formData.password || 'Password123!',
      city: regionLabel,
      district: selectedDistricts.join(', '),
      state: selectedStates.join(', '),
      states: selectedStates,
      districts: selectedDistricts,
      regions: formData.regions,
      userCode: formData.userCode,
      sendEmail: formData.sendEmail,
      module_access: effectiveModuleAccess,
      moduleAccess: effectiveModuleAccess,
    };

    setIsSubmitting(true);
    try {
      const newAccount = await createAdminOrStaffAccount(payload);
      recordCreatedByUser('users', user, [
        newAccount?.rawId,
        newAccount?.id,
        newAccount?.user_code,
        newAccount?.login_id,
        newAccount?.email,
      ]);
      setAllUsersCache((prev) => [newAccount, ...prev]);
      if (
        activeStaffType === 'all' ||
        (activeStaffType === 'UNASSIGNED' && !newAccount.staff_type) ||
        activeStaffType === newAccount.staff_type
      ) {
        setData((prev) => [newAccount, ...prev]);
      }
      setIsAddModalOpen(false);
      const typeLabel = getStaffTypeLabel(formData.staff_type);
      showToast(`✅ ${typeLabel} "${formData.name}" created successfully!`);
      setFormData({
        name: '',
        email: '',
        phone: '',
        house_phone: '',
        address: '',
        place: '',
        aadhar_number: '',
        aadhar_front_url: '',
        aadhar_back_url: '',
        role: 'FIELD_STAFF',
        staff_type: activeStaffType !== 'all' && activeStaffType !== 'UNASSIGNED' ? activeStaffType : 'FIELD_CEO',
        states: [DEFAULT_STATE],
        districts: [DEFAULT_DISTRICT],
        regions: [],
        userCode: generateUserCode('Staff'),
        password: '',
        sendEmail: true,
        moduleAccess: {},
      });
    } catch (err) {
      console.error('Failed to create account:', err);
      const errorMsg = err.message || 'Failed to create account. Please check inputs and server connection.';
      setModalError(errorMsg);
      showToast(`❌ Creation failed: ${errorMsg}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteAccount = async (row) => {
    const roleLower = (row.role || '').toLowerCase();
    if (roleLower.includes('admin')) {
      showToast('❌ Admin accounts cannot be deleted.');
      return;
    }

    if (!window.confirm(`Are you sure you want to delete staff account "${row.name}" (${row.email})?`)) {
      return;
    }

    try {
      if (row.rawId || row.id) {
        await deleteAdminOrStaffAccount(row.rawId || row.id);
      }
      setData((prev) => prev.filter((u) => u.id !== row.id));
      showToast(`🗑️ Staff account "${row.name}" deleted successfully.`);
    } catch (err) {
      console.error('Delete account error:', err);
      setData((prev) => prev.filter((u) => u.id !== row.id));
      showToast(`🗑️ Staff account "${row.name}" removed.`);
    }
  };

  const handleToggleSeller = async (row) => {
    const rawId = row.rawId || row.id;
    const current = Boolean(row.can_sell_products || row.is_subscriber);
    try {
      await toggleUserSellerPermission(rawId, {
        can_sell_products: !current,
        is_subscriber: !current,
      });
      setData((prev) =>
        prev.map((u) =>
          (u.id === row.id || u.rawId === rawId)
            ? { ...u, can_sell_products: !current, is_subscriber: !current }
            : u
        )
      );
      showToast(!current ? `⭐ ₹500 Seller Access ALLOWED for ${row.name}` : `Seller Access DENIED for ${row.name}`);
    } catch (err) {
      showToast(err.message || 'Could not update seller permission');
    }
  };

  const handleOpenEditModal = (userRow) => {
    setEditingUser(userRow);
    const resolvedDistricts = Array.isArray(userRow.districts) && userRow.districts.length > 0
      ? userRow.districts
      : userRow.district
      ? userRow.district.split(',').map(s => s.trim())
      : [DEFAULT_DISTRICT];

    const resolvedStates = Array.isArray(userRow.states) && userRow.states.length > 0
      ? userRow.states
      : userRow.state
      ? userRow.state.split(',').map(s => s.trim())
      : [getStateForDistrict(resolvedDistricts[0], DEFAULT_STATE)];

    const resolvedRegions = Array.isArray(userRow.regions)
      ? userRow.regions
      : userRow.city
      ? userRow.city.split(',').map((s) => s.trim())
      : [];

    const rawMods = userRow.moduleAccess || userRow.module_access;
    const normalizedModuleAccess = {};
    if (Array.isArray(rawMods)) {
      MODULE_NAMES.forEach((m) => {
        normalizedModuleAccess[m.key] = rawMods.includes(m.key);
      });
    } else if (rawMods && typeof rawMods === 'object') {
      Object.assign(normalizedModuleAccess, rawMods);
    }

    setEditFormData({
      id: userRow.id || '',
      rawId: userRow.rawId || userRow.id || '',
      name: userRow.name || '',
      email: userRow.email || '',
      phone: userRow.phone && userRow.phone !== 'N/A' ? userRow.phone : '',
      house_phone: userRow.house_phone || '',
      address: userRow.address || '',
      place: userRow.place || '',
      aadhar_number: userRow.aadhar_number || '',
      aadhar_front_url: userRow.aadhar_front_url || '',
      aadhar_back_url: userRow.aadhar_back_url || '',
      states: resolvedStates,
      districts: resolvedDistricts,
      regions: resolvedRegions,
      city: userRow.city || '',
      status: userRow.status || 'active',
      role: (() => {
        const r = String(userRow.role || '').toUpperCase();
        if (r.includes('ADMIN')) return 'ADMIN';
        if (r.includes('MERCHANT')) return 'MERCHANT';
        return 'FIELD_STAFF';
      })(),
      staff_type: userRow.staff_type || '',
      userCode: userRow.user_code || userRow.userCode || userRow.id || '',
      moduleAccess: normalizedModuleAccess,
    });
    setEditModalError('');
    setIsEditModalOpen(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setEditModalError('');

    if (!editFormData.name.trim() || !editFormData.email.trim()) {
      setEditModalError('Name and email are required fields.');
      return;
    }

    const selectedStates = (editFormData.states && editFormData.states.length > 0) ? editFormData.states : [DEFAULT_STATE];
    const selectedDistricts = (editFormData.districts && editFormData.districts.length > 0) ? editFormData.districts : [DEFAULT_DISTRICT];
    const regionLabel = editFormData.regions.length > 0 ? editFormData.regions.join(', ') : selectedDistricts.join(', ');

    const effectiveEditModules = MODULE_NAMES.filter((mod) =>
      editFormData.moduleAccess.hasOwnProperty(mod.key)
        ? Boolean(editFormData.moduleAccess[mod.key])
        : Boolean(staffPermissions[mod.key])
    ).map((m) => m.key);

    setIsUpdating(true);
    try {
      await updateAdminOrStaffAccount(editFormData.rawId || editFormData.id, {
        name: editFormData.name.trim(),
        email: editFormData.email.trim(),
        phone: editFormData.phone.trim(),
        house_phone: editFormData.house_phone?.trim() || null,
        address: editFormData.address?.trim() || null,
        place: editFormData.place?.trim() || null,
        aadhar_number: editFormData.aadhar_number?.trim() || null,
        aadhar_front_url: editFormData.aadhar_front_url || null,
        aadhar_back_url: editFormData.aadhar_back_url || null,
        role: editFormData.role || 'FIELD_STAFF',
        staff_type: editFormData.staff_type || null,
        city: regionLabel,
        district: selectedDistricts.join(', '),
        state: selectedStates.join(', '),
        states: selectedStates,
        districts: selectedDistricts,
        regions: editFormData.regions,
        status: editFormData.status,
        module_access: effectiveEditModules,
        moduleAccess: editFormData.moduleAccess,
      });

      const updatedFields = {
        name: editFormData.name.trim(),
        email: editFormData.email.trim(),
        phone: editFormData.phone.trim(),
        house_phone: editFormData.house_phone?.trim() || null,
        address: editFormData.address?.trim() || null,
        place: editFormData.place?.trim() || null,
        aadhar_number: editFormData.aadhar_number?.trim() || null,
        aadhar_front_url: editFormData.aadhar_front_url || null,
        aadhar_back_url: editFormData.aadhar_back_url || null,
        role: editFormData.role === 'ADMIN' ? 'Admin' : editFormData.role === 'MERCHANT' ? 'Merchant' : 'Field Staff',
        staff_type: editFormData.staff_type || null,
        city: regionLabel,
        district: selectedDistricts.join(', '),
        state: selectedStates.join(', '),
        states: selectedStates,
        districts: selectedDistricts,
        regions: editFormData.regions,
        status: editFormData.status,
        moduleAccess: editFormData.moduleAccess,
      };
      setAllUsersCache((prev) => prev.map((u) => (u.id === editFormData.id ? { ...u, ...updatedFields } : u)));
      setData((prev) =>
        prev.map((u) => (u.id === editFormData.id ? { ...u, ...updatedFields } : u))
      );

      setIsEditModalOpen(false);
      showToast(`✏️ Staff account "${editFormData.name}" updated successfully!`);
    } catch (err) {
      console.error('Failed to update staff account:', err);
      setEditModalError(err.message || 'Failed to update staff account details.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleToggleSuspend = async (row) => {
    const newStatus = row.status === 'active' ? 'suspended' : 'active';
    setData((prev) =>
      prev.map((u) => (u.id === row.id ? { ...u, status: newStatus } : u))
    );
    if (row.rawId || row.id) {
      await toggleUserStatus(row.rawId || row.id, row.status);
    }
    showToast(`Account "${row.name}" has been ${newStatus === 'suspended' ? 'suspended' : 'reactivated'}.`);
  };

  const filteredData = data.filter((u) => {
    if (activeTab === 'all') return true;
    const rLower = (u.role || '').toString().toLowerCase();
    if (activeTab === 'admins') return rLower.includes('admin');
    if (activeTab === 'staff') return rLower.includes('staff');
    return u.status === activeTab;
  });

  // Sort Data: Super Admin (admin@aurumfx.com) first, then Admins, then LIFO
  const sortedData = [...filteredData].sort((a, b) => {
    const aRole = (a.role || '').toString().toLowerCase();
    const bRole = (b.role || '').toString().toLowerCase();

    const aIsSuperAdmin = isMainSuperAdmin(a);
    const bIsSuperAdmin = isMainSuperAdmin(b);
    if (aIsSuperAdmin && !bIsSuperAdmin) return -1;
    if (!aIsSuperAdmin && bIsSuperAdmin) return 1;

    const aIsAdmin = aRole.includes('admin');
    const bIsAdmin = bRole.includes('admin');
    if (aIsAdmin && !bIsAdmin) return -1;
    if (!aIsAdmin && bIsAdmin) return 1;

    // LIFO (Newest First) within same role category
    const aIdNum = parseInt(String(a.rawId || a.id).replace(/\D/g, ''), 10) || 0;
    const bIdNum = parseInt(String(b.rawId || b.id).replace(/\D/g, ''), 10) || 0;
    if (aIdNum !== bIdNum) {
      return bIdNum - aIdNum; // Higher/Newer ID first (LIFO)
    }

    return 0;
  });

  const columns = [
    {
      key: 'id',
      label: 'Login ID',
      render: (_val, row) => (
        <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#4F46E5', fontSize: 12.5 }}>
          {row.login_id || row.user_code || row.email || '—'}
        </span>
      ),
    },
    {
      key: 'name',
      label: 'Account / User',
      render: (val, row) => {
        const roleLower = (row.role || '').toLowerCase();
        const isAdminAccount = roleLower.includes('admin');

        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              className="avatar"
              style={{
                background: isAdminAccount ? '#EDE9FE' : '#D1FAE5',
                color: isAdminAccount ? '#6D28D9' : '#065F46',
                fontWeight: 700,
              }}
            >
              {val.charAt(0)}
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{val}</div>
              <div style={{ fontSize: 12, color: 'var(--text-light)' }}>{row.email}</div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'role',
      label: 'Role',
      render: (val, row) => {
        const isSuper = isMainSuperAdmin(row);
        const roleLower = (val || '').toLowerCase();
        const isAdminAccount = isSuper || roleLower.includes('admin');
        const staffTypeLabel = row.staff_type ? getStaffTypeLabel(row.staff_type) : '';
        const displayRole = isSuper
          ? 'Super Admin'
          : staffTypeLabel || (isAdminAccount ? 'Admin' : roleLower.includes('merchant') ? 'Merchant' : '—');

        return (
          <span
            style={{
              background: isSuper ? '#FEF3C7' : isAdminAccount || row.staff_type === 'ADMINISTRATOR' ? '#EDE9FE' : staffTypeLabel ? '#EFF6FF' : '#F1F5F9',
              color: isSuper ? '#92400E' : isAdminAccount || row.staff_type === 'ADMINISTRATOR' ? '#6D28D9' : staffTypeLabel ? '#1D4ED8' : '#64748B',
              border: isSuper ? '1px solid #FDE68A' : isAdminAccount || row.staff_type === 'ADMINISTRATOR' ? '1px solid #C4B5FD' : staffTypeLabel ? '1px solid #BFDBFE' : '1px solid #E2E8F0',
              padding: '4px 12px',
              borderRadius: 20,
              fontSize: 12,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              whiteSpace: 'nowrap',
            }}
          >
            {isAdminAccount || row.staff_type === 'ADMINISTRATOR' ? <HiOutlineShieldCheck size={14} /> : <HiOutlineUserGroup size={14} />}
            {displayRole}
          </span>
        );
      },
    },
    {
      key: 'city',
      label: 'City / Region',
      render: (val) => {
        if (!val) return 'N/A';
        const str = String(val).trim();
        // If long raw address, show clean primary location & full string on hover
        const parts = str.split(',').map((s) => s.trim()).filter(Boolean);
        const displayStr = parts.length > 2 ? `${parts[0]}, ${parts[1]}` : str;
        return (
          <div
            style={{
              maxWidth: 160,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              fontSize: 13,
            }}
            title={str}
          >
            {displayStr}
          </div>
        );
      },
    },
    {
      key: 'lastActive',
      label: 'Last Active',
      render: (val) => {
        if (!val) return <span style={{ whiteSpace: 'nowrap', fontSize: 13 }}>Recent</span>;
        if (typeof val === 'string' && val.includes('T')) {
          const parts = val.split('T');
          const datePart = parts[0];
          const timePart = parts[1] ? parts[1].substring(0, 5) : '';
          return (
            <span style={{ whiteSpace: 'nowrap', fontSize: 12, color: 'var(--text-secondary)' }} title={val}>
              {datePart} {timePart}
            </span>
          );
        }
        return <span style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{val}</span>;
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (val) => <StatusBadge status={val} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      sortable: false,
      render: (_, row) => {
        if (isMainSuperAdmin(row)) {
          return (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: '#6B7280',
                background: '#F3F4F6',
                padding: '4px 10px',
                borderRadius: 12,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                whiteSpace: 'nowrap',
              }}
            >
              🔒 Protected Admin
            </span>
          );
        }

        return (
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', whiteSpace: 'nowrap' }}>
            <button
              className="btn btn-outline btn-sm btn-icon"
              title={`View Details for ${row.name}`}
              style={{ color: '#0284C7', borderColor: '#BAE6FD', background: '#F0F9FF' }}
              onClick={() => setDetailUser(row)}
            >
              <HiOutlineEye />
            </button>
            {isSuperAdminUser && (
              <>
                <button
                  className="btn btn-outline btn-sm btn-icon"
                  title={`Edit ${row.name}`}
                  style={{ color: '#4F46E5', borderColor: '#C7D2FE' }}
                  onClick={() => handleOpenEditModal(row)}
                >
                  <HiOutlinePencil />
                </button>
                <button
                  className="btn btn-outline btn-sm btn-icon"
                  title={`Impersonate ${row.name}`}
                  style={{
                    color: '#6D28D9',
                    borderColor: '#C4B5FD',
                    background: '#F5F3FF',
                  }}
                  onClick={() => handleImpersonateAccount(row)}
                >
                  <HiOutlineLogin />
                </button>
                <button
                  className="btn btn-outline btn-sm btn-icon"
                  title={row.status === 'active' ? 'Suspend Account' : 'Reactivate Account'}
                  style={{ color: row.status === 'active' ? 'var(--danger)' : '#10B981' }}
                  onClick={() => handleToggleSuspend(row)}
                >
                  {row.status === 'active' ? <HiOutlineBan /> : <HiOutlineCheckCircle />}
                </button>
                <button
                  className="btn btn-outline btn-sm btn-icon"
                  title={`Delete ${row.name}`}
                  style={{ color: '#EF4444', borderColor: '#FCA5A5' }}
                  onClick={() => handleDeleteAccount(row)}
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

  const counts = {
    all: data.length,
    admins: data.filter((u) => (u.role || '').toLowerCase().includes('admin')).length,
    staff: data.filter((u) => (u.role || '').toLowerCase().includes('staff')).length,
  };

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            style={{
              position: 'fixed',
              top: 80,
              right: 24,
              zIndex: 9999,
              background: '#6C63FF',
              color: 'white',
              padding: '14px 22px',
              borderRadius: 12,
              boxShadow: '0 10px 25px rgba(108, 99, 255, 0.35)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            <HiOutlineBadgeCheck size={22} />
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {!isAddModalOpen && !isEditModalOpen && (
      <>
      <PageHeader
        title="Role & Access Control"
        subtitle="Manage 2-Role System (Admin & Staff) and set visibility permissions for Staff members"
      >
        {canCreateAccount && (
          <button
            className="btn btn-primary"
            onClick={() => {
              const presetType =
                activeStaffType !== 'all' && activeStaffType !== 'UNASSIGNED'
                  ? activeStaffType
                  : 'FIELD_CEO';
              const presetMeta = STAFF_TYPES.find((t) => t.value === presetType);
              setFormData((prev) => ({
                ...prev,
                staff_type: presetType,
                role: presetMeta?.defaultRole || 'FIELD_STAFF',
              }));
              setIsAddModalOpen(true);
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 18px',
              fontWeight: 700,
              borderRadius: 10,
              whiteSpace: 'nowrap',
              flexShrink: 0,
              boxShadow: '0 4px 14px rgba(108, 99, 255, 0.35)',
            }}
          >
            <HiOutlineUserAdd size={18} />
            {activeStaffType !== 'all' && activeStaffType !== 'UNASSIGNED'
              ? `+ Create ${getStaffTypeLabel(activeStaffType)}`
              : '+ Create New Account'}
          </button>
        )}
      </PageHeader>

      {/* Staff Classification Sections (Single-Screen 5x2 Grid) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
          gap: 10,
          marginBottom: 18,
        }}
      >
        {[
          { value: 'all', label: 'All Sections', count: allUsersCache.length || data.length, accent: '#2563EB' },
          ...STAFF_TYPES.map((t, idx) => ({
            value: t.value,
            label: t.label,
            count: allUsersCache.filter((u) => u.staff_type === t.value).length,
            accent: ['#4F46E5', '#0284C7', '#7C3AED', '#059669', '#D97706', '#DB2777', '#0D9488', '#6366F1', '#EA580C'][idx % 9],
          })),
        ].map((sec) => {
          const isSel = activeStaffType === sec.value;
          return (
            <button
              key={sec.value}
              type="button"
              onClick={() => setActiveStaffType(sec.value)}
              style={{
                padding: '11px 14px',
                borderRadius: 12,
                cursor: 'pointer',
                border: isSel ? '1.5px solid transparent' : '1px solid #E2E8F0',
                background: isSel
                  ? `linear-gradient(135deg, ${sec.accent} 0%, #1E40AF 100%)`
                  : '#FFFFFF',
                color: isSel ? '#FFFFFF' : '#1E293B',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                boxShadow: isSel
                  ? '0 6px 16px rgba(37, 99, 235, 0.24)'
                  : '0 1px 3px rgba(15, 23, 42, 0.04)',
                transition: 'all 0.16s ease',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: isSel ? '#FFFFFF' : sec.accent,
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {sec.label}
                </span>
              </div>
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 800,
                  padding: '2px 9px',
                  borderRadius: 999,
                  background: isSel
                    ? 'rgba(255, 255, 255, 0.22)'
                    : sec.count > 0
                    ? '#EEF2FF'
                    : '#F1F5F9',
                  color: isSel
                    ? '#FFFFFF'
                    : sec.count > 0
                    ? sec.accent
                    : '#64748B',
                  flexShrink: 0,
                }}
              >
                {sec.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* TAB: Staff Permissions Settings */}
      {activeTab === 'permissions' ? (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <div
            style={{
              background: 'linear-gradient(135deg, #1E1B4B 0%, #312E81 100%)',
              borderRadius: 16,
              padding: '24px 28px',
              color: 'white',
              marginBottom: 24,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 16,
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <HiOutlineLockClosed style={{ color: '#A5B4FC' }} size={20} />
                <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#A5B4FC' }}>
                  Admin Access Decision Panel
                </span>
              </div>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>
                Configure What Parts Staff Should See or Not See
              </h2>
              <p style={{ margin: '6px 0 0 0', opacity: 0.85, fontSize: 13 }}>
                Toggle ON to grant Staff access to a module, or toggle OFF to hide it completely from their sidebar and access.
              </p>
            </div>

            {isUserAdmin && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  onClick={() => applyPermissionPreset('all')}
                  style={{
                    background: 'rgba(255,255,255,0.15)',
                    color: 'white',
                    border: '1px solid rgba(255,255,255,0.3)',
                    padding: '8px 14px',
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Enable All
                </button>
                <button
                  onClick={() => applyPermissionPreset('standard')}
                  style={{
                    background: 'rgba(255,255,255,0.15)',
                    color: 'white',
                    border: '1px solid rgba(255,255,255,0.3)',
                    padding: '8px 14px',
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Standard Preset
                </button>
                <button
                  onClick={() => applyPermissionPreset('minimal')}
                  style={{
                    background: 'rgba(255,255,255,0.15)',
                    color: 'white',
                    border: '1px solid rgba(255,255,255,0.3)',
                    padding: '8px 14px',
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Minimal Access
                </button>
              </div>
            )}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
              gap: 16,
              marginBottom: 30,
            }}
          >
            {MODULE_NAMES.map((mod) => {
              const isEnabled = !!staffPermissions[mod.key];

              return (
                <div
                  key={mod.key}
                  className="card"
                  style={{
                    padding: 20,
                    border: isEnabled ? '1px solid #C7D2FE' : '1px solid #E2E8F0',
                    background: isEnabled ? '#F5F3FF' : '#FAFAFA',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                    <div>
                      <h4 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#1E1B4B' }}>
                        {mod.label}
                      </h4>
                      <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>{mod.path}</div>
                    </div>

                    {/* Toggle Switch */}
                    <button
                      type="button"
                      onClick={() => handleToggleStaffPermission(mod.key)}
                      style={{
                        background: isEnabled ? '#10B981' : '#CBD5E1',
                        border: 'none',
                        width: 52,
                        height: 28,
                        borderRadius: 20,
                        position: 'relative',
                        cursor: isUserAdmin ? 'pointer' : 'not-allowed',
                        transition: 'all 0.25s ease',
                        padding: 2,
                      }}
                    >
                      <div
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: '50%',
                          background: 'white',
                          position: 'absolute',
                          top: 2,
                          left: isEnabled ? 26 : 2,
                          transition: 'all 0.25s ease',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                        }}
                      >
                        {isEnabled ? <HiOutlineCheck size={14} style={{ color: '#10B981' }} /> : <HiOutlineX size={14} style={{ color: '#94A3B8' }} />}
                      </div>
                    </button>
                  </div>

                  <p style={{ fontSize: 13, color: '#475569', margin: '0 0 14px 0', minHeight: 38 }}>
                    {mod.description}
                  </p>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid rgba(0,0,0,0.06)' }}>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: isEnabled ? '#047857' : '#B91C1C',
                        background: isEnabled ? '#D1FAE5' : '#FEE2E2',
                        padding: '2px 8px',
                        borderRadius: 6,
                      }}
                    >
                      {isEnabled ? 'VISIBLE TO STAFF' : 'HIDDEN FROM STAFF'}
                    </span>
                    <span style={{ fontSize: 11, color: '#64748B' }}>
                      {isEnabled ? 'Staff can access' : 'Admin only'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      ) : (
        /* TAB: Accounts Table */
        <div className="card">
          <div className="card-body" style={{ padding: 0 }}>
            {loadingUsers && (
              <div style={{ padding: '16px 24px', fontSize: 13, color: '#6C63FF', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid #F3F4F6' }}>
                <span>🔄 Loading accounts from database...</span>
              </div>
            )}
            <DataTable
              key={activeTab}
              columns={columns}
              data={sortedData}
              loading={loadingUsers}
              searchPlaceholder="Search accounts by name, email, city or role..."
            />
          </div>
        </div>
      )}
      </>
      )}

      {/* Full-Screen Main-Area View: Create New Staff Account (keeps left Admin sidebar visible) */}
      {isAddModalOpen && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            background: 'white',
            borderRadius: 18,
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 8px 30px rgba(15, 23, 42, 0.08)',
            border: '1px solid #E2E8F0',
          }}
        >
          {/* Page Header */}
          <div
            style={{
              padding: '20px 26px',
              background: 'linear-gradient(135deg, #1E1B4B 0%, #312E81 100%)',
              color: 'white',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <HiOutlineUserAdd size={24} style={{ color: '#A5B4FC' }} />
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
                  {formData.staff_type ? `Create ${getStaffTypeLabel(formData.staff_type)} Account` : 'Create New Staff / User Account'}
                </h3>
                <p style={{ margin: 0, fontSize: 12, opacity: 0.85 }}>
                  Role: {formData.role || 'FIELD_STAFF'} · Classification: {getStaffTypeLabel(formData.staff_type)} · Module visibility controlled below.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              style={{
                background: 'rgba(255,255,255,0.14)',
                border: '1px solid rgba(255,255,255,0.28)',
                color: 'white',
                fontSize: 13,
                fontWeight: 700,
                padding: '8px 16px',
                borderRadius: 10,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <HiOutlineX size={16} /> Back to Accounts
            </button>
          </div>

          {/* Form Body */}
          <form onSubmit={handleAddAccountSubmit} style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: 18 }}>

                {modalError && (
                  <div
                    style={{
                      background: '#FEF2F2',
                      border: '1px solid #FCA5A5',
                      color: '#991B1B',
                      padding: '12px 16px',
                      borderRadius: 10,
                      fontSize: 13,
                      fontWeight: 500,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <span>⚠️ {modalError}</span>
                    <button
                      type="button"
                      onClick={() => setModalError('')}
                      style={{ background: 'none', border: 'none', color: '#991B1B', cursor: 'pointer', fontSize: 14 }}
                    >
                      ✕
                    </button>
                  </div>
                )}

                {/* Full Name */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>Full Name *</label>
                  <input
                    type="text" name="name" required
                    placeholder="e.g. Rahul Sharma"
                    value={formData.name}
                    onChange={handleInputChange}
                    className="form-input"
                  />
                </div>

                {/* Email + Phone */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600 }}>Email Address *</label>
                    <input
                      type="email" name="email" required
                      placeholder="staff@aurumfx.com"
                      value={formData.email}
                      onChange={handleInputChange}
                      className="form-input"
                    />
                  </div>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600 }}>Phone Number</label>
                    <input
                      type="tel" name="phone"
                      placeholder="+91 98471 23456"
                      value={formData.phone}
                      onChange={handleInputChange}
                      className="form-input"
                    />
                  </div>
                </div>

                {/* Access Role (includes all Staff Classifications in exact order) */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>Access Role *</label>
                  <select
                    className="form-input"
                    value={formData.staff_type || (formData.role === 'MERCHANT' ? 'MERCHANT' : formData.role === 'ADMIN' ? 'ADMINISTRATOR' : '')}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'MERCHANT') {
                        setFormData((prev) => ({ ...prev, role: 'MERCHANT', staff_type: null }));
                      } else if (!val) {
                        setFormData((prev) => ({ ...prev, role: 'FIELD_STAFF', staff_type: null }));
                      } else {
                        const meta = STAFF_TYPES.find((t) => t.value === val);
                        setFormData((prev) => ({
                          ...prev,
                          staff_type: val,
                          role: meta?.defaultRole || 'FIELD_STAFF',
                        }));
                      }
                    }}
                  >
                    {STAFF_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                    <option value="">Unassigned (Field Staff)</option>
                    <option value="MERCHANT">Merchant</option>
                  </select>
                </div>

                {/* Optional Personal & Aadhaar KYC Details */}
                <div style={{ background: '#F8FAFC', borderRadius: 12, padding: '14px 16px', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#1E293B' }}>
                    Personal &amp; Aadhaar KYC Details <span style={{ fontWeight: 400, fontSize: 11, color: '#64748B' }}>(Optional)</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontWeight: 600 }}>Alternative Number</label>
                      <input
                        type="tel"
                        placeholder="+91 98471 00000"
                        value={formData.house_phone}
                        onChange={(e) => setFormData((prev) => ({ ...prev, house_phone: e.target.value }))}
                        className="form-input"
                      />
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontWeight: 600 }}>Place</label>
                      <input
                        type="text"
                        placeholder="e.g. Payyanur"
                        value={formData.place}
                        onChange={(e) => setFormData((prev) => ({ ...prev, place: e.target.value }))}
                        className="form-input"
                      />
                    </div>
                  </div>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600 }}>Address</label>
                    <textarea
                      rows={2}
                      placeholder="House name, street, post office, pin code..."
                      value={formData.address}
                      onChange={(e) => setFormData((prev) => ({ ...prev, address: e.target.value }))}
                      className="form-input"
                      style={{ resize: 'vertical' }}
                    />
                  </div>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600 }}>Aadhaar Number</label>
                    <input
                      type="text"
                      placeholder="1234 5678 9012"
                      value={formData.aadhar_number}
                      onChange={(e) => setFormData((prev) => ({ ...prev, aadhar_number: e.target.value }))}
                      className="form-input"
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontWeight: 600 }}>Aadhaar Front Photo</label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleAadhaarUpload(e.target.files?.[0], 'aadhar_front_url', false)}
                        className="form-input"
                        style={{ padding: 6 }}
                      />
                      {uploadingAadhaar.create_aadhar_front_url && <span style={{ fontSize: 11, color: '#4F46E5' }}>Uploading...</span>}
                      {formData.aadhar_front_url && (
                        <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                          <img src={formData.aadhar_front_url} alt="Aadhaar Front" style={{ width: 64, height: 42, objectFit: 'cover', borderRadius: 6, border: '1px solid #CBD5E1' }} />
                          <button type="button" onClick={() => setFormData((p) => ({ ...p, aadhar_front_url: '' }))} style={{ fontSize: 11, color: '#EF4444', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>Remove</button>
                        </div>
                      )}
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontWeight: 600 }}>Aadhaar Back Photo</label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleAadhaarUpload(e.target.files?.[0], 'aadhar_back_url', false)}
                        className="form-input"
                        style={{ padding: 6 }}
                      />
                      {uploadingAadhaar.create_aadhar_back_url && <span style={{ fontSize: 11, color: '#4F46E5' }}>Uploading...</span>}
                      {formData.aadhar_back_url && (
                        <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                          <img src={formData.aadhar_back_url} alt="Aadhaar Back" style={{ width: 64, height: 42, objectFit: 'cover', borderRadius: 6, border: '1px solid #CBD5E1' }} />
                          <button type="button" onClick={() => setFormData((p) => ({ ...p, aadhar_back_url: '' }))} style={{ fontSize: 11, color: '#EF4444', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>Remove</button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Searchable Multi-Select Location Picker (States, Districts, Cities) */}
                <MultiSelectLocationPicker
                  selectedStates={formData.states || []}
                  selectedDistricts={formData.districts || []}
                  selectedCities={formData.regions || []}
                  onChange={({ states, districts, cities }) => {
                    setFormData((prev) => ({
                      ...prev,
                      states,
                      districts,
                      regions: cities,
                    }));
                  }}
                />

                {/* Module Visibility for this staff (Super Admin only) */}
                {isSuperAdminUser && (
                <div style={{ background: '#F8FAFC', borderRadius: 12, padding: '14px 16px', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#1E293B', marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <HiOutlineCog style={{ color: '#6C63FF' }} /> Module Visibility for This Account
                      <span style={{ fontWeight: 400, fontSize: 11, color: '#64748B' }}>(overrides global settings for this user)</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        onClick={() => {
                          const allTrue = {};
                          MODULE_NAMES.forEach((m) => { allTrue[m.key] = true; });
                          setFormData((p) => ({ ...p, moduleAccess: allTrue }));
                        }}
                        style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid #C7D2FE', background: '#EEF2FF', color: '#4338CA', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}
                      >
                        ✓ Tick All
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const allFalse = {};
                          MODULE_NAMES.forEach((m) => { allFalse[m.key] = false; });
                          setFormData((p) => ({ ...p, moduleAccess: allFalse }));
                        }}
                        style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#64748B', fontSize: 11.5, fontWeight: 600, cursor: 'pointer' }}
                      >
                        Clear All
                      </button>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {MODULE_NAMES.map((mod) => {
                      // Use per-user override if set, else fall back to global staffPermissions
                      const globalVal = !!staffPermissions[mod.key];
                      const overrideVal = formData.moduleAccess.hasOwnProperty(mod.key)
                        ? formData.moduleAccess[mod.key]
                        : globalVal;
                      return (
                        <label
                          key={mod.key}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '7px 10px',
                            borderRadius: 8,
                            border: overrideVal ? '1.5px solid #C7D2FE' : '1.5px solid #E2E8F0',
                            background: overrideVal ? '#EDE9FE' : 'white',
                            cursor: 'pointer',
                            fontSize: 12,
                            fontWeight: 600,
                            color: overrideVal ? '#4338CA' : '#64748B',
                            userSelect: 'none',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={overrideVal}
                            onChange={() => setFormData(p => ({
                              ...p,
                              moduleAccess: { ...p.moduleAccess, [mod.key]: !overrideVal },
                            }))}
                            style={{ accentColor: '#6C63FF', width: 14, height: 14 }}
                          />
                          {mod.label}
                        </label>
                      );
                    })}
                  </div>
                </div>
                )}

                {/* Password */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>Password *</label>
                  <input
                    type="password" name="password" required
                    placeholder="••••••••••••"
                    value={formData.password}
                    onChange={handleInputChange}
                    className="form-input"
                  />
                </div>

                {/* Send credentials by email toggle */}
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 10,
                    border: formData.sendEmail ? '1.5px solid #A7F3D0' : '1.5px solid #E2E8F0',
                    background: formData.sendEmail ? '#F0FDF4' : '#FAFAFA',
                    cursor: 'pointer',
                    userSelect: 'none',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={formData.sendEmail}
                    onChange={() => setFormData(p => ({ ...p, sendEmail: !p.sendEmail }))}
                    style={{ accentColor: '#10B981', width: 16, height: 16 }}
                  />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: formData.sendEmail ? '#065F46' : '#374151' }}>
                      ✉️ Send Login Credentials via Email
                    </div>
                    <div style={{ fontSize: 11, color: '#6B7280' }}>
                      {formData.role === 'Admin' ? 'Admin' : 'Staff'} will receive their email, password & user code at {formData.email || 'their email address'}
                    </div>
                  </div>
                </label>

                {/* Footer Buttons */}
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', paddingTop: 8, borderTop: '1px solid #F3F4F6' }}>
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    style={{ padding: '10px 18px', borderRadius: 10, border: '1px solid #E5E7EB', background: 'white', fontWeight: 600, color: '#4B5563', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    style={{
                      padding: '10px 24px', borderRadius: 10, border: 'none',
                      background: 'linear-gradient(135deg, #6C63FF 0%, #5A52D5 100%)',
                      color: 'white', fontWeight: 700,
                      cursor: isSubmitting ? 'not-allowed' : 'pointer',
                      boxShadow: '0 4px 14px rgba(108, 99, 255, 0.4)',
                      display: 'flex', alignItems: 'center', gap: 8,
                    }}
                  >
                    {isSubmitting ? <CircularSpinner size={16} color="#FFFFFF" /> : <HiOutlineUserAdd size={16} />}
                    {isSubmitting ? `Creating ${formData.role === 'Admin' ? 'Admin' : 'Staff'}...` : `Create ${formData.role === 'Admin' ? 'Admin' : 'Staff'} Account`}
                  </button>
                </div>
              </form>
        </motion.div>
      )}

      {/* Full-Screen Main-Area View: Edit Staff Account (keeps left Admin sidebar visible) */}
      {isEditModalOpen && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            background: 'white',
            borderRadius: 18,
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 8px 30px rgba(15, 23, 42, 0.08)',
            border: '1px solid #E2E8F0',
          }}
        >
          {/* Page Header */}
          <div
            style={{
              padding: '20px 26px',
              background: 'linear-gradient(135deg, #1E1B4B 0%, #312E81 100%)',
              color: 'white',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <HiOutlinePencil size={24} style={{ color: '#A5B4FC' }} />
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Edit Staff Account Details</h3>
                <p style={{ margin: 0, fontSize: 12, opacity: 0.85 }}>Update staff profile, assigned region, module access, or status.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsEditModalOpen(false)}
              style={{
                background: 'rgba(255,255,255,0.14)',
                border: '1px solid rgba(255,255,255,0.28)',
                color: 'white',
                fontSize: 13,
                fontWeight: 700,
                padding: '8px 16px',
                borderRadius: 10,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <HiOutlineX size={16} /> Back to Accounts
            </button>
          </div>

          {/* Form Body */}
          <form onSubmit={handleEditSubmit} style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: 18 }}>

                {editModalError && (
                  <div
                    style={{
                      background: '#FEF2F2',
                      border: '1px solid #FCA5A5',
                      color: '#991B1B',
                      padding: '12px 16px',
                      borderRadius: 10,
                      fontSize: 13,
                      fontWeight: 500,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <span>⚠️ {editModalError}</span>
                    <button
                      type="button"
                      onClick={() => setEditModalError('')}
                      style={{ background: 'none', border: 'none', color: '#991B1B', cursor: 'pointer', fontSize: 14 }}
                    >
                      ✕
                    </button>
                  </div>
                )}

                {/* Full Name */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editFormData.name}
                    onChange={(e) => setEditFormData((prev) => ({ ...prev, name: e.target.value }))}
                    className="form-input"
                    placeholder="e.g. Rahul Sharma"
                  />
                </div>

                {/* Email + Phone */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600 }}>Email Address *</label>
                    <input
                      type="email"
                      required
                      value={editFormData.email}
                      onChange={(e) => setEditFormData((prev) => ({ ...prev, email: e.target.value }))}
                      className="form-input"
                      placeholder="staff@aurumfx.com"
                    />
                  </div>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600 }}>Phone Number</label>
                    <input
                      type="tel"
                      value={editFormData.phone}
                      onChange={(e) => setEditFormData((prev) => ({ ...prev, phone: e.target.value }))}
                      className="form-input"
                      placeholder="+91 98471 23456"
                    />
                  </div>
                </div>

                {/* Access Role (includes all Staff Classifications in exact order) */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>Access Role *</label>
                  <select
                    className="form-input"
                    value={editFormData.staff_type || (editFormData.role === 'MERCHANT' ? 'MERCHANT' : editFormData.role === 'ADMIN' ? 'ADMINISTRATOR' : '')}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'MERCHANT') {
                        setEditFormData((prev) => ({ ...prev, role: 'MERCHANT', staff_type: '' }));
                      } else if (!val) {
                        setEditFormData((prev) => ({ ...prev, role: 'FIELD_STAFF', staff_type: '' }));
                      } else {
                        const meta = STAFF_TYPES.find((t) => t.value === val);
                        setEditFormData((prev) => ({
                          ...prev,
                          staff_type: val,
                          role: meta?.defaultRole || 'FIELD_STAFF',
                        }));
                      }
                    }}
                  >
                    {STAFF_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                    <option value="">Unassigned (Field Staff)</option>
                    <option value="MERCHANT">Merchant</option>
                  </select>
                </div>

                {/* Optional Personal & Aadhaar KYC Details */}
                <div style={{ background: '#F8FAFC', borderRadius: 12, padding: '14px 16px', border: '1px solid #E2E8F0', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#1E293B' }}>
                    Personal &amp; Aadhaar KYC Details <span style={{ fontWeight: 400, fontSize: 11, color: '#64748B' }}>(Optional)</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontWeight: 600 }}>Alternative Number</label>
                      <input
                        type="tel"
                        placeholder="+91 98471 00000"
                        value={editFormData.house_phone || ''}
                        onChange={(e) => setEditFormData((prev) => ({ ...prev, house_phone: e.target.value }))}
                        className="form-input"
                      />
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontWeight: 600 }}>Place</label>
                      <input
                        type="text"
                        placeholder="e.g. Payyanur"
                        value={editFormData.place || ''}
                        onChange={(e) => setEditFormData((prev) => ({ ...prev, place: e.target.value }))}
                        className="form-input"
                      />
                    </div>
                  </div>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600 }}>Address</label>
                    <textarea
                      rows={2}
                      placeholder="House name, street, post office, pin code..."
                      value={editFormData.address || ''}
                      onChange={(e) => setEditFormData((prev) => ({ ...prev, address: e.target.value }))}
                      className="form-input"
                      style={{ resize: 'vertical' }}
                    />
                  </div>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600 }}>Aadhaar Number</label>
                    <input
                      type="text"
                      placeholder="1234 5678 9012"
                      value={editFormData.aadhar_number || ''}
                      onChange={(e) => setEditFormData((prev) => ({ ...prev, aadhar_number: e.target.value }))}
                      className="form-input"
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontWeight: 600 }}>Aadhaar Front Photo</label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleAadhaarUpload(e.target.files?.[0], 'aadhar_front_url', true)}
                        className="form-input"
                        style={{ padding: 6 }}
                      />
                      {uploadingAadhaar.edit_aadhar_front_url && <span style={{ fontSize: 11, color: '#4F46E5' }}>Uploading...</span>}
                      {editFormData.aadhar_front_url && (
                        <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                          <img src={editFormData.aadhar_front_url} alt="Aadhaar Front" style={{ width: 64, height: 42, objectFit: 'cover', borderRadius: 6, border: '1px solid #CBD5E1' }} />
                          <button type="button" onClick={() => setEditFormData((p) => ({ ...p, aadhar_front_url: '' }))} style={{ fontSize: 11, color: '#EF4444', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>Remove</button>
                        </div>
                      )}
                    </div>
                    <div className="form-group" style={{ margin: 0 }}>
                      <label className="form-label" style={{ fontWeight: 600 }}>Aadhaar Back Photo</label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleAadhaarUpload(e.target.files?.[0], 'aadhar_back_url', true)}
                        className="form-input"
                        style={{ padding: 6 }}
                      />
                      {uploadingAadhaar.edit_aadhar_back_url && <span style={{ fontSize: 11, color: '#4F46E5' }}>Uploading...</span>}
                      {editFormData.aadhar_back_url && (
                        <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
                          <img src={editFormData.aadhar_back_url} alt="Aadhaar Back" style={{ width: 64, height: 42, objectFit: 'cover', borderRadius: 6, border: '1px solid #CBD5E1' }} />
                          <button type="button" onClick={() => setEditFormData((p) => ({ ...p, aadhar_back_url: '' }))} style={{ fontSize: 11, color: '#EF4444', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>Remove</button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Searchable Multi-Select Location Picker (States, Districts, Cities) */}
                <MultiSelectLocationPicker
                  selectedStates={editFormData.states || []}
                  selectedDistricts={editFormData.districts || []}
                  selectedCities={editFormData.regions || []}
                  onChange={({ states, districts, cities }) => {
                    setEditFormData((prev) => ({
                      ...prev,
                      states,
                      districts,
                      regions: cities,
                    }));
                  }}
                />

                {/* Module Access Overrides (Super Admin only) */}
                {isSuperAdminUser && (
                <div style={{ background: '#F8FAFC', borderRadius: 12, padding: '14px 16px', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#1E293B', marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <HiOutlineCog style={{ color: '#6C63FF' }} /> Module Visibility for This Account
                      <span style={{ fontWeight: 400, fontSize: 11, color: '#64748B' }}>(overrides for this account)</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        onClick={() => {
                          const allTrue = {};
                          MODULE_NAMES.forEach((m) => { allTrue[m.key] = true; });
                          setEditFormData((p) => ({ ...p, moduleAccess: allTrue }));
                        }}
                        style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid #C7D2FE', background: '#EEF2FF', color: '#4338CA', fontSize: 11.5, fontWeight: 700, cursor: 'pointer' }}
                      >
                        ✓ Tick All
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const allFalse = {};
                          MODULE_NAMES.forEach((m) => { allFalse[m.key] = false; });
                          setEditFormData((p) => ({ ...p, moduleAccess: allFalse }));
                        }}
                        style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid #E2E8F0', background: '#FFFFFF', color: '#64748B', fontSize: 11.5, fontWeight: 600, cursor: 'pointer' }}
                      >
                        Clear All
                      </button>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {MODULE_NAMES.map((mod) => {
                      const globalVal = !!staffPermissions[mod.key];
                      const overrideVal = editFormData.moduleAccess.hasOwnProperty(mod.key)
                        ? editFormData.moduleAccess[mod.key]
                        : globalVal;
                      return (
                        <label
                          key={mod.key}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '7px 10px',
                            borderRadius: 8,
                            border: overrideVal ? '1.5px solid #C7D2FE' : '1.5px solid #E2E8F0',
                            background: overrideVal ? '#EDE9FE' : 'white',
                            cursor: 'pointer',
                            fontSize: 12,
                            fontWeight: 600,
                            color: overrideVal ? '#4338CA' : '#64748B',
                            userSelect: 'none',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={overrideVal}
                            onChange={() => setEditFormData((p) => ({
                              ...p,
                              moduleAccess: { ...p.moduleAccess, [mod.key]: !overrideVal },
                            }))}
                            style={{ accentColor: '#6C63FF', width: 14, height: 14 }}
                          />
                          {mod.label}
                        </label>
                      );
                    })}
                  </div>
                </div>
                )}

                {/* Account Status Selection */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600 }}>Account Operational Status</label>
                  <select
                    className="form-select"
                    value={editFormData.status}
                    onChange={(e) => setEditFormData((prev) => ({ ...prev, status: e.target.value }))}
                    style={{ fontWeight: 600 }}
                  >
                    <option value="active">Active (Operational Access Allowed)</option>
                    <option value="suspended">Suspended (Access Blocked)</option>
                  </select>
                </div>

                {/* Footer Buttons */}
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', paddingTop: 8, borderTop: '1px solid #F3F4F6' }}>
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    style={{ padding: '10px 18px', borderRadius: 10, border: '1px solid #E5E7EB', background: 'white', fontWeight: 600, color: '#4B5563', cursor: 'pointer' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isUpdating}
                    style={{
                      padding: '10px 24px',
                      borderRadius: 10,
                      border: 'none',
                      background: 'linear-gradient(135deg, #6C63FF 0%, #5A52D5 100%)',
                      color: 'white',
                      fontWeight: 700,
                      cursor: isUpdating ? 'not-allowed' : 'pointer',
                      boxShadow: '0 4px 14px rgba(108, 99, 255, 0.4)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    {isUpdating ? <CircularSpinner size={16} color="#FFFFFF" /> : <HiOutlinePencil size={16} />}
                    {isUpdating ? 'Saving Changes...' : 'Save Changes'}
                  </button>
                </div>
              </form>
        </motion.div>
      )}

      {/* Account Full Details Modal (Eye button) */}
      {detailUser && (
        <div
          onClick={() => setDetailUser(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1300,
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              borderRadius: 18,
              width: '100%',
              maxWidth: 620,
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 24px 60px rgba(15, 23, 42, 0.3)',
            }}
          >
            <div
              style={{
                padding: '18px 22px',
                background: 'linear-gradient(135deg, #1E1B4B 0%, #312E81 100%)',
                color: '#ffffff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{detailUser.name}</h3>
                <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>
                  {detailUser.email} • ID: {detailUser.login_id || detailUser.user_code || detailUser.id}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailUser(null)}
                style={{ background: 'none', border: 'none', color: '#ffffff', fontSize: 22, cursor: 'pointer' }}
              >
                <HiOutlineX />
              </button>
            </div>

            <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16, fontSize: 13 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, background: '#f8fafc', padding: 14, borderRadius: 12, border: '1px solid #e2e8f0' }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Created By</div>
                  <div style={{ fontWeight: 700, color: '#0f172a', marginTop: 3 }}>
                    {detailUser.created_by_user
                      ? `${detailUser.created_by_user.name} (${detailUser.created_by_user.login_id || detailUser.created_by_user.email})`
                      : detailUser.created_by || 'System / Main Admin'}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Created Date &amp; Time</div>
                  <div style={{ fontWeight: 700, color: '#0f172a', marginTop: 3 }}>
                    {detailUser.created_at
                      ? new Date(detailUser.created_at).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true,
                        })
                      : detailUser.joined || '—'}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Role &amp; Status</div>
                  <div style={{ fontWeight: 700, color: '#0f172a', marginTop: 3 }}>
                    {isMainSuperAdmin(detailUser) ? 'Super Admin' : detailUser.role} • {detailUser.status}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Phone</div>
                  <div style={{ fontWeight: 700, color: '#0f172a', marginTop: 3 }}>{detailUser.phone || 'N/A'}</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Alternative Number</div>
                  <div style={{ fontWeight: 700, color: '#0f172a', marginTop: 3 }}>{detailUser.house_phone || 'N/A'}</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Place</div>
                  <div style={{ fontWeight: 700, color: '#0f172a', marginTop: 3 }}>{detailUser.place || 'N/A'}</div>
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Aadhaar Number</div>
                  <div style={{ fontWeight: 700, color: '#0f172a', marginTop: 3 }}>{detailUser.aadhar_number || 'N/A'}</div>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Address</div>
                  <div style={{ fontWeight: 600, color: '#0f172a', marginTop: 3 }}>{detailUser.address || 'N/A'}</div>
                </div>
              </div>

              {(detailUser.aadhar_front_url || detailUser.aadhar_back_url) && (
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#1e293b', marginBottom: 8 }}>
                    Aadhaar KYC Photos
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    {detailUser.aadhar_front_url && (
                      <a href={detailUser.aadhar_front_url} target="_blank" rel="noreferrer" style={{ display: 'block', border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden', background: '#f8fafc', textDecoration: 'none' }}>
                        <img src={detailUser.aadhar_front_url} alt="Aadhaar Front" style={{ width: '100%', height: 120, objectFit: 'cover', display: 'block' }} />
                        <div style={{ padding: '6px 10px', fontSize: 11, fontWeight: 700, color: '#334155' }}>Aadhaar Front</div>
                      </a>
                    )}
                    {detailUser.aadhar_back_url && (
                      <a href={detailUser.aadhar_back_url} target="_blank" rel="noreferrer" style={{ display: 'block', border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden', background: '#f8fafc', textDecoration: 'none' }}>
                        <img src={detailUser.aadhar_back_url} alt="Aadhaar Back" style={{ width: '100%', height: 120, objectFit: 'cover', display: 'block' }} />
                        <div style={{ padding: '6px 10px', fontSize: 11, fontWeight: 700, color: '#334155' }}>Aadhaar Back</div>
                      </a>
                    )}
                  </div>
                </div>
              )}

              <div>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#1e293b', marginBottom: 8 }}>
                  Assigned Places / Coverage
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {(() => {
                    const places = [
                      ...(detailUser.district ? detailUser.district.split(',').map((s) => s.trim()) : []),
                      ...(Array.isArray(detailUser.regions) ? detailUser.regions : []),
                    ].filter(Boolean);
                    const uniquePlaces = Array.from(new Set(places));
                    return uniquePlaces.length > 0 ? (
                      uniquePlaces.map((p) => (
                        <span
                          key={p}
                          style={{
                            padding: '4px 10px',
                            borderRadius: 999,
                            background: '#eff6ff',
                            border: '1px solid #bfdbfe',
                            color: '#1d4ed8',
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          📍 {p}
                        </span>
                      ))
                    ) : (
                      <span style={{ color: '#64748b' }}>{detailUser.city || 'All / Default Region'}</span>
                    );
                  })()}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 12, fontWeight: 800, color: '#1e293b', marginBottom: 8 }}>
                  Enabled Modules
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {Array.isArray(detailUser.module_access) && detailUser.module_access.length > 0 ? (
                    detailUser.module_access.map((key) => {
                      const modLabel = MODULE_NAMES.find((m) => m.key === key)?.label || key;
                      return (
                        <span
                          key={key}
                          style={{
                            padding: '4px 10px',
                            borderRadius: 8,
                            background: '#f5f3ff',
                            border: '1px solid #ddd6fe',
                            color: '#5b21b6',
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          ✓ {modLabel}
                        </span>
                      );
                    })
                  ) : (
                    <span style={{ color: '#64748b' }}>
                      {isMainSuperAdmin(detailUser) ? 'Full Super Admin Access (All Modules)' : 'Default Staff Permissions'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
