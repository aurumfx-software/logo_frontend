import React, { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  HiOutlineViewGrid,
  HiOutlineClipboardCheck,
  HiOutlineCollection,
  HiOutlineOfficeBuilding,
  HiOutlineUsers,
  HiOutlineSpeakerphone,
  HiOutlineExclamationCircle,
  HiOutlineDocumentText,
  HiOutlineGlobe,
  HiOutlineChartBar,
  HiOutlineLogout,
  HiOutlineShoppingBag,
  HiOutlineCreditCard,
  HiOutlineTag,
  HiOutlineUserGroup,
  HiOutlineUser,
  HiOutlineTruck,
  HiOutlineCube,
  HiOutlineSparkles,
  HiOutlineQuestionMarkCircle,
  HiOutlinePhone,
  HiOutlineChatAlt2,
  HiOutlineHome,
  HiOutlineChevronDown,
  HiOutlineChevronRight,
  HiOutlineShieldCheck,
  HiOutlineCash,
  HiOutlineClipboardList,
} from 'react-icons/hi';
import { useAuth } from '../../context/AuthContext';
import { normalizeRole, getRoleDisplayTitle, ROLES, getStaffPermissions, isMainSuperAdmin, canAccessModule, isPortalStaff, getUserModuleAccessList, filterCreatedByCurrentUser } from '../../utils/rbac';
import { getStaffTypeTheme } from '../../api/userApi';
import { fetchAdminWithdrawals } from '../../api/walletApi';
import { apiFetch } from '../../api/apiClient';
import { getCustomerToken, getStoredCustomerUser, logoutCustomerSession } from '../../api/customerApi';
import { getMerchantToken, getStoredMerchantUser, logoutMerchantSession } from '../../api/merchantApi';

const ALL_NAV_ITEMS = [
  {
    title: 'Main Navigation',
    items: [
      { key: 'dashboard', path: '/dashboard', icon: HiOutlineViewGrid, label: 'Dashboard' },
    ],
  },
  {
    title: 'Directory & Management',
    items: [
      { key: 'registrations', path: '/registration-requests', icon: HiOutlineClipboardCheck, label: 'Registrations', badge: 12 },
      { key: 'merchants', path: '/merchants', icon: HiOutlineOfficeBuilding, label: 'Merchants' },
      { key: 'customers', path: '/customers', icon: HiOutlineUserGroup, label: 'Customers' },
      { key: 'products', path: '/products', icon: HiOutlineShoppingBag, label: 'Products & Orders' },
      { key: 'ecommerce_orders', path: '/ecommerce-orders', icon: HiOutlineTruck, label: 'E-Commerce Orders', adminOnly: true },
      { key: 'categories', path: '/categories', icon: HiOutlineCollection, label: 'Categories' },
      { key: 'users', path: '/users', icon: HiOutlineUsers, label: 'Staff & User Accounts' },
    ],
  },
  {
    title: 'Operations & Insights',
    items: [
      { key: 'promotions', path: '/promotions', icon: HiOutlineSpeakerphone, label: 'Promotions' },
      { key: 'subscriptions', path: '/subscriptions', icon: HiOutlineTag, label: 'Subscriptions' },
      { key: 'subscribers', path: '/subscribers', icon: HiOutlineShieldCheck, label: 'Subscribers' },
      { key: 'wallet', path: '/wallet', icon: HiOutlineCreditCard, label: 'Platform Wallet' },
      // { key: 'withdrawals', path: '/withdrawals', icon: HiOutlineCreditCard, label: 'Withdrawals', adminOnly: true },
      { key: 'cash_in_hand', path: '/cash-transactions', icon: HiOutlineCash, label: 'Cash Transactions', staffLabel: 'Cash in Hand' },
      { key: 'complaints', path: '/complaints', icon: HiOutlineExclamationCircle, label: 'Complaints' },
      { key: 'content', path: '/content', icon: HiOutlineDocumentText, label: 'Content' },
      { key: 'geography', path: '/geography', icon: HiOutlineGlobe, label: 'Geography' },
      { key: 'reports', path: '/reports', icon: HiOutlineChartBar, label: 'Reports' },
      { key: 'activity_logs', path: '/activity-logs', icon: HiOutlineClipboardList, label: 'Activity Logs', adminOnly: true },
    ],
  },
];

