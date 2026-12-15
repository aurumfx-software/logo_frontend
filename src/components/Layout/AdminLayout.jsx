import React, { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import ErrorBoundary from '../UI/ErrorBoundary';
import { useAuth } from '../../context/AuthContext';
import { isPortalStaff, isMainSuperAdmin } from '../../utils/rbac';
import { getStaffTypeTheme } from '../../api/userApi';

const pageTitles = {
  '/': 'Dashboard',
  '/registration-requests': 'Registration Requests',
  '/categories': 'Categories',
  '/merchants': 'Merchants',
  '/merchant': 'Logo Merchant Portal',
  '/merchant-portal': 'Logo Merchant Portal',
  '/users': 'Users',
  '/promotions': 'Promotions',
  '/complaints': 'Complaints',
  '/content': 'Content Management',
  '/geography': 'Geography',
  '/reports': 'Reports',
  '/products': 'Products & Marketplace',
  '/ecommerce-orders': 'E-Commerce Order Inspector',
  '/seller': 'Products & Orders (Seller Hub)',
  '/seller-hub': 'Products & Orders (Seller Hub)',
  '/wallet': 'Platform Company Wallet',
  '/subscriptions': 'Subscription Packages & Plans',
};

export default function AdminLayout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const location = useLocation();
  const { user } = useAuth();
  const title = pageTitles[location.pathname] || 'Dashboard';
  const roleTheme = isPortalStaff(user) && !isMainSuperAdmin(user) ? getStaffTypeTheme(user) : null;

  const toggleSidebar = () => {
    setMobileSidebarOpen((prev) => !prev);
    setSidebarCollapsed((prev) => !prev);
  };

  return (
    <div
      className="admin-layout"
      style={
        roleTheme
          ? {
              '--primary': roleTheme.accent,
              '--primary-light': roleTheme.accent,
            }
          : undefined
      }
    >
      {/* Mobile backdrop overlay */}
      {mobileSidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      <Sidebar
        collapsed={sidebarCollapsed}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <main className={`admin-content ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
        <div className="page-content">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}
