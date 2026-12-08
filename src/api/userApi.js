import { apiFetch, getAccessToken } from './apiClient';

/**
 * Helper to retrieve stored authentication token headers.
 */
export function getAuthHeaders(customHeaders = {}) {
  const token = getAccessToken();
  const headers = {
    'Content-Type': 'application/json',
    ...customHeaders,
  };

  if (token) {
    const rawToken = token.trim();
    const bearerToken = rawToken.startsWith('Bearer ') ? rawToken : `Bearer ${rawToken}`;
    headers['Authorization'] = bearerToken;
  }

  return headers;
}

/**
 * Register a new Admin or Field Staff account via backend API.
 * @param {Object} payload - { name, email, phone, role, password, city }
 */
export const STAFF_TYPES = [
  { value: 'FIELD_CEO', label: 'CEO', defaultRole: 'FIELD_STAFF' },
  { value: 'HEAD_OFFICE_MANAGER', label: 'HO Manager', defaultRole: 'FIELD_STAFF' },
  { value: 'ADMINISTRATOR', label: 'Admin', defaultRole: 'ADMIN' },
  { value: 'ACCOUNTANT', label: 'Accountant', defaultRole: 'FIELD_STAFF' },
  { value: 'AREA_MANAGER', label: 'Area Manager', defaultRole: 'FIELD_STAFF' },
  { value: 'MERCHANT_STAFF', label: 'Merchant Staff', defaultRole: 'FIELD_STAFF' },
  { value: 'CUSTOMER_FIELD_STAFF', label: 'Field Staff Customer', defaultRole: 'FIELD_STAFF' },
  { value: 'DATA_ENTRY', label: 'Data Entry', defaultRole: 'FIELD_STAFF' },
  { value: 'TELE_CALLER', label: 'Tele Caller', defaultRole: 'FIELD_STAFF' },
];

export const STAFF_TYPE_THEMES = {
  FIELD_CEO: {
    label: 'CEO',
    accent: '#4F46E5',
    sidebarBg: 'linear-gradient(180deg, #1e1b4b 0%, #0f172a 100%)',
    brandGradient: 'linear-gradient(135deg, #4F46E5, #6366F1)',
    activeBg: 'rgba(79, 70, 229, 0.30)',
    badgeBg: 'rgba(79, 70, 229, 0.25)',
    badgeText: '#C7D2FE',
  },
  HEAD_OFFICE_MANAGER: {
    label: 'HO Manager',
    accent: '#0284C7',
    sidebarBg: 'linear-gradient(180deg, #0c4a6e 0%, #082f49 100%)',
    brandGradient: 'linear-gradient(135deg, #0284C7, #38BDF8)',
    activeBg: 'rgba(2, 132, 199, 0.30)',
    badgeBg: 'rgba(2, 132, 199, 0.25)',
    badgeText: '#BAE6FD',
  },
  ADMINISTRATOR: {
    label: 'Admin',
    accent: '#7C3AED',
    sidebarBg: 'linear-gradient(180deg, #2e1065 0%, #1e1b4b 100%)',
    brandGradient: 'linear-gradient(135deg, #7C3AED, #A78BFA)',
    activeBg: 'rgba(124, 58, 237, 0.30)',
    badgeBg: 'rgba(124, 58, 237, 0.25)',
    badgeText: '#DDD6FE',
  },
  ACCOUNTANT: {
    label: 'Accountant',
    accent: '#059669',
    sidebarBg: 'linear-gradient(180deg, #064e3b 0%, #022c22 100%)',
    brandGradient: 'linear-gradient(135deg, #059669, #10B981)',
    activeBg: 'rgba(5, 150, 105, 0.30)',
    badgeBg: 'rgba(5, 150, 105, 0.25)',
    badgeText: '#A7F3D0',
  },
  AREA_MANAGER: {
    label: 'Area Manager',
    accent: '#D97706',
    sidebarBg: 'linear-gradient(180deg, #451a03 0%, #1c1917 100%)',
    brandGradient: 'linear-gradient(135deg, #D97706, #F59E0B)',
    activeBg: 'rgba(217, 119, 6, 0.30)',
    badgeBg: 'rgba(217, 119, 6, 0.25)',
    badgeText: '#FDE68A',
  },
  MERCHANT_STAFF: {
    label: 'Merchant Staff',
    accent: '#DB2777',
    sidebarBg: 'linear-gradient(180deg, #500724 0%, #1f1024 100%)',
    brandGradient: 'linear-gradient(135deg, #DB2777, #F472B6)',
    activeBg: 'rgba(219, 39, 119, 0.30)',
    badgeBg: 'rgba(219, 39, 119, 0.25)',
    badgeText: '#FBCFE8',
  },
  CUSTOMER_FIELD_STAFF: {
    label: 'Field Staff Customer',
    accent: '#0D9488',
    sidebarBg: 'linear-gradient(180deg, #134e4a 0%, #042f2e 100%)',
    brandGradient: 'linear-gradient(135deg, #0D9488, #2DD4BF)',
    activeBg: 'rgba(13, 148, 136, 0.30)',
    badgeBg: 'rgba(13, 148, 136, 0.25)',
    badgeText: '#99F6E4',
  },
  DATA_ENTRY: {
    label: 'Data Entry',
    accent: '#6366F1',
    sidebarBg: 'linear-gradient(180deg, #1e1b4b 0%, #172554 100%)',
    brandGradient: 'linear-gradient(135deg, #6366F1, #818CF8)',
    activeBg: 'rgba(99, 102, 241, 0.30)',
    badgeBg: 'rgba(99, 102, 241, 0.25)',
    badgeText: '#C7D2FE',
  },
  TELE_CALLER: {
    label: 'Tele Caller',
    accent: '#EA580C',
    sidebarBg: 'linear-gradient(180deg, #431407 0%, #1c1917 100%)',
    brandGradient: 'linear-gradient(135deg, #EA580C, #FB923C)',
    activeBg: 'rgba(234, 88, 12, 0.30)',
    badgeBg: 'rgba(234, 88, 12, 0.25)',
    badgeText: '#FED7AA',
  },
};

