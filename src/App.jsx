import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ROLES, canAccessModule, hasAccess, normalizeRole, isPortalStaff, getDefaultPortalRoute } from './utils/rbac';
import { isCustomerAuthenticated } from './api/customerApi';
import { getMerchantToken, getStoredMerchantUser } from './api/merchantApi';
import AdminLayout from './components/Layout/AdminLayout';
import LandingPage from './pages/LandingPage';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import RegistrationRequests from './pages/RegistrationRequests';
import Categories from './pages/Categories';
import Merchants from './pages/Merchants';
import MerchantDetail from './pages/MerchantDetail';
import AdDetail from './pages/AdDetail';
import MarketplacePage from './pages/MarketplacePage';
import ProductDetailPage from './pages/ProductDetailPage';
import SellerStorefrontPage from './pages/SellerStorefrontPage';
import CheckoutPage from './pages/CheckoutPage';
import OrderConfirmedPage from './pages/OrderConfirmedPage';
import OrderTrackingPage from './pages/OrderTrackingPage';
import AdsPage from './pages/AdsPage';
import Users from './pages/Users';
import Promotions from './pages/Promotions';
import Complaints from './pages/Complaints';
import Content from './pages/Content';
import Geography from './pages/Geography';
import Reports from './pages/Reports';
import MerchantPortal from './pages/MerchantPortal';
import Products from './pages/Products';
import EcommerceOrdersAdmin from './pages/EcommerceOrdersAdmin';
import SellerPortal from './pages/SellerPortal';
import CompanyWallet from './pages/CompanyWallet';
import Withdrawals from './pages/Withdrawals';
import CashTransactions from './pages/CashTransactions';
import Subscriptions from './pages/Subscriptions';
import Subscribers from './pages/Subscribers';
import Customers from './pages/Customers';
import ActivityLogs from './pages/ActivityLogs';
import ImpersonationBanner from './components/common/ImpersonationBanner';


const hasMerchantSession = () => Boolean(getMerchantToken() && getStoredMerchantUser());

// Protected route wrapper — allows Admin/Staff AuthContext, Customer session, or Merchant session
function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated && !isCustomerAuthenticated() && !hasMerchantSession()) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

// Dashboard route — supports Admin/Staff, impersonation, and direct Customer landing-page sessions
function DashboardRoute({ children }) {
  const { user, isAuthenticated } = useAuth();
  if (isAuthenticated) {
    const role = normalizeRole(user);
    if (role === ROLES.SELLER) {
      return <Navigate to="/products" replace />;
    }
    if (role === ROLES.MERCHANT && !isCustomerAuthenticated()) {
      return <Navigate to="/merchant" replace />;
    }
    if (isPortalStaff(user)) {
      if (!canAccessModule(user, 'dashboard')) {
        return <Navigate to={getDefaultPortalRoute(user)} replace />;
      }
      return children;
    }
    if (role === ROLES.STAFF && !isCustomerAuthenticated() && !canAccessModule(user, 'dashboard')) {
      return <Navigate to="/" replace />;
    }
    return children;
  }
  if (isCustomerAuthenticated()) {
    return children;
  }
  if (hasMerchantSession()) {
    return <Navigate to="/merchant" replace />;
  }
  return <Navigate to="/login" replace />;
}

// Merchant workspace route — supports Admin, Merchant AuthContext, or direct Merchant landing-page sessions
function MerchantWorkspaceRoute({ children }) {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated || hasMerchantSession()) {
    return children;
  }
  if (isCustomerAuthenticated()) {
    return <Navigate to="/dashboard" replace />;
  }
  return <Navigate to="/login" replace />;
}

// Admin & Staff only route wrapper — merchants & sellers are redirected to their respective platforms
function AdminOnlyRoute({ children, moduleKey = null }) {
  const { user, isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    if (hasMerchantSession()) return <Navigate to="/merchant" replace />;
    if (isCustomerAuthenticated()) return <Navigate to="/dashboard" replace />;
    return <Navigate to="/login" replace />;
  }
  const role = normalizeRole(user);
  if (role === ROLES.SELLER) {
    return <Navigate to="/products" replace />;
  }
  if (role === ROLES.MERCHANT) {
    return <Navigate to="/merchant" replace />;
  }
  if (moduleKey && !canAccessModule(user, moduleKey)) {
    return <Navigate to={getDefaultPortalRoute(user)} replace />;
  }
  return children;
}

