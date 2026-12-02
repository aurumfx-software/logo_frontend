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
  merchants: true,
  customers: false,
  products: false,
  merchant_portal: true,
  categories: true,
  geography: true,
  reports: true,
  registrations: false,
  users: false,
  subscriptions: false,
  subscribers: false,
  wallet: false,
  promotions: false,
  complaints: false,
  content: false,
  cash_in_hand: false,
};

export const MODULE_NAMES = [
  { key: 'dashboard', label: 'Dashboard Overview', path: '/dashboard', description: 'View dashboard analytics & summary cards' },
  { key: 'merchants', label: 'Merchants List & Management', path: '/merchants', description: 'View & manage registered merchants' },
  { key: 'customers', label: 'Customers', path: '/customers', description: 'View and manage customer accounts' },
  { key: 'products', label: 'Products & Orders', path: '/products', description: 'View products and manage orders' },
  { key: 'merchant_portal', label: 'Logo Merchant Portal', path: '/merchant', description: 'Manage merchant profile and promotions' },
  { key: 'categories', label: 'Category Directory', path: '/categories', description: 'Browse and manage business categories' },
  { key: 'geography', label: 'Geography & Zones', path: '/geography', description: 'View assigned regions and locations' },
  { key: 'reports', label: 'Analytics & Reports', path: '/reports', description: 'Access operational reports and stats' },
  { key: 'registrations', label: 'Registration Approvals', path: '/registration-requests', description: 'Approve or reject new merchant signups' },
  { key: 'users', label: 'Staff & User Accounts', path: '/users', description: 'View user accounts & team member directory' },
  { key: 'subscriptions', label: 'Subscriptions', path: '/subscriptions', description: 'Manage subscription packages' },
  { key: 'subscribers', label: 'Subscribers', path: '/subscribers', description: 'View subscriber accounts and plans' },
  { key: 'wallet', label: 'Platform Wallet', path: '/wallet', description: 'View and manage the platform wallet' },
  { key: 'promotions', label: 'Promotions & Banners', path: '/promotions', description: 'Manage platform promotions & ads' },
  { key: 'complaints', label: 'Complaints & Support', path: '/complaints', description: 'Handle customer complaints & tickets' },
  { key: 'content', label: 'Content Management', path: '/content', description: 'Edit platform pages, FAQs & notices' },
  { key: 'cash_in_hand', label: 'Cash in Hand', path: '/cash-transactions', description: 'View approved Cash in Hand registrations' },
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
export function getRoleDisplayTitle(user) {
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

const SUPER_ADMIN_EMAILS = [
  'aurumfxsoftware@gmail.com',
  'admin@logoapp.com',
  'admin@aurumfx.com',
];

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
  if (raw === 'SUPER_ADMIN' || raw === 'SUPER ADMIN' || raw === 'SUPERADMIN') return true;
  if (SUPER_ADMIN_EMAILS.includes(email)) return true;
  if (raw === 'ADMIN') {
    const mods = getUserModuleAccessList(user);
    // Main admins created without module restrictions retain full access
    if (!mods || mods.length === 0) return true;
  }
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
  if (userMods && userMods.length > 0) {
    if (moduleKey === 'cash_in_hand' && userMods.includes('cash_transactions')) return true;
    return userMods.includes(moduleKey);
  }

  if (role === ROLES.ADMIN) return true;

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