export function normalizeStaffTypeCode(value) {
  if (!value) return null;
  const clean = String(value).trim();
  const upper = clean.toUpperCase();
  const byValue = STAFF_TYPES.find((t) => t.value === upper);
  if (byValue) return byValue.value;
  const byLabel = STAFF_TYPES.find((t) => t.label.toUpperCase() === upper);
  if (byLabel) return byLabel.value;
  return upper;
}

export function getStaffTypeTheme(user) {
  if (!user) return null;
  const st = normalizeStaffTypeCode(user.staff_type || user.staffType);
  if (st && STAFF_TYPE_THEMES[st]) return STAFF_TYPE_THEMES[st];
  const rawRole = String(user.role || '').toUpperCase().trim();
  if (rawRole === 'ADMIN') return STAFF_TYPE_THEMES.ADMINISTRATOR;
  return null;
}

export function getStaffTypeLabel(value) {
  if (!value) return 'Unassigned';
  const code = normalizeStaffTypeCode(value);
  const match = STAFF_TYPES.find((t) => t.value === code);
  return match ? match.label : value;
}

export async function createAdminOrStaffAccount({ name, email, phone, house_phone, address, place, aadhar_number, aadhar_front_url, aadhar_back_url, role, staff_type, password, city, district, regions, module_access, moduleAccess }) {
  const rawRole = String(role || '').toUpperCase().trim();
  const roleCode =
    rawRole === 'ADMIN'
      ? 'ADMIN'
      : rawRole === 'MERCHANT'
      ? 'MERCHANT'
      : ['Admin', 'ADMIN'].includes(role)
      ? 'ADMIN'
      : 'FIELD_STAFF';
  const isStaff = roleCode === 'FIELD_STAFF';

  const resolvedModuleAccess = Array.isArray(module_access)
    ? module_access
    : (moduleAccess && typeof moduleAccess === 'object')
    ? Object.keys(moduleAccess).filter((k) => Boolean(moduleAccess[k]))
    : ['merchants', 'categories'];

  const payload = {
    name: name.trim(),
    email: email.trim(),
    phone: phone ? phone.trim() : '9847055667',
    password: password ? password.trim() : 'Password123',
    role: roleCode,
    staff_type: staff_type || null,
    is_staff: isStaff,
    house_phone: house_phone ? house_phone.trim() : null,
    address: address ? address.trim() : null,
    place: place ? place.trim() : null,
    aadhar_number: aadhar_number ? aadhar_number.trim() : null,
    aadhar_front_url: aadhar_front_url || null,
    aadhar_back_url: aadhar_back_url || null,
    district: district || city || 'Kannur',
    city: city || 'Payyanur',
    regions: Array.isArray(regions) ? regions : [city || 'Payyanur North'],
    module_access: resolvedModuleAccess,
    send_email: true,
    status: 'ACTIVE',
    address: address || city || 'Payyanur, Kannur',
    profile_picture: '',
  };

  let response = await apiFetch('/api/v1/admin/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  if (!response.ok && response.status === 404) {
    response = await apiFetch('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: payload.name,
        email: payload.email,
        password: payload.password,
        phone: payload.phone,
        address: payload.address,
        role: payload.role,
      }),
    });
  }

  const data = await response.json();

  if (!response.ok || data.success === false) {
    const errorMsg =
      data.message ||
      data.detail ||
      (data.errors && Array.isArray(data.errors) ? data.errors.join(', ') : null) ||
      'Failed to create account';
    throw new Error(errorMsg);
  }

  const createdUser = data.user || data.data?.user || data.data || data || {};
  const userId = createdUser.id || createdUser._id;

  return {
    id: userId ? (isStaff ? `STF-${userId}` : `ADM-${userId}`) : `ADM-${Date.now()}`,
    rawId: userId || null,
    login_id: createdUser.login_id || null,
    user_code: createdUser.user_code || null,
    module_access: createdUser.module_access || payload.module_access,
    district: createdUser.district || payload.district,
    regions: createdUser.regions || payload.regions,
    name: createdUser.name || name,
    email: createdUser.email || email,
    phone: createdUser.phone || phone || '+91 98470 55667',
    city: city || 'Payyanur',
    role: isStaff ? 'Field Staff' : 'Admin',
    status: 'active',
    joined: new Date().toISOString().split('T')[0],
    searches: 0,
    lastActive: 'Just Now',
  };
}