// Role-based route wrapper — checks if logged in user has allowed role access
function RoleProtectedRoute({ allowedRoles, moduleKey = null, children }) {
  const { user, isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    if (hasMerchantSession()) return <Navigate to="/merchant" replace />;
    if (isCustomerAuthenticated()) return <Navigate to="/dashboard" replace />;
    return <Navigate to="/login" replace />;
  }
  const role = normalizeRole(user);
  if (role === ROLES.SELLER) {
    return <Navigate to="/products" replace />;
  }
  if (role === ROLES.MERCHANT) {
    return <Navigate to="/merchant" replace />;
  }
  if (!hasAccess(user, allowedRoles, moduleKey)) {
    return <Navigate to={getDefaultPortalRoute(user)} replace />;
  }
  return children;
}

// Admin, Merchant, and legacy standalone Seller only — Staff allowed only when 'products' permission is enabled
function ProductsPlatformRoute({ children }) {
  const { user, isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  const role = normalizeRole(user);
  if (role === ROLES.STAFF && !canAccessModule(user, 'products')) {
    return <Navigate to={getDefaultPortalRoute(user)} replace />;
  }
  return children;
}

// Public login wrapper — redirects based on role if already authenticated
function LoginPublicRoute({ children }) {
  const { user, isAuthenticated } = useAuth();
  if (isAuthenticated) {
    const role = normalizeRole(user);
    if (role === ROLES.SELLER) {
      return <Navigate to="/products" replace />;
    }
    if (role === ROLES.MERCHANT) {
      return <Navigate to="/merchant" replace />;
    }
    return <Navigate to={getDefaultPortalRoute(user)} replace />;
  }
  return children;
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public Landing Page & Views */}
      <Route path="/" element={<LandingPage defaultTab="home" />} />
      <Route path="/landing" element={<LandingPage defaultTab="home" />} />
      <Route path="/category.php" element={<LandingPage defaultTab="categories" />} />
      <Route path="/places" element={<LandingPage defaultTab="places" />} />
      <Route path="/place/:id" element={<MerchantDetail isPublic={true} />} />
      <Route path="/merchant/:id" element={<MerchantDetail isPublic={true} />} />
      <Route path="/merchant/:merchantId/products" element={<SellerStorefrontPage />} />
      <Route path="/merchant-detail/:id" element={<MerchantDetail isPublic={true} />} />
      <Route path="/ad/:id" element={<AdDetail isPublic={true} />} />
      <Route path="/ad-detail/:id" element={<AdDetail isPublic={true} />} />
      <Route path="/marketplace" element={<MarketplacePage />} />
      <Route path="/shopping" element={<MarketplacePage listingChannel="SHOP_SELL" />} />
      <Route path="/market" element={<MarketplacePage />} />
      <Route path="/store" element={<MarketplacePage />} />
      <Route path="/products-catalog" element={<MarketplacePage />} />
      <Route path="/product/:id" element={<ProductDetailPage />} />
      <Route path="/market/product/:id" element={<ProductDetailPage />} />
      <Route path="/seller/:sellerId" element={<SellerStorefrontPage />} />
      <Route path="/sellers/:sellerId" element={<SellerStorefrontPage />} />
      <Route path="/checkout" element={<CheckoutPage />} />
      <Route path="/order/checkout" element={<CheckoutPage />} />
      <Route path="/order/confirmed" element={<OrderConfirmedPage />} />
      <Route path="/order/:id" element={<OrderTrackingPage />} />
      <Route path="/track/:id" element={<OrderTrackingPage />} />
      <Route path="/my-orders" element={<OrderTrackingPage />} />
      <Route path="/orders" element={<OrderTrackingPage />} />
      <Route path="/ads" element={<AdsPage />} />
      <Route path="/featured-ads" element={<AdsPage />} />
      <Route path="/network" element={<AdsPage />} />
      <Route path="/contact" element={<LandingPage defaultTab="contact" />} />

      {/* Login — public only */}
      <Route
        path="/login"
        element={
          <LoginPublicRoute>
            <Login />
          </LoginPublicRoute>
        }
      />

      {/* Admin routes — protected */}
      <Route
        element={
          <ProtectedRoute>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardRoute><Dashboard /></DashboardRoute>} />
        <Route path="/admin" element={<AdminOnlyRoute moduleKey="dashboard"><Dashboard /></AdminOnlyRoute>} />
        <Route path="/categories" element={<AdminOnlyRoute moduleKey="categories"><Categories /></AdminOnlyRoute>} />
        <Route path="/merchants" element={<AdminOnlyRoute moduleKey="merchants"><Merchants /></AdminOnlyRoute>} />
        <Route path="/merchants/:id" element={<AdminOnlyRoute moduleKey="merchants"><MerchantDetail /></AdminOnlyRoute>} />
        <Route path="/customers" element={<AdminOnlyRoute moduleKey="customers"><Customers /></AdminOnlyRoute>} />
        <Route path="/merchant" element={<MerchantWorkspaceRoute><MerchantPortal /></MerchantWorkspaceRoute>} />
        <Route path="/merchant/dashboard" element={<MerchantWorkspaceRoute><MerchantPortal /></MerchantWorkspaceRoute>} />
        <Route path="/merchant-portal" element={<MerchantWorkspaceRoute><MerchantPortal /></MerchantWorkspaceRoute>} />
        <Route path="/geography" element={<AdminOnlyRoute moduleKey="geography"><Geography /></AdminOnlyRoute>} />
        <Route path="/reports" element={<AdminOnlyRoute moduleKey="reports"><Reports /></AdminOnlyRoute>} />
        <Route path="/products" element={<ProductsPlatformRoute><Products /></ProductsPlatformRoute>} />
        <Route path="/ecommerce-orders" element={<ProductsPlatformRoute><EcommerceOrdersAdmin /></ProductsPlatformRoute>} />
        <Route path="/seller" element={<ProductsPlatformRoute><Products /></ProductsPlatformRoute>} />
        <Route path="/seller-hub" element={<ProductsPlatformRoute><Products /></ProductsPlatformRoute>} />


        {/* Restricted Admin / Module-Protected routes */}
        <Route
          path="/registration-requests"
          element={
            <RoleProtectedRoute allowedRoles={[ROLES.ADMIN]} moduleKey="registrations">
              <RegistrationRequests />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/users"
          element={
            <RoleProtectedRoute allowedRoles={[ROLES.ADMIN]} moduleKey="users">
              <Users />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/promotions"
          element={
            <RoleProtectedRoute allowedRoles={[ROLES.ADMIN]} moduleKey="promotions">
              <Promotions />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/complaints"
          element={
            <RoleProtectedRoute allowedRoles={[ROLES.ADMIN]} moduleKey="complaints">
              <Complaints />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/content"
          element={
            <RoleProtectedRoute allowedRoles={[ROLES.ADMIN]} moduleKey="content">
              <Content />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/wallet"
          element={
            <RoleProtectedRoute allowedRoles={[ROLES.ADMIN]} moduleKey="wallet">
              <CompanyWallet />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/withdrawals"
          element={
            <RoleProtectedRoute allowedRoles={[ROLES.ADMIN]}>
              <Withdrawals />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/cash-transactions"
          element={
            <RoleProtectedRoute allowedRoles={[ROLES.ADMIN]} moduleKey="cash_in_hand">
              <CashTransactions />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/subscriptions"
          element={
            <RoleProtectedRoute allowedRoles={[ROLES.ADMIN]} moduleKey="subscriptions">
              <Subscriptions />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/subscribers"
          element={
            <RoleProtectedRoute allowedRoles={[ROLES.ADMIN]} moduleKey="subscribers">
              <Subscribers />
            </RoleProtectedRoute>
          }
        />
        <Route
          path="/activity-logs"
          element={
            <RoleProtectedRoute allowedRoles={[ROLES.ADMIN]} moduleKey="activity_logs">
              <ActivityLogs />
            </RoleProtectedRoute>
          }
        />
      </Route>

      {/* Catch-all — redirect to home landing page */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ImpersonationBanner />
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
