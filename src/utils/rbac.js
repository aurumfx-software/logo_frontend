/**
 * Role-Based Access Control (RBAC) & Dynamic Staff Permissions Utilities
 * Enforces two roles: ADMIN and STAFF.
 * Allows ADMIN to dynamically configure module access permissions for STAFF.
 */

export const ROLES = {
  ADMIN: 'ADMIN',
  STAFF: 'STAFF',
  MERCHANT: 'MERCHANT',
  SELLER: 'SELLER',
};

// Default modules access configuration for Staff role
export const DEFAULT_STAFF_PERMISSIONS = {
  dashboard: true,
  registrations: false,
  merchants: true,
  customers: false,
  products: false,
  categories: true,
  users: false,
  promotions: false,
  subscriptions: false,
  subscribers: false,
  wallet: false,
  cash_in_hand: false,
  complaints: false,
  content: false,
  geography: true,
  reports: true,
  activity_logs: false,
};

export const MODULE_NAMES = [
  { key: 'dashboard', label: 'Dashboard', path: '/dashboard', description: 'Main dashboard analytics & summary cards' },
  { key: 'registrations', label: 'Registrations', path: '/registration-requests', description: 'Approve or reject registrations & requests' },
  { key: 'merchants', label: 'Merchants', path: '/merchants', description: 'View & manage registered merchants' },
  { key: 'customers', label: 'Customers', path: '/customers', description: 'View & manage customer accounts' },
  { key: 'products', label: 'Products & Orders', path: '/products', description: 'Manage products and orders' },
  { key: 'categories', label: 'Categories', path: '/categories', description: 'Browse and manage business categories' },
  { key: 'users', label: 'Staff & User Accounts', path: '/users', description: 'Manage sub-admin & staff accounts' },
  { key: 'promotions', label: 'Promotions', path: '/promotions', description: 'Manage platform promotions & ads' },
  { key: 'subscriptions', label: 'Subscriptions', path: '/subscriptions', description: 'Manage subscription packages' },
  { key: 'subscribers', label: 'Subscribers', path: '/subscribers', description: 'View subscriber accounts and plans' },
  { key: 'wallet', label: 'Platform Wallet', path: '/wallet', description: 'View and manage the platform wallet' },
  { key: 'cash_in_hand', label: 'Cash Transactions', path: '/cash-transactions', description: 'View Razorpay & Cash in Hand transactions' },
  { key: 'complaints', label: 'Complaints', path: '/complaints', description: 'Handle customer complaints & tickets' },
  { key: 'content', label: 'Content', path: '/content', description: 'Edit platform pages, FAQs & notices' },
  { key: 'geography', label: 'Geography', path: '/geography', description: 'View assigned regions and locations' },
  { key: 'reports', label: 'Reports', path: '/reports', description: 'Access operational reports and stats' },
  { key: 'activity_logs', label: 'Activity Logs', path: '/activity-logs', description: 'View sub-admin & system activity logs' },
];

/**
 * Retrieve current dynamic Staff permissions from localStorage
 */
export function getStaffPermissions() {
  try {
    const stored = localStorage.getItem('logo_admin_staff_permissions');
    if (stored) {
      return { ...DEFAULT_STAFF_PERMISSIONS, ...JSON.parse(stored) };
    }
  } catch (e) {
    console.error('Error reading staff permissions from localStorage:', e);
  }
  return { ...DEFAULT_STAFF_PERMISSIONS };
}

/**
 * Save updated Staff permissions to localStorage and notify UI
 */
export function saveStaffPermissions(newPermissions) {
  try {
    localStorage.setItem('logo_admin_staff_permissions', JSON.stringify(newPermissions));
    window.dispatchEvent(new Event('staff-permissions-updated'));
  } catch (e) {
    console.error('Error saving staff permissions:', e);
  }
}

/**
 * Normalizes user role string from backend or session to standard ROLES enum (ADMIN, MERCHANT, or STAFF)
 */
export function normalizeRole(user) {
  if (!user) return ROLES.STAFF;
  const raw = (user.role || user.user_role || user.type || '').toString().toUpperCase().trim();
  const email = (user.email || '').toString().toLowerCase().trim();

  if (email === 'user01@gmail.com' || raw === 'SELLER') {
    return ROLES.SELLER;
  }

  if (raw === 'MERCHANT' || email === 'merchent@gmail.com') {
    return ROLES.MERCHANT;
  }

  if (raw.includes('ADMIN') || raw === 'SUPER_ADMIN' || raw === 'SUPER ADMIN') {
    return ROLES.ADMIN;
  }
  return ROLES.STAFF;
}

/**
 * Get human-readable role display title
 */