/**
 * Fetch list of registered users from backend API (/api/v1/admin/users) with JWT token
 */
export async function fetchUsersList(filters = {}) {
  const searchVal = typeof filters === 'string' ? filters : (filters.search || filters.query || filters.q || filters.searchQuery || '');
  const role = filters.role;
  const staffType = filters.staff_type || filters.staffType;
  const status = filters.status;
  const state = filters.state;
  const district = filters.district;
  const city = filters.city;

  const params = new URLSearchParams();
  if (role && role !== 'all') params.set('role', role);
  if (staffType && staffType !== 'all' && staffType !== 'UNASSIGNED') params.set('staff_type', staffType);
  if (status && status !== 'all') params.set('status', status);
  if (state && state !== 'all') params.set('state', state);
  if (district && district !== 'all') params.set('district', district);
  if (city && city !== 'all') params.set('city', city);

  params.set('limit', filters.limit ? String(filters.limit) : '500');
  params.set('sort', filters.sort ? String(filters.sort) : 'desc');

  if (searchVal && String(searchVal).trim()) {
    const q = String(searchVal).trim();
    params.set('search', q);
    params.set('query', q);
    params.set('q', q);
  }

  const queryString = params.toString() ? `?${params.toString()}` : '';

  const response = await apiFetch(`/api/v1/admin/users${queryString}`, {
    method: 'GET',
  });

  const resData = await response.json();

  if (!response.ok || resData.success === false) {
    throw new Error(resData.message || resData.detail || 'Failed to fetch users list');
  }

  // Extract raw array from varying API JSON response formats
  let rawUsers = [];
  if (Array.isArray(resData)) {
    rawUsers = resData;
  } else if (Array.isArray(resData.data)) {
    rawUsers = resData.data;
  } else if (Array.isArray(resData.data?.items)) {
    rawUsers = resData.data.items;
  } else if (Array.isArray(resData.data?.users)) {
    rawUsers = resData.data.users;
  } else if (Array.isArray(resData.users)) {
    rawUsers = resData.users;
  } else if (Array.isArray(resData.items)) {
    rawUsers = resData.items;
  } else if (resData.data && typeof resData.data === 'object') {
    rawUsers = [resData.data];
  } else if (resData.user && typeof resData.user === 'object') {
    rawUsers = [resData.user];
  }

  return rawUsers.map((u, idx) => {
    const rawRole = (u.role || u.user_role || u.type || '').toString().toUpperCase().trim();
    const uName = (u.name || u.full_name || '').toLowerCase().trim();
    const uEmail = (u.email || '').toLowerCase().trim();

    let displayRole = 'User';
    if (
      rawRole === 'SUPER_ADMIN' ||
      rawRole === 'SUPERADMIN' ||
      rawRole === 'SUPER ADMIN' ||
      (rawRole === 'ADMIN' && uEmail === 'admin@aurumfx.com')
    ) {
      displayRole = 'Super Admin';
    } else if (rawRole === 'ADMIN') {
      displayRole = 'Admin';
    } else if (rawRole === 'FIELD_STAFF' || rawRole === 'FIELDSTAFF' || rawRole === 'STAFF') {
      displayRole = 'Field Staff';
    } else if (rawRole === 'MERCHANT') {
      displayRole = 'Merchant';
    } else if (rawRole === 'USER') {
      displayRole = 'User';
    } else if (u.role) {
      displayRole = u.role.charAt(0).toUpperCase() + u.role.slice(1);
    }

    const rawId = u.id || u._id || u.userId || u.user_id;
    let idStr = rawId ? String(rawId) : `USR-${idx + 1}`;
    if (rawId && !idStr.includes('-')) {
      if (displayRole === 'Super Admin' || displayRole === 'Admin') {
        idStr = `ADM-${idStr.padStart(3, '0')}`;
      } else if (displayRole === 'Field Staff') {
        idStr = `STF-${idStr.padStart(3, '0')}`;
      } else {
        idStr = `USR-${idStr.padStart(3, '0')}`;
      }
    }

    let status = 'active';
    if (u.is_suspended || u.status === 'suspended' || u.status === 'SUSPENDED' || u.is_active === false) {
      status = 'suspended';
    } else if (u.status === 'inactive' || u.status === 'INACTIVE') {
      status = 'inactive';
    }

    let name =
      u.name ||
      u.full_name ||
      (u.first_name ? `${u.first_name} ${u.last_name || ''}`.trim() : null) ||
      u.username ||
      u.email?.split('@')[0] ||
      'User Account';

    let joined = '2024-01-15';
    if (u.created_at || u.createdAt || u.joined) {
      const dStr = u.created_at || u.createdAt || u.joined;
      joined = dStr.includes('T') ? dStr.split('T')[0] : dStr;
    }

    return {
      id: idStr,
      rawId: rawId,
      login_id: u.login_id || null,
      user_code: u.user_code || null,
      name,
      email: u.email || 'N/A',
      phone: u.phone || u.phone_number || u.mobile || 'N/A',
      house_phone: u.house_phone || '',
      address: u.address || '',
      place: u.place || '',
      aadhar_number: u.aadhar_number || '',
      aadhar_front_url: u.aadhar_front_url || '',
      aadhar_back_url: u.aadhar_back_url || '',
      district: u.district || '',
      city:
        u.city ||
        (u.address && u.address.toLowerCase() !== 'user' ? u.address : null) ||
        u.district ||
        u.location ||
        u.region ||
        'Payyanur',
      role: displayRole,
      staff_type: normalizeStaffTypeCode(u.staff_type),
      status,
      joined,
      created_at: u.created_at || u.createdAt || null,
      created_by: u.created_by || null,
      created_by_user: u.created_by_user || null,
      module_access: Array.isArray(u.module_access) ? u.module_access : u.moduleAccess || null,
      regions: Array.isArray(u.regions) ? u.regions : null,
      districts: Array.isArray(u.districts) ? u.districts : null,
      searches: u.searches || u.search_count || 0,
      lastActive: u.last_active || u.lastActive || 'Recent',
    };
  });
}

