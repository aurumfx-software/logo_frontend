import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HiOutlineUser, HiOutlineLockClosed } from 'react-icons/hi';
import { useAuth } from '../context/AuthContext';
import authService from '../services/authService';
import { clearTokens } from '../api/apiClient';
import { getDefaultPortalRoute } from '../utils/rbac';

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleEmailChange = (e) => {
    setEmail(e.target.value);
    if (error) setError('');
  };

  const handlePasswordChange = (e) => {
    setPassword(e.target.value);
    if (error) setError('');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim();
    const cleanPassword = password.trim();

    if (!cleanEmail) {
      setError('Please enter your Admin Email or Login ID');
      return;
    }

    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
    const isLoginId = /^[a-zA-Z0-9_\s-]{3,30}$/.test(cleanEmail);
    if (!isEmail && !isLoginId) {
      setError('Please enter a valid Admin Email or Login ID');
      return;
    }

    if (!cleanPassword) {
      setError('Please enter your password');
      return;
    }

    setLoading(true);

    try {
      const loginRes = await authService.login({
        email: cleanEmail,
        password: cleanPassword,
      });

      const apiUser = loginRes.user || {};
      const accessToken = loginRes.accessToken || loginRes.token;
      const refreshToken = loginRes.refreshToken || '';

      const rawRole = (apiUser.role || '').toUpperCase().trim();
      const hasStaffType = Boolean(apiUser.staff_type || apiUser.staffType);
      const hasPortalModules = Array.isArray(apiUser.module_access) && apiUser.module_access.length > 0;
      const allowedAdminRoles = ['ADMIN', 'SUPER_ADMIN', 'SUPER ADMIN', 'SUPERADMIN', 'STAFF'];
      const isAllowedPortalUser =
        allowedAdminRoles.includes(rawRole) ||
        (rawRole === 'FIELD_STAFF' && (hasStaffType || hasPortalModules));

      if (!isAllowedPortalUser) {
        clearTokens();
        setError('Access denied. Only Administrators and Staff roles can sign in through this portal.');
        return;
      }

      const userData = {
        id: apiUser.id || 1,
        user_id: apiUser.id || 1,
        email: apiUser.email || cleanEmail,
        name: apiUser.name || 'Administrator',
        role: rawRole,
        staff_type: apiUser.staff_type || apiUser.staffType || null,
        module_access: apiUser.module_access || [],
        is_portal_staff: true,
        user_code: apiUser.user_code || apiUser.userCode || 'ADM_1',
        login_id: loginRes.login_id || apiUser.login_id || null,
        loginTime: new Date().toISOString(),
        ...apiUser,
      };

      login(userData, { accessToken, refreshToken });
      navigate(getDefaultPortalRoute(userData), { replace: true });
    } catch (err) {
      console.error('Login failed:', err);
      setError(err.message || 'Invalid credentials or network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        margin: 0,
        padding: 20,
        boxSizing: 'border-box',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #1d63b8 0%, #0f4c9c 55%, #0b3c7d 100%)',
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        style={{
          width: '100%',
          maxWidth: 900,
          minHeight: 520,
          background: '#ffffff',
          borderRadius: 22,
          overflow: 'hidden',
          boxShadow: '0 30px 70px rgba(4, 24, 58, 0.45)',
          display: 'flex',
          position: 'relative',
        }}
      >
        {/* Left Side: Blue Curved CSS Art + Welcome */}
        <div
          className="login-art-pane"
          style={{
            flex: '1 1 48%',
            position: 'relative',
            background: '#ffffff',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            padding: '48px 42px',
            color: '#ffffff',
          }}
        >
          {/* Large Curved Blue Circle Backdrop */}
          <div
            style={{
              position: 'absolute',
              top: '-110px',
              left: '-110px',
              width: 540,
              height: 540,
              borderRadius: '50%',
              background: 'linear-gradient(145deg, #2575d6 0%, #0f4ea3 75%, #0a3c82 100%)',
              boxShadow: '12px 18px 40px rgba(15, 78, 163, 0.28)',
              pointerEvents: 'none',
            }}
          />

          {/* Bottom-Left Floating 3D Sphere */}
          <div
            style={{
              position: 'absolute',
              bottom: '-55px',
              left: '-45px',
              width: 195,
              height: 195,
              borderRadius: '50%',
              background: 'radial-gradient(circle at 35% 30%, #4b95eb 0%, #155bb5 58%, #0a3875 100%)',
              boxShadow: '10px -6px 26px rgba(10, 56, 117, 0.35)',
              pointerEvents: 'none',
            }}
          />

          {/* Center-Bottom Floating 3D Sphere */}
          <div
            style={{
              position: 'absolute',
              bottom: '28px',
              right: '24px',
              width: 148,
              height: 148,
              borderRadius: '50%',
              background: 'radial-gradient(circle at 32% 28%, #529cf0 0%, #1760bd 56%, #0b3c7d 100%)',
              boxShadow: '0 16px 34px rgba(11, 60, 125, 0.38)',
              pointerEvents: 'none',
            }}
          />

          {/* Welcome Text Content */}
          <div style={{ position: 'relative', zIndex: 2, maxWidth: 290, marginTop: -40 }}>
            <h2
              style={{
                margin: 0,
                fontSize: 32,
                fontWeight: 900,
                letterSpacing: '0.03em',
                color: '#ffffff',
              }}
            >
              WELCOME
            </h2>
            <div
              style={{
                marginTop: 6,
                fontSize: 13.5,
                fontWeight: 700,
                letterSpacing: '0.04em',
                color: '#dbeafe',
                textTransform: 'uppercase',
              }}
            >
              LOGO ADMIN PORTAL
            </div>
            <p
              style={{
                margin: '14px 0 0',
                fontSize: 12.5,
                lineHeight: 1.6,
                color: 'rgba(239, 246, 255, 0.88)',
              }}
            >
              Authorized administrator access only. Manage merchants, approvals, sub-admin permissions, subscriptions, and live platform activity.
            </p>
          </div>
        </div>

        {/* Right Side: Clean White Sign In Form */}
        <div
          style={{
            flex: '1 1 52%',
            position: 'relative',
            background: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '44px 48px',
          }}
        >
          {/* Small Bottom-Right Corner Sphere */}
          <div
            style={{
              position: 'absolute',
              bottom: '-46px',
              right: '-42px',
              width: 118,
              height: 118,
              borderRadius: '50%',
              background: 'radial-gradient(circle at 35% 35%, #4b95eb 0%, #155bb5 65%, #0a3875 100%)',
              pointerEvents: 'none',
            }}
          />

          <div style={{ width: '100%', maxWidth: 330, position: 'relative', zIndex: 2 }}>
            <h1 style={{ margin: 0, fontSize: 30, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
              Sign in
            </h1>
            <p style={{ margin: '6px 0 24px', fontSize: 12.5, color: '#64748b' }}>
              Enter your administrator credentials to access the dashboard
            </p>

            {error && (
              <div
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  padding: '10px 12px',
                  borderRadius: 8,
                  fontSize: 12.5,
                  fontWeight: 600,
                  marginBottom: 16,
                }}
              >
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ position: 'relative' }}>
                <HiOutlineUser
                  size={17}
                  style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#475569' }}
                />
                <input
                  type="text"
                  placeholder="Admin Email or Login ID"
                  value={email}
                  onChange={handleEmailChange}
                  required
                  style={{
                    width: '100%',
                    padding: '12px 14px 12px 42px',
                    borderRadius: 8,
                    border: '1px solid #e2e8f0',
                    background: '#f1f5f9',
                    fontSize: 13.5,
                    color: '#0f172a',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ position: 'relative' }}>
                <HiOutlineLockClosed
                  size={17}
                  style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#475569' }}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  value={password}
                  onChange={handlePasswordChange}
                  required
                  style={{
                    width: '100%',
                    padding: '12px 58px 12px 42px',
                    borderRadius: 8,
                    border: '1px solid #e2e8f0',
                    background: '#f1f5f9',
                    fontSize: 13.5,
                    color: '#0f172a',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    position: 'absolute',
                    right: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#0f4c9c',
                    fontSize: 11,
                    fontWeight: 800,
                    letterSpacing: '0.04em',
                    cursor: 'pointer',
                  }}
                >
                  {showPassword ? 'HIDE' : 'SHOW'}
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: '#475569', cursor: 'pointer' }}>
                  <input type="checkbox" defaultChecked style={{ accentColor: '#0f4c9c', width: 14, height: 14 }} />
                  <span>Remember me</span>
                </label>
                <a
                  href="#forgot"
                  onClick={(e) => {
                    e.preventDefault();
                    alert('Please contact the Super Admin (admin@aurumfx.com) to reset your password.');
                  }}
                  style={{ fontSize: 12, fontWeight: 600, color: '#1d63b8', textDecoration: 'none' }}
                >
                  Forgot Password?
                </a>
              </div>

              <button
                type="submit"
                disabled={loading}
                style={{
                  width: '100%',
                  padding: '12px 16px',
                  borderRadius: 8,
                  border: 'none',
                  background: '#0a4a94',
                  color: '#ffffff',
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: loading ? 'not-allowed' : 'pointer',
                  boxShadow: '0 8px 18px rgba(10, 74, 148, 0.3)',
                  opacity: loading ? 0.75 : 1,
                  marginTop: 6,
                }}
              >
                {loading ? 'Signing in...' : 'Sign in'}
              </button>
            </form>
          </div>
        </div>
      </motion.div>

      <style>{`
        @media (max-width: 780px) {
          .login-art-pane {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}