export default function Sidebar({ collapsed, mobileOpen, onCloseMobile }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [staffPerms, setStaffPerms] = useState(() => getStaffPermissions());
  const [regBadgeCount, setRegBadgeCount] = useState(() => {
    try {
      const stored = localStorage.getItem('registration_requests_count');
      if (stored !== null) {
        const parsed = parseInt(stored, 10);
        return isNaN(parsed) ? 12 : Math.max(0, parsed);
      }
    } catch (e) {}
    return 12;
  });
  const [withdrawalsBadgeCount, setWithdrawalsBadgeCount] = useState(() => {
    try {
      const stored = localStorage.getItem('pending_withdrawals_count');
      if (stored !== null) {
        const parsed = parseInt(stored, 10);
        return isNaN(parsed) ? 0 : Math.max(0, parsed);
      }
    } catch (e) {}
    return 0;
  });
  const [complaintsBadgeCount, setComplaintsBadgeCount] = useState(() => {
    try {
      const stored = localStorage.getItem('open_complaints_count');
      if (stored !== null) {
        const parsed = parseInt(stored, 10);
        return isNaN(parsed) ? 0 : Math.max(0, parsed);
      }
    } catch (e) {}
    return 0;
  });

  const searchParams = new URLSearchParams(location.search || '');
  const onMerchantRoute = location.pathname.startsWith('/merchant');
  const storedCustomer = getCustomerToken() ? getStoredCustomerUser() : null;
  const storedMerchant = getMerchantToken() ? getStoredMerchantUser() : null;
  const forceCustomerView = searchParams.get('view') === 'customer' && Boolean(storedCustomer);

  let effectiveUser = user;
  if (onMerchantRoute && !user && storedMerchant) {
    effectiveUser = {
      ...storedMerchant,
      name: storedMerchant.business_name || storedMerchant.name || storedMerchant.owner_name || 'Merchant',
      role: 'MERCHANT',
    };
  } else if ((forceCustomerView || !user) && storedCustomer) {
    effectiveUser = { ...storedCustomer, role: storedCustomer.role || 'CUSTOMER' };
  } else if (!user && storedMerchant) {
    effectiveUser = {
      ...storedMerchant,
      name: storedMerchant.business_name || storedMerchant.name || storedMerchant.owner_name || 'Merchant',
      role: 'MERCHANT',
    };
  }

  const userRole = normalizeRole(effectiveUser);
  const rawRoleStr = String(effectiveUser?.role || '').toUpperCase();
  const portalStaffUser = Boolean(user) && !forceCustomerView && isPortalStaff(user);
  const isAdminUser = portalStaffUser;
  const isMerchantUser =
    !isAdminUser &&
    (userRole === ROLES.MERCHANT || (effectiveUser?.email || '').toLowerCase() === 'merchent@gmail.com');
  const isSellerUser =
    !isAdminUser &&
    (userRole === ROLES.SELLER || (effectiveUser?.email || '').toLowerCase() === 'user01@gmail.com');
  const isCustomerUser =
    !isAdminUser &&
    !isMerchantUser &&
    !isSellerUser &&
    (rawRoleStr === 'FIELD_STAFF' ||
      rawRoleStr === 'CUSTOMER' ||
      rawRoleStr === 'USER' ||
      userRole === ROLES.STAFF ||
      Boolean(storedCustomer));

  const roleTheme = isAdminUser && !isMainSuperAdmin(effectiveUser) ? getStaffTypeTheme(effectiveUser) : null;

  const currentTabParam = new URLSearchParams(location.search || '').get('tab') || '';
  const isMerchantProductTabActive =
    isMerchantUser &&
    ['seller-orders', 'dispatched', 'my-products', 'sell-ad'].includes(currentTabParam);
  const [merchProductsOpen, setMerchProductsOpen] = useState(isMerchantProductTabActive);
  const isCustomerProductTabActive =
    isCustomerUser &&
    ['seller-orders', 'dispatched', 'my-products', 'sell-ad'].includes(currentTabParam);
  const [custProductsOpen, setCustProductsOpen] = useState(isCustomerProductTabActive);

  useEffect(() => {
    if (isMerchantProductTabActive) {
      setMerchProductsOpen(true);
    }
  }, [isMerchantProductTabActive]);

  useEffect(() => {
    if (isCustomerProductTabActive) {
      setCustProductsOpen(true);
    }
  }, [isCustomerProductTabActive]);

  useEffect(() => {
    const handlePermChange = () => {
      setStaffPerms(getStaffPermissions());
    };
    const syncRegistrationBadge = async () => {
      try {
        const [regRes, promoRes, subRes] = await Promise.all([
          apiFetch('/api/v1/merchants/registration-requests?status=PENDING&limit=500').then((r) => r.json()).catch(() => null),
          apiFetch('/api/v1/merchants/promo-access-requests?status=PENDING').then((r) => r.json()).catch(() => null),
          apiFetch('/api/v1/subscriptions/admin/requests?status=PENDING').then((r) => r.json()).catch(() => null),
        ]);
        const r1 = filterCreatedByCurrentUser('merchants', Array.isArray(regRes?.data) ? regRes.data : [], effectiveUser);
        const r2 = filterCreatedByCurrentUser('promo_access', Array.isArray(promoRes?.data) ? promoRes.data : [], effectiveUser);
        const r3 = filterCreatedByCurrentUser('subscribers', Array.isArray(subRes?.data) ? subRes.data : [], effectiveUser);
        const total = r1.length + r2.length + r3.length;
        setRegBadgeCount(total);
        localStorage.setItem('registration_requests_count', String(total));
      } catch (e) {}
    };

    const syncComplaintsBadge = async () => {
      try {
        const res = await apiFetch('/api/v1/complaints/counts').then((r) => (r.ok ? r.json() : null)).catch(() => null);
        const counts = res?.data || res?.counts || res || {};
        const openCount = Number(counts?.open ?? 0);
        if (Number.isFinite(openCount)) {
          const clean = Math.max(0, openCount);
          setComplaintsBadgeCount(clean);
          localStorage.setItem('open_complaints_count', String(clean));
        }
      } catch (e) {}
    };

    const handleCountChange = () => {
      syncRegistrationBadge();
    };
    const handleComplaintsCountChange = (e) => {
      if (typeof e?.detail === 'number') {
        const clean = Math.max(0, e.detail);
        setComplaintsBadgeCount(clean);
        localStorage.setItem('open_complaints_count', String(clean));
      } else {
        syncComplaintsBadge();
      }
    };
    const handleWithdrawalsCountChange = (e) => {
      try {
        const count = e?.detail ?? parseInt(localStorage.getItem('pending_withdrawals_count') || '0', 10);
        setWithdrawalsBadgeCount(isNaN(count) ? 0 : Math.max(0, count));
      } catch (e) {}
    };

    let complaintsPoll = null;
    if (isAdminUser) {
      syncRegistrationBadge();
      syncComplaintsBadge();
      complaintsPoll = setInterval(syncComplaintsBadge, 20000);
      fetchAdminWithdrawals({ status: 'PENDING', page: 1, pageSize: 1 })
        .then((res) => {
          const total = res?.total ?? 0;
          setWithdrawalsBadgeCount(total);
          localStorage.setItem('pending_withdrawals_count', String(total));
        })
        .catch(() => {});
    }

    window.addEventListener('staff-permissions-updated', handlePermChange);
    window.addEventListener('registration-count-updated', handleCountChange);
    window.addEventListener('withdrawals-count-updated', handleWithdrawalsCountChange);
    window.addEventListener('complaints-count-updated', handleComplaintsCountChange);
    return () => {
      if (complaintsPoll) clearInterval(complaintsPoll);
      window.removeEventListener('staff-permissions-updated', handlePermChange);
      window.removeEventListener('registration-count-updated', handleCountChange);
      window.removeEventListener('withdrawals-count-updated', handleWithdrawalsCountChange);
      window.removeEventListener('complaints-count-updated', handleComplaintsCountChange);
    };
  }, [isAdminUser, effectiveUser?.id, effectiveUser?.email]);

  const handleLogout = async () => {
    if (onCloseMobile) onCloseMobile();
    const shouldGoHome = onMerchantRoute || !isAdminUser || isCustomerUser || isMerchantUser || isSellerUser;
    navigate(shouldGoHome ? '/' : '/login', { replace: true });
    await Promise.all([
      logoutCustomerSession().catch(() => {}),
      logoutMerchantSession().catch(() => {}),
    ]);
    logout();
  };

  // If Customer (FIELD_STAFF) user: Exact Mobile App Customer Account menu in Sidebar.
  // If Merchant user: ONLY Logo Merchant section is shown.
  // If Admin: Full admin modules.
  const custViewSuffix = forceCustomerView ? '&view=customer' : '';
  const navSections = isCustomerUser
    ? [
        {
          title: 'CUSTOMER ACCOUNT',
          items: [
            { key: 'cust_profile', path: `/dashboard?tab=profile${custViewSuffix}`, icon: HiOutlineUser, label: 'Customer Profile' },
            { key: 'cust_wallet', path: `/dashboard?tab=wallet${custViewSuffix}`, icon: HiOutlineCreditCard, label: 'Wallet & Cashback', pill: (effectiveUser?.can_sell_products || effectiveUser?.is_subscriber) ? 'UNLOCKED' : '₹500 PLAN' },
            { key: 'cust_my_sell', path: `/dashboard?tab=my-sell${custViewSuffix}`, icon: HiOutlineShoppingBag, label: 'My Sell', pill: 'E-COM' },
            {
              key: 'cust_products_group',
              isDropdown: true,
              icon: HiOutlineCube,
              label: 'My Products',
              isOpen: custProductsOpen,
              onToggle: () => {
                if (collapsed && !mobileOpen) {
                  navigate(`/dashboard?tab=my-products${custViewSuffix}`);
                  return;
                }
                setCustProductsOpen((prev) => !prev);
              },
              children: [
                { key: 'cust_orders', path: `/dashboard?tab=seller-orders${custViewSuffix}`, icon: HiOutlineShoppingBag, label: 'Customer Orders', pill: '₹500 PLAN' },
                { key: 'cust_dispatched', path: `/dashboard?tab=dispatched${custViewSuffix}`, icon: HiOutlineTruck, label: 'Dispatched & In Transit', pill: '₹500 PLAN' },
                { key: 'cust_products', path: `/dashboard?tab=my-products${custViewSuffix}`, icon: HiOutlineCube, label: 'My Products', pill: '₹500 PLAN' },
                { key: 'cust_sell', path: `/dashboard?tab=sell-ad${custViewSuffix}`, icon: HiOutlineTag, label: 'Sell / Post an Ad', pill: '₹500 PLAN' },
              ],
            },
            { key: 'cust_subs', path: `/dashboard?tab=subscriptions${custViewSuffix}`, icon: HiOutlineSparkles, label: 'Seller Plan & Subscriptions', pill: (effectiveUser?.can_sell_products || effectiveUser?.is_subscriber) ? 'ACTIVE' : 'UPGRADE' },
          ],
        },
        {
          title: 'SUPPORT & GRIEVANCE',
          items: [
            { key: 'cust_grievance', path: `/dashboard?tab=grievance${custViewSuffix}`, icon: HiOutlineExclamationCircle, label: 'Report an Issue / Grievance' },
            { key: 'cust_help', path: `/dashboard?tab=help${custViewSuffix}`, icon: HiOutlineQuestionMarkCircle, label: 'Help & Customer Support' },
          ],
        },
      ]
    : isSellerUser
    ? [
        {
          title: 'Products & Orders Platform',
          items: [
            { key: 'products', path: '/products', icon: HiOutlineShoppingBag, label: 'Products & Orders' },
      { key: 'ecommerce_orders', path: '/ecommerce-orders', icon: HiOutlineTruck, label: 'E-Commerce Orders', adminOnly: true },
          ],
        },
      ]
    : isMerchantUser
    ? [
        {
          title: 'MERCHANT & BUSINESS WORKSPACE',
          items: [
            { key: 'merch_edit', path: '/merchant?tab=edit', icon: HiOutlineOfficeBuilding, label: 'Manage & Edit Store', pill: 'STORE' },
            { key: 'merch_shop_sell', path: '/merchant?tab=shop-sell', icon: HiOutlineShoppingBag, label: 'Shop Sell', pill: 'E-COM' },
            {
              key: 'merch_products_group',
              isDropdown: true,
              icon: HiOutlineCube,
              label: 'My Products',
              isOpen: merchProductsOpen,
              onToggle: () => {
                if (collapsed && !mobileOpen) {
                  navigate('/merchant?tab=my-products');
                  return;
                }
                setMerchProductsOpen((prev) => !prev);
              },
              children: [
                { key: 'merch_cust_orders', path: '/merchant?tab=seller-orders', icon: HiOutlineShoppingBag, label: 'Customer Orders', pill: 'PLAN' },
                { key: 'merch_dispatched', path: '/merchant?tab=dispatched', icon: HiOutlineTruck, label: 'Dispatched & In Transit', pill: 'PLAN' },
                { key: 'merch_my_products', path: '/merchant?tab=my-products', icon: HiOutlineCube, label: 'My Products', pill: 'PLAN' },
                { key: 'merch_sell_ad', path: '/merchant?tab=sell-ad', icon: HiOutlineTag, label: 'Sell / Post an Ad', pill: 'PLAN' },
              ],
            },
            { key: 'merch_promo', path: '/merchant?tab=promotions', icon: HiOutlineSpeakerphone, label: 'Promotions & Ad Banners', pill: 'NEW PROMO' },
            { key: 'merch_subs', path: '/merchant?tab=subscriptions', icon: HiOutlineSparkles, label: 'Growth & Promo Subscriptions', pill: 'NEW' },
            { key: 'merch_complaints', path: '/merchant?tab=complaints', icon: HiOutlineChatAlt2, label: 'Store Complaints & Support' },
            { key: 'merch_helpline', path: '/merchant?tab=helpline', icon: HiOutlinePhone, label: 'Merchant Helpline: 93727 02692' },
          ],
        },
        {
          title: 'SUPPORT & GRIEVANCE',
          items: [
            { key: 'merch_grievance', path: '/merchant?tab=grievance', icon: HiOutlineExclamationCircle, label: 'Report an Issue / Grievance' },
            { key: 'merch_help', path: '/merchant?tab=help', icon: HiOutlineQuestionMarkCircle, label: 'Help & Customer Support' },
          ],
        },
      ]
    : ALL_NAV_ITEMS.map((section) => {
        const allowedItems = section.items
          .filter((item) => {
            if (isMainSuperAdmin(effectiveUser)) return true;
            const userMods = getUserModuleAccessList(effectiveUser);
            if (userMods !== null) {
              return (
                userMods.includes(item.key) ||
                (item.key === 'cash_in_hand' && userMods.includes('cash_transactions'))
              );
            }
            if (item.adminOnly) return false;
            return canAccessModule(effectiveUser, item.key);
          })
          .map((item) => {
            const baseItem = !isAdminUser && item.staffLabel ? { ...item, label: item.staffLabel } : item;
            if (baseItem.key === 'registrations') {
              return { ...baseItem, badge: regBadgeCount };
            }
            if (baseItem.key === 'withdrawals') {
              return { ...baseItem, badge: withdrawalsBadgeCount };
            }
            if (baseItem.key === 'complaints') {
              return { ...baseItem, badge: complaintsBadgeCount };
            }
            return baseItem;
          });

        return {
          title: section.title,
          items: allowedItems,
        };
      }).filter((section) => section.items.length > 0);

  return (
    <aside
      className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
      style={
        roleTheme
          ? {
              background: roleTheme.sidebarBg,
              '--primary': roleTheme.accent,
              '--primary-light': roleTheme.badgeText,
              '--sidebar-bg-active': roleTheme.activeBg,
            }
          : undefined
      }
    >
      {/* Brand */}
      <div className="sidebar-brand">
        <div
          className="sidebar-brand-icon"
          style={roleTheme ? { background: roleTheme.brandGradient } : undefined}
        >
          {isCustomerUser ? 'C' : isSellerUser ? 'S' : isMerchantUser ? 'M' : 'L'}
        </div>
        {(!collapsed || mobileOpen) && (
          <div className="sidebar-brand-text">
            <span className="sidebar-brand-name">
              {isCustomerUser
                ? 'Logo Kerala'
                : isSellerUser
                ? 'Seller Platform'
                : isMerchantUser
                ? 'Logo Merchant'
                : roleTheme
                ? `Logo ${roleTheme.label}`
                : 'Logo Admin'}
            </span>
            <span
              className="sidebar-brand-sub"
              style={roleTheme ? { color: roleTheme.badgeText } : undefined}
            >
              {isCustomerUser
                ? 'Customer Account'
                : isSellerUser
                ? 'Products & Orders'
                : isMerchantUser
                ? 'Merchant Workspace'
                : roleTheme
                ? `${roleTheme.label} Portal`
                : 'AurumFX Pvt Ltd'}
            </span>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="sidebar-nav">
        {navSections.map((section) => (
          <div key={section.title}>
            {(!collapsed || mobileOpen) && (
              <div className="sidebar-section-title">{section.title}</div>
            )}
            {section.items.map((item) => {
              if (item.isDropdown) {
                const anyChildActive = (item.children || []).some(
                  (c) => `${location.pathname}${location.search || ''}` === c.path
                );
                return (
                  <div key={item.key}>
                    <button
                      type="button"
                      onClick={item.onToggle}
                      className={`sidebar-link ${anyChildActive ? 'active' : ''}`}
                      title={collapsed && !mobileOpen ? item.label : undefined}
                      style={{ width: '100%' }}
                    >
                      <span className="sidebar-link-icon">
                        <item.icon />
                      </span>
                      {(!collapsed || mobileOpen) && (
                        <>
                          <span style={{ flex: 1, minWidth: 0, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.label}
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', opacity: 0.78, flexShrink: 0 }}>
                            {item.isOpen ? <HiOutlineChevronDown size={15} /> : <HiOutlineChevronRight size={15} />}
                          </span>
                        </>
                      )}
                    </button>
                    {item.isOpen && (!collapsed || mobileOpen) && (
                      <div
                        style={{
                          margin: '2px 0 6px 12px',
                          paddingLeft: 8,
                          borderLeft: '1px solid rgba(148, 163, 184, 0.22)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 2,
                        }}
                      >
                        {(item.children || []).map((child) => (
                          <NavLink
                            key={child.path}
                            to={child.path}
                            onClick={() => {
                              if (onCloseMobile) onCloseMobile();
                            }}
                            className={() => {
                              const fullCur = `${location.pathname}${location.search || ''}`;
                              return `sidebar-link ${fullCur === child.path ? 'active' : ''}`;
                            }}
                            style={{ padding: '7px 10px', fontSize: 12.5 }}
                          >
                            <span className="sidebar-link-icon">
                              <child.icon />
                            </span>
                            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {child.label}
                            </span>
                            {child.pill && (
                              <span
                                style={{
                                  fontSize: '9px',
                                  fontWeight: 800,
                                  padding: '2px 5px',
                                  borderRadius: '4px',
                                  background: 'rgba(56,189,248,0.18)',
                                  color: '#7dd3fc',
                                  flexShrink: 0,
                                }}
                              >
                                {child.pill}
                              </span>
                            )}
                          </NavLink>
                        ))}
                      </div>
                    )}
                  </div>
                );
              }
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => {
                    if (onCloseMobile) onCloseMobile();
                  }}
                  className={({ isActive }) => {
                    const fullCur = `${location.pathname}${location.search || ''}`;
                    const isMatch = item.path.includes('?tab=')
                      ? fullCur === item.path ||
                        (item.path === '/dashboard?tab=profile' && location.pathname === '/dashboard' && !location.search) ||
                        (item.path === '/merchant?tab=edit' && (location.pathname === '/merchant' || location.pathname === '/merchant/dashboard' || location.pathname === '/merchant-portal') && !location.search)
                      : isActive && location.pathname === item.path;
                    return `sidebar-link ${isMatch ? 'active' : ''}`;
                  }}
                  end={item.path === '/'}
                  title={collapsed && !mobileOpen ? item.label : undefined}
                >
                  <span className="sidebar-link-icon">
                    <item.icon />
                  </span>
                  {(!collapsed || mobileOpen) && (
                    <>
                      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
                      {item.pill && (
                        <span
                          style={{
                            fontSize: '9px',
                            fontWeight: 800,
                            padding: '2px 5px',
                            borderRadius: '4px',
                            background: item.pill === 'UPGRADE' ? 'rgba(168,85,247,0.22)' : 'rgba(56,189,248,0.18)',
                            color: item.pill === 'UPGRADE' ? '#d8b4fe' : '#7dd3fc',
                            flexShrink: 0,
                          }}
                        >
                          {item.pill}
                        </span>
                      )}
                      {Number(item.badge) > 0 && (
                        <span className="sidebar-link-badge">{item.badge}</span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Footer with user info + logout */}
      <div className="sidebar-footer">
        {!collapsed && (
          <div className="sidebar-footer-user" style={{ marginBottom: 8 }}>
            <div
              className="sidebar-footer-avatar"
              style={roleTheme ? { background: roleTheme.brandGradient } : undefined}
            >
              {effectiveUser?.initials ||
                (isCustomerUser
                  ? (effectiveUser?.name || 'C').charAt(0).toUpperCase()
                  : isMerchantUser
                  ? (effectiveUser?.name || 'M').charAt(0).toUpperCase()
                  : isAdminUser
                  ? (effectiveUser?.name || 'A').charAt(0).toUpperCase()
                  : 'S')}
            </div>
            <div className="sidebar-footer-info">
              <div className="sidebar-footer-name">
                {effectiveUser?.name ||
                  (isCustomerUser
                    ? 'Customer'
                    : isMerchantUser
                    ? 'Logo Merchant'
                    : isAdminUser
                    ? 'Admin User'
                    : 'Staff User')}
              </div>
              <div
                className="sidebar-footer-role"
                style={
                  roleTheme
                    ? {
                        color: roleTheme.badgeText,
                        fontWeight: 700,
                      }
                    : undefined
                }
              >
                {isCustomerUser ? 'Customer Account' : getRoleDisplayTitle(effectiveUser)}
              </div>
            </div>
          </div>
        )}
        <NavLink
          to="/"
          onClick={() => {
            if (onCloseMobile) onCloseMobile();
          }}
          className="sidebar-link"
          title={collapsed ? 'Home' : undefined}
          style={{
            width: '100%',
            marginBottom: 4,
            color: '#e2e8f0',
          }}
        >
          <span className="sidebar-link-icon">
            <HiOutlineHome />
          </span>
          {!collapsed && <span>Home</span>}
        </NavLink>
        <button
          onClick={handleLogout}
          className="sidebar-link"
          title={collapsed ? 'Logout' : undefined}
          style={{
            width: '100%',
            color: '#EF4444',
            transition: 'all 0.15s ease',
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.background = 'rgba(239, 68, 68, 0.12)';
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.background = 'transparent';
          }}
        >
          <span className="sidebar-link-icon">
            <HiOutlineLogout />
          </span>
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </aside>
  );
}