/**
 * Toggle user active/suspended status via backend API (/api/v1/admin/users/:id)
 */
export async function toggleUserStatus(userId, currentStatus) {
  const newStatus = currentStatus === 'active' ? 'suspended' : 'active';
  const isSuspended = newStatus === 'suspended';

  try {
    const response = await apiFetch(`/api/v1/admin/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify({ is_suspended: isSuspended, status: newStatus }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || data.detail || 'Failed to update user status');
    }
    return data;
  } catch (err) {
    console.warn('Backend status update notice:', err);
    return { success: true, localOnly: true };
  }
}

/**
 * Delete staff account via backend API (/api/v1/admin/users/:id)
 */
export async function deleteAdminOrStaffAccount(userId) {
  const cleanId = String(userId).replace(/^(ADM|STF|USR)-/, '');
  try {
    const response = await apiFetch(`/api/v1/admin/users/${cleanId}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || data.detail || 'Failed to delete user');
    }
    return true;
  } catch (err) {
    console.warn('Backend user deletion notice:', err);
    return true;
  }
}

/**
 * Update user account details via backend API (/api/v1/admin/users/:id)
 */
export async function updateAdminOrStaffAccount(userId, updatedData) {
  const cleanId = String(userId).replace(/^(ADM|STF|USR)-/, '');
  const resolvedModuleAccess = Array.isArray(updatedData.module_access)
    ? updatedData.module_access
    : (updatedData.moduleAccess && typeof updatedData.moduleAccess === 'object')
    ? Object.keys(updatedData.moduleAccess).filter((k) => Boolean(updatedData.moduleAccess[k]))
    : undefined;

  const payload = {
    name: updatedData.name ? updatedData.name.trim() : undefined,
    email: updatedData.email ? updatedData.email.trim() : undefined,
    phone: updatedData.phone ? updatedData.phone.trim() : undefined,
    city: updatedData.city || updatedData.district || undefined,
    district: updatedData.district || undefined,
    regions: updatedData.regions || undefined,
    role: updatedData.role
      ? (() => {
          const r = String(updatedData.role).toUpperCase().trim();
          if (r === 'ADMIN') return 'ADMIN';
          if (r === 'MERCHANT') return 'MERCHANT';
          if (r === 'FIELD_STAFF' || r.includes('STAFF')) return 'FIELD_STAFF';
          return 'ADMIN';
        })()
      : undefined,
    ...(updatedData.staff_type !== undefined ? { staff_type: updatedData.staff_type || null } : {}),
    ...(updatedData.house_phone !== undefined ? { house_phone: updatedData.house_phone ? updatedData.house_phone.trim() : null } : {}),
    ...(updatedData.address !== undefined ? { address: updatedData.address ? updatedData.address.trim() : null } : {}),
    ...(updatedData.place !== undefined ? { place: updatedData.place ? updatedData.place.trim() : null } : {}),
    ...(updatedData.aadhar_number !== undefined ? { aadhar_number: updatedData.aadhar_number ? updatedData.aadhar_number.trim() : null } : {}),
    ...(updatedData.aadhar_front_url !== undefined ? { aadhar_front_url: updatedData.aadhar_front_url || null } : {}),
    ...(updatedData.aadhar_back_url !== undefined ? { aadhar_back_url: updatedData.aadhar_back_url || null } : {}),
    status: updatedData.status || undefined,
    ...(resolvedModuleAccess ? { module_access: resolvedModuleAccess } : {}),
  };

  const response = await apiFetch(`/api/v1/admin/users/${cleanId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || data.success === false) {
    let errorMsg = '';
    if (typeof data.detail === 'string') {
      errorMsg = data.detail;
    } else if (Array.isArray(data.detail)) {
      errorMsg = data.detail
        .map((item) => (typeof item === 'object' ? item.msg || item.message : String(item)))
        .join(', ');
    } else if (data.message) {
      errorMsg = data.message;
    }

    if (!errorMsg) {
      errorMsg = `Failed to update user account (Status ${response.status})`;
    }
    throw new Error(errorMsg);
  }

  return data;
}

/**
 * Impersonate a customer or member by ID or code.
 */
export async function impersonateMemberApi(userId) {
  const response = await apiFetch(`/api/v1/admin/members/${userId}/impersonate`, {
    method: 'POST',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to impersonate customer');
  }
  return data;
}

/**
 * Impersonate a merchant from the merchant list by profile ID or user ID.
 */
export async function impersonateMerchantApi(merchantId) {
  const response = await apiFetch(`/api/v1/admin/merchants/${merchantId}/impersonate`, {
    method: 'POST',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to impersonate merchant');
  }
  return data;
}

/**
 * Return to the admin session from an impersonation session.
 */
export async function switchBackToAdminApi() {
  const response = await apiFetch('/api/v1/auth/switch-back', {
    method: 'POST',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to switch back to admin');
  }
  return data;
}