const STAFF_TYPE_LABELS = {
  FIELD_CEO: 'CEO',
  HEAD_OFFICE_MANAGER: 'HO Manager',
  ADMINISTRATOR: 'Admin',
  ACCOUNTANT: 'Accountant',
  AREA_MANAGER: 'Area Manager',
  MERCHANT_STAFF: 'Merchant Staff',
  CUSTOMER_FIELD_STAFF: 'Field Staff Customer',
  DATA_ENTRY: 'Data Entry',
  TELE_CALLER: 'Tele Caller',
};

export function getRoleDisplayTitle(user) {
  const st = String(user?.staff_type || user?.staffType || '').toUpperCase().trim();
  if (st && STAFF_TYPE_LABELS[st]) {
    return STAFF_TYPE_LABELS[st];
  }
  const normalized = normalizeRole(user);
  switch (normalized) {
    case ROLES.ADMIN:
      return 'Admin';
    case ROLES.MERCHANT:
      return 'Merchant';
    case ROLES.SELLER:
      return 'Subscriber Seller';
    case ROLES.STAFF:
    default:
      return 'Staff';
  }
}

export function isPortalStaff(user) {
  if (!user) return false;
  if (isMainSuperAdmin(user)) return true;
  const raw = String(user.role || user.user_role || user.type || '').toUpperCase().trim();
  if (['ADMIN', 'SUPER_ADMIN', 'SUPER ADMIN', 'SUPERADMIN', 'STAFF'].includes(raw)) {
    return true;
  }
  if (user.is_portal_staff) return true;
  if (user.staff_type || user.staffType) return true;
  if (raw === 'FIELD_STAFF' && Array.isArray(user.module_access) && user.module_access.length > 0) {
    return true;
  }
  return false;
}

export function getDefaultPortalRoute(user) {
  if (!user) return '/login';
  if (isMainSuperAdmin(user)) return '/dashboard';
  if (canAccessModule(user, 'dashboard')) return '/dashboard';
  for (const mod of MODULE_NAMES) {
    if (canAccessModule(user, mod.key)) {
      return mod.path;
    }
  }
  return '/dashboard';
}

export function canCreateInModule(user) {
  return isMainSuperAdmin(user) || isPortalStaff(user);
}

const CREATED_STORAGE_PREFIX = 'logo_role_created_ids_';

function _getActorTokens(user) {
  if (!user) return [];
  return [user.id, user.user_id, user.userCode, user.user_code, user.login_id, user.email]
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    .map((v) => String(v).trim().toLowerCase());
}

