import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  HiOutlineMail,
  HiOutlineLockClosed,
  HiOutlineEye,
  HiOutlineEyeOff,
  HiOutlineShieldCheck,
} from 'react-icons/hi';
import { useAuth } from '../context/AuthContext';
import authService from '../services/authService';
import { clearTokens } from '../api/apiClient';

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
      const allowedAdminRoles = ['ADMIN', 'SUPER_ADMIN', 'SUPER ADMIN', 'SUPERADMIN', 'STAFF'];

      if (!allowedAdminRoles.includes(rawRole)) {
        clearTokens();
        setError('Access denied. Only Administrators can sign in through this portal.');
        return;
      }

      const userData = {
        id: apiUser.id || 1,
        user_id: apiUser.id || 1,
        email: apiUser.email || cleanEmail,
        name: apiUser.name || 'Administrator',
        role: rawRole,
        user_code: apiUser.user_code || apiUser.userCode || 'ADM_1',
        login_id: loginRes.login_id || apiUser.login_id || null,
        loginTime: new Date().toISOString(),
        ...apiUser,
      };

      login(userData, { accessToken, refreshToken });
      navigate('/dashboard', { replace: true });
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
        padding: 0,
        overflow: 'hidden',
        display: 'flex',
        background: '#0f172a',
      }}
    >
      {/* Left Side: Pure CSS Art & Brand Showcase */}
      <div
        className="login-art-pane"
        style={{
          flex: '1 1 52%',
          position: 'relative',
          overflow: 'hidden',
          background: 'linear-gradient(145deg, #090d1f 0%, #1e1b4b 48%, #312e81 100%)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '44px 48px',
          color: '#ffffff',
        }}
      >
        {/* CSS Art Background Grid & Glowing Orbs */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage:
              'radial-gradient(rgba(165, 180, 252, 0.14) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
            pointerEvents: 'none',
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: '-120px',
            right: '-100px',
            width: 380,
            height: 380,
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(99, 102, 241, 0.45) 0%, rgba(99, 102, 241, 0) 70%)',
            filter: 'blur(10px)',
            pointerEvents: 'none',
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: '-140px',
            left: '-80px',
            width: 420,
            height: 420,
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(16, 185, 129, 0.28) 0%, rgba(16, 185, 129, 0) 70%)',
            filter: 'blur(12px)',
            pointerEvents: 'none',
          }}
        />

        {/* Top Brand Pill */}
        <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 46,
              height: 46,
              borderRadius: 14,
              background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 22,
              fontWeight: 900,
              boxShadow: '0 10px 25px rgba(99, 102, 241, 0.45)',
            }}
          >
            L
          </div>
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em' }}>LOGO KERALA</div>
            <div style={{ fontSize: 12, color: '#a5b4fc', fontWeight: 600 }}>AurumFX Admin Control Center</div>
          </div>
        </div>

        {/* Center CSS Art Illustration: Layered Glassmorphic Command Cards */}
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '20px 0',
          }}
        >
          <div style={{ position: 'relative', width: '100%', maxWidth: 420, height: 290 }}>
            {/* Back Tilted Card */}
            <div
              style={{
                position: 'absolute',
                top: 14,
                left: 24,
                right: 0,
                height: 230,
                borderRadius: 22,
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                transform: 'rotate(3deg)',
              }}
            />
            {/* Main Glass Card */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              style={{
                position: 'relative',
                borderRadius: 22,
                padding: 24,
                background: 'linear-gradient(155deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.04) 100%)',
                backdropFilter: 'blur(18px)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                boxShadow: '0 24px 50px rgba(0, 0, 0, 0.35)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
                <div style={{ display: 'flex', gap: 7 }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#f87171' }} />
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#fbbf24' }} />
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#34d399' }} />
                </div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '4px 10px',
                    borderRadius: 999,
                    background: 'rgba(52, 211, 153, 0.18)',
                    color: '#6ee7b7',
                    border: '1px solid rgba(52, 211, 153, 0.35)',
                  }}
                >
                  LIVE SYSTEM
                </span>
              </div>

              {/* CSS Bar Chart Art */}
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 92, marginBottom: 18 }}>
                {[42, 68, 54, 88, 64, 96, 78, 92].map((h, i) => (
                  <div
                    key={i}
                    style={{
                      flex: 1,
                      height: `${h}%`,
                      borderRadius: 8,
                      background:
                        i === 5
                          ? 'linear-gradient(180deg, #34d399 0%, #059669 100%)'
                          : 'linear-gradient(180deg, rgba(165, 180, 252, 0.85) 0%, rgba(99, 102, 241, 0.35) 100%)',
                    }}
                  />
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div style={{ background: 'rgba(15, 23, 42, 0.45)', borderRadius: 12, padding: '10px 12px', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div style={{ fontSize: 10.5, color: '#a5b4fc', fontWeight: 600 }}>ROLE ACCESS</div>
                  <div style={{ fontSize: 14, fontWeight: 800, marginTop: 2 }}>Admin &amp; Sub-Admins</div>
                </div>
                <div style={{ background: 'rgba(15, 23, 42, 0.45)', borderRadius: 12, padding: '10px 12px', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div style={{ fontSize: 10.5, color: '#6ee7b7', fontWeight: 600 }}>AUDIT &amp; SECURITY</div>
                  <div style={{ fontSize: 14, fontWeight: 800, marginTop: 2 }}>Real-Time Control</div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>

        {/* Bottom Caption */}
        <div style={{ position: 'relative', zIndex: 2 }}>
          <h2 style={{ margin: 0, fontSize: 26, fontWeight: 800, lineHeight: 1.25 }}>
            Unified Operations, Wallet &amp; Merchant Governance
          </h2>
          <p style={{ margin: '10px 0 0', fontSize: 13.5, color: '#cbd5e1', maxWidth: 440, lineHeight: 1.55 }}>
            Authorized administrator access only. Manage approvals, sub-admin permissions, subscriptions, and live platform activity.
          </p>
        </div>
      </div>

      {/* Right Side: Clean Full-Height Admin Login Section */}
      <div
        style={{
          flex: '1 1 48%',
          background: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '32px 28px',
          overflowY: 'auto',
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          style={{ width: '100%', maxWidth: 400 }}
        >
          <div style={{ marginBottom: 28 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '6px 12px',
                borderRadius: 999,
                background: '#eef2ff',
                color: '#4338ca',
                fontSize: 12,
                fontWeight: 700,
                marginBottom: 14,
              }}
            >
              <HiOutlineShieldCheck size={16} />
              <span>Admin Portal Access</span>
            </div>
            <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
              Welcome Back
            </h1>
            <p style={{ margin: '6px 0 0', fontSize: 14, color: '#64748b' }}>
              Sign in with your Administrator credentials to continue
            </p>
          </div>

          {error && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                padding: '11px 14px',
                borderRadius: 10,
                fontSize: 13,
                fontWeight: 600,
                marginBottom: 18,
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#334155', marginBottom: 7 }}>
                Admin Email or Login ID
              </label>
              <div style={{ position: 'relative' }}>
                <HiOutlineMail
                  size={18}
                  style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
                />
                <input
                  type="text"
                  placeholder="admin@logoapp.com or Login ID"
                  value={email}
                  onChange={handleEmailChange}
                  required
                  style={{
                    width: '100%',
                    padding: '12px 14px 12px 42px',
                    borderRadius: 11,
                    border: '1.5px solid #e2e8f0',
                    background: '#f8fafc',
                    fontSize: 14,
                    color: '#0f172a',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#334155', marginBottom: 7 }}>
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <HiOutlineLockClosed
                  size={18}
                  style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={handlePasswordChange}
                  required
                  style={{
                    width: '100%',
                    padding: '12px 44px 12px 42px',
                    borderRadius: 11,
                    border: '1.5px solid #e2e8f0',
                    background: '#f8fafc',
                    fontSize: 14,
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
                    color: '#64748b',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  {showPassword ? <HiOutlineEyeOff size={18} /> : <HiOutlineEye size={18} />}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#475569', cursor: 'pointer' }}>
                <input type="checkbox" defaultChecked style={{ accentColor: '#4f46e5', width: 15, height: 15 }} />
                <span>Remember me</span>
              </label>
              <a
                href="#forgot"
                onClick={(e) => {
                  e.preventDefault();
                  alert('Please contact the Super Admin to reset your administrator password.');
                }}
                style={{ fontSize: 13, fontWeight: 600, color: '#4f46e5', textDecoration: 'none' }}
              >
                Forgot Password?
              </a>
            </div>

            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%',
                padding: '13px 16px',
                borderRadius: 11,
                border: 'none',
                background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                color: '#ffffff',
                fontSize: 15,
                fontWeight: 700,
                cursor: loading ? 'not-allowed' : 'pointer',
                boxShadow: '0 8px 20px rgba(79, 70, 229, 0.35)',
                opacity: loading ? 0.75 : 1,
                marginTop: 4,
              }}
            >
              {loading ? 'Signing in...' : 'Sign In to Admin Portal'}
            </button>
          </form>

          <p style={{ textAlign: 'center', marginTop: 28, fontSize: 12, color: '#94a3b8' }}>
            &copy; {new Date().getFullYear()} AurumFX Pvt Ltd &bull; Logo Kerala Admin
          </p>
        </motion.div>
      </div>

      <style>{`
        @media (max-width: 900px) {
          .login-art-pane {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}