export function getCreatedRecordIds(moduleKey, user) {
  if (!user || isMainSuperAdmin(user)) return [];
  const uid = user.id || user.user_id || user.user_code || user.email;
  if (!uid) return [];
  try {
    const raw = localStorage.getItem(`${CREATED_STORAGE_PREFIX}${uid}_${moduleKey}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map((id) => String(id)) : [];
  } catch {
    return [];
  }
}

export function recordCreatedByUser(moduleKey, user, recordIds) {
  if (!user || isMainSuperAdmin(user) || recordIds === undefined || recordIds === null) return;
  const uid = user.id || user.user_id || user.user_code || user.email;
  if (!uid) return;
  const listToAdd = (Array.isArray(recordIds) ? recordIds : [recordIds])
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    .map((v) => String(v).trim());
  if (listToAdd.length === 0) return;
  try {
    const key = `${CREATED_STORAGE_PREFIX}${uid}_${moduleKey}`;
    const existing = getCreatedRecordIds(moduleKey, user);
    const merged = Array.from(new Set([...existing, ...listToAdd]));
    localStorage.setItem(key, JSON.stringify(merged));
  } catch {}
}

export function filterCreatedByCurrentUser(moduleKey, list, user, { allowUserIdMatch = false } = {}) {
  if (!Array.isArray(list)) return [];
  if (!user || isMainSuperAdmin(user)) return list;
  const tokens = _getActorTokens(user);
  const localIds = new Set(getCreatedRecordIds(moduleKey, user));
  return list.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    const itemIdCandidates = [
      item.id,
      item.rawId,
      item.user_id,
      item.login_id,
      item.user_code,
      item.merchant_id,
      item.product_id,
      item.package_id,
      item.order_id,
      item.email,
    ];
    if (
      itemIdCandidates.some(
        (v) => v !== undefined && v !== null && String(v).trim() !== '' && localIds.has(String(v).trim())
      )
    ) {
      return true;
    }
    const candidates = [
      item.created_by,
      item.createdBy,
      item.created_by_id,
      item.created_by_user_id,
      item.created_by_admin_id,
      item.initiated_by_user_id,
      item.seller_id,
      item.author_id,
      item.created_by_user?.id,
      item.created_by_user?.user_code,
      item.created_by_user?.email,
    ];
    if (allowUserIdMatch) {
      candidates.push(item.user_id, item.userId);
    }
    return candidates
      .filter((c) => c !== undefined && c !== null && String(c).trim() !== '')
      .some((c) => tokens.includes(String(c).trim().toLowerCase()));
  });
}

const SUPER_ADMIN_EMAILS = ['admin@aurumfx.com'];

export function getUserModuleAccessList(user) {
  if (!user) return null;
  const raw = user.module_access ?? user.moduleAccess ?? user.module_permissions;
  if (Array.isArray(raw)) {
    return raw.map((k) => String(k).trim()).filter(Boolean);
  }
  if (raw && typeof raw === 'object') {
    return Object.keys(raw).filter((k) => Boolean(raw[k]));
  }
  return null;
}

export function isMainSuperAdmin(user) {
  if (!user) return false;
  const raw = (user.role || user.user_role || user.type || '').toString().toUpperCase().trim();
  const email = (user.email || '').toString().toLowerCase().trim();
  const isAdminRole = raw === 'ADMIN' || raw === 'SUPER_ADMIN' || raw === 'SUPER ADMIN' || raw === 'SUPERADMIN';
  if (!isAdminRole) return false;
  if (SUPER_ADMIN_EMAILS.includes(email)) return true;
  if (raw === 'SUPER_ADMIN' || raw === 'SUPER ADMIN' || raw === 'SUPERADMIN') return true;
  return false;
}

export function getUserAllowedLocations(user) {
  if (!user || isMainSuperAdmin(user)) return null;
  const tokens = new Set();
  const addToken = (val) => {
    if (!val) return;
    String(val)
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
      .forEach((s) => tokens.add(s));
  };
  addToken(user.district);
  if (Array.isArray(user.districts)) user.districts.forEach(addToken);
  if (Array.isArray(user.regions)) user.regions.forEach(addToken);
  addToken(user.city);
  return tokens.size > 0 ? Array.from(tokens) : null;
}

export function matchesUserLocation(user, record) {
  const allowed = getUserAllowedLocations(user);
  if (!allowed || allowed.length === 0) return true;
  if (!record) return false;
  const fields = [
    record.district,
    record.city,
    record.location,
    record.place,
    record.address,
    record.state,
  ]
    .filter(Boolean)
    .map((v) => String(v).toLowerCase());
  if (fields.length === 0) return false;
  return allowed.some((loc) => fields.some((f) => f === loc || f.includes(loc) || loc.includes(f)));
}

/**
 * Check if user has access to a specific module path or key
 */
export function canAccessModule(user, moduleKey) {
  if (!user) return false;
  const role = normalizeRole(user);
  if (isMainSuperAdmin(user)) return true;
  if (role === ROLES.SELLER) {
    return moduleKey === 'products';
  }
  if (role === ROLES.MERCHANT) {
    return moduleKey === 'merchant_portal' || moduleKey === 'products';
  }

  const userMods = getUserModuleAccessList(user);
  if (userMods !== null) {
    if (moduleKey === 'cash_in_hand' && userMods.includes('cash_transactions')) return true;
    return userMods.includes(moduleKey);
  }

  const perms = getStaffPermissions();
  return !!perms[moduleKey];
}

/**
 * Check if user role matches allowed roles or custom module permission
 */
export function hasAccess(user, allowedRoles = [], moduleKey = null) {
  if (!user) return false;
  const userRole = normalizeRole(user);
  if (isMainSuperAdmin(user)) return true;
  if (userRole === ROLES.SELLER) {
    return allowedRoles.includes(ROLES.SELLER) || moduleKey === 'products';
  }
  if (userRole === ROLES.MERCHANT) {
    return allowedRoles.includes(ROLES.MERCHANT) || moduleKey === 'merchant_portal' || moduleKey === 'products';
  }

  if (moduleKey) {
    return canAccessModule(user, moduleKey);
  }

  if (userRole === ROLES.ADMIN) return true;

  return allowedRoles.includes(userRole);
}

/**
 * Permission check helpers for UI elements
 */
export function isAdmin(user) {
  return normalizeRole(user) === ROLES.ADMIN;
}

export function isAdminOrAbove(user) {
  return isAdmin(user);
}

export function isSuperAdmin(user) {
  return isAdmin(user);
}

export function isStaff(user) {
  return normalizeRole(user) === ROLES.STAFF;
}

export function isFieldStaff(user) {
  return isStaff(user);
}

export function canManageUsersPage(user) {
  return canAccessModule(user, 'users');
}

export function canCreateAdminAccount(user) {
  return isAdmin(user);
}

export function canCreateFieldStaffAccount(user) {
  return isAdmin(user);
}

export function canModifyCategories(user) {
  return canAccessModule(user, 'categories');
}

export function canDeleteMerchant(user) {
  return isAdmin(user);
}

export function canApproveRegistrations(user) {
  return canAccessModule(user, 'registrations');
}

// ---------------------------------------------------------------------------
// Staff Creation -> Super Admin Approval Queue
// Staff can Edit & Delete their own created items ONLY while status === 'PENDING'.
// Once Super Admin approves ('APPROVED'), Staff sees ONLY the View button.
// ---------------------------------------------------------------------------
const STAFF_SUBMISSIONS_KEY = 'logo_staff_submissions_v1';

function _extractRecordIdCandidates(item) {
  if (!item || typeof item !== 'object') return [];
  return [
    item.id,
    item.rawId,
    item.user_id,
    item.login_id,
    item.user_code,
    item.merchant_id,
    item.product_id,
    item.package_id,
    item.order_id,
    item.category_id,
    item.promotion_id,
    item.code,
    item.email,
  ]
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    .map((v) => String(v).trim());
}

export function getStaffSubmissions() {
  try {
    const raw = localStorage.getItem(STAFF_SUBMISSIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function _saveStaffSubmissions(list) {
  try {
    localStorage.setItem(STAFF_SUBMISSIONS_KEY, JSON.stringify(list));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('logo-staff-submissions-changed', { detail: { count: list.length } }));
    }
  } catch {}
}

export function submitForAdminApproval({ moduleKey, moduleLabel, user, recordIds, title, subtitle }) {
  if (!user || isMainSuperAdmin(user)) return null;
  const ids = (Array.isArray(recordIds) ? recordIds : [recordIds])
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    .map((v) => String(v).trim());
  if (ids.length === 0) return null;

  recordCreatedByUser(moduleKey, user, ids);

  const list = getStaffSubmissions();
  const existingIdx = list.findIndex(
    (s) => s.moduleKey === moduleKey && Array.isArray(s.recordIds) && s.recordIds.some((rid) => ids.includes(String(rid)))
  );

  const entry = {
    id: existingIdx >= 0 ? list[existingIdx].id : `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    moduleKey,
    moduleLabel: moduleLabel || moduleKey,
    recordIds: ids,
    title: title || ids[0],
    subtitle: subtitle || '',
    createdBy: {
      id: user.id || user.user_id || user.user_code || user.email || '',
      name: user.name || user.full_name || user.email || 'Staff User',
      email: user.email || '',
      role: user.role || 'STAFF',
      staff_type: user.staff_type || '',
    },
    status: 'PENDING',
    createdAt: new Date().toISOString(),
    reviewedAt: null,
  };

  if (existingIdx >= 0) {
    list[existingIdx] = { ...list[existingIdx], ...entry, status: list[existingIdx].status || 'PENDING' };
  } else {
    list.unshift(entry);
  }
  _saveStaffSubmissions(list);
  return entry;
}

export function updateStaffSubmissionStatus(submissionId, newStatus) {
  const list = getStaffSubmissions();
  const idx = list.findIndex((s) => s.id === submissionId);
  if (idx < 0) return null;
  list[idx] = {
    ...list[idx],
    status: newStatus,
    reviewedAt: new Date().toISOString(),
  };
  _saveStaffSubmissions(list);
  return list[idx];
}

export function removeStaffSubmissionByRecord(moduleKey, recordIds) {
  const ids = (Array.isArray(recordIds) ? recordIds : [recordIds])
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    .map((v) => String(v).trim());
  if (ids.length === 0) return;
  const list = getStaffSubmissions();
  const filtered = list.filter(
    (s) => !(s.moduleKey === moduleKey && Array.isArray(s.recordIds) && s.recordIds.some((rid) => ids.includes(String(rid))))
  );
  if (filtered.length !== list.length) {
    _saveStaffSubmissions(filtered);
  }
}

export function getRecordApprovalStatus(moduleKey, item) {
  const candidates = _extractRecordIdCandidates(item);
  if (candidates.length === 0) return 'PENDING';
  const list = getStaffSubmissions();
  const match = list.find(
    (s) =>
      s.moduleKey === moduleKey &&
      Array.isArray(s.recordIds) &&
      s.recordIds.some((rid) => candidates.includes(String(rid)))
  );
  return match?.status || 'PENDING';
}

export function canStaffEditOrDeleteRow(moduleKey, item, user) {
  if (isMainSuperAdmin(user)) return true;
  if (!user) return false;
  return getRecordApprovalStatus(moduleKey, item) === 'PENDING';
}

export function hasPendingStaffSubmission(moduleKey, item) {
  const candidates = _extractRecordIdCandidates(item);
  if (candidates.length === 0) return false;
  const list = getStaffSubmissions();
  const match = list.find(
    (s) =>
      s.moduleKey === moduleKey &&
      Array.isArray(s.recordIds) &&
      s.recordIds.some((rid) => candidates.includes(String(rid)))
  );
  return Boolean(match && match.status === 'PENDING');
}
