import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  HiOutlineUsers,
  HiOutlineOfficeBuilding,
  HiOutlineSearch,
  HiOutlineCurrencyRupee,
  HiOutlineTrendingUp,
  HiOutlineClipboardCheck,
  HiOutlineExclamationCircle,
  HiOutlineSpeakerphone,
} from 'react-icons/hi';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import StatsCard from '../components/UI/StatsCard';
import { dashboardStats, platformGrowthData, categoryDistribution } from '../data/mockData';
import { useAuth } from '../context/AuthContext';
import adminService from '../services/adminService';
import { fetchAdminActivityLogs } from '../api/activityLogApi';
import { fetchAdminWalletSummary } from '../api/walletApi';
import { apiFetch } from '../api/apiClient';
import { getCustomerToken, getStoredCustomerUser } from '../api/customerApi';
import { isPortalStaff, isMainSuperAdmin } from '../utils/rbac';
import FieldStaffDashboard from './FieldStaffDashboard';
import AdminDashboard from './AdminDashboard';

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div
        style={{
          background: 'white',
          padding: '12px 16px',
          borderRadius: 12,
          boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
          border: '1px solid #F3F4F6',
        }}
      >
        <p style={{ fontWeight: 600, marginBottom: 6, color: '#1A1A2E' }}>{label}</p>
        {payload.map((p, i) => (
          <p key={i} style={{ color: p.color, fontSize: 13 }}>
            {p.name}: {p.value.toLocaleString()}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

const processTopCategories = (data) => {
  if (!Array.isArray(data) || data.length === 0) return [];

  const palette = ['#FF6B6B', '#FFB946', '#FF9800', '#3B82F6', '#9C27B0', '#10B981', '#607D8B'];

  const nonZero = data.filter((d) => Number(d.value || d.count || 0) > 0);
  const source = nonZero.length > 0 ? nonZero : data;

  // Sort descending by value
  const sorted = [...source].sort((a, b) => Number(b.value || b.count || 0) - Number(a.value || a.count || 0));

  if (sorted.length <= 5) {
    return sorted.map((item, idx) => ({
      ...item,
      name: item.name || item.category || `Category ${idx + 1}`,
      value: Number(item.value || item.count || 0),
      color: item.color || palette[idx % palette.length],
    }));
  }

  const top5 = sorted.slice(0, 5).map((item, idx) => ({
    ...item,
    name: item.name || item.category || `Category ${idx + 1}`,
    value: Number(item.value || item.count || 0),
    color: item.color || palette[idx % palette.length],
  }));

  const othersSum = sorted.slice(5).reduce((sum, item) => sum + Number(item.value || item.count || 0), 0);

  if (othersSum > 0) {
    top5.push({
      name: 'Others',
      value: othersSum,
      color: '#64748B', // Neutral cool gray for aggregated Others slice
    });
  }

  return top5;
};

const extractCount = (val) => {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'object') {
    return Number(val.count ?? val.total ?? val.value ?? val.amount ?? 0) || 0;
  }
  return Number(val) || 0;
};

const extractGrowth = (val, fallback = '0%') => {
  if (val && typeof val === 'object') {
    return val.change_pct || val.growth || fallback;
  }
  return val || fallback;
};

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalMerchants: 0,
    totalSearches: 0,
    totalRevenue: 0,
    activeAds: 0,
    userGrowth: '0%',
    merchantGrowth: '0%',
    searchGrowth: '0%',
    revenueGrowth: '0%',
    adsGrowth: '0%',
  });
  const [growthData, setGrowthData] = useState([]);
  const [weeklyGrowthData, setWeeklyGrowthData] = useState([]);
  const [growthPeriod, setGrowthPeriod] = useState('monthly');
  const [catDistribution, setCatDistribution] = useState([]);
  const [activityFeed, setActivityFeed] = useState([]);
  const [quickCounts, setQuickCounts] = useState({
    pendingRegistrations: 0,
    openComplaints: 0,
    suspendedMerchants: 0,
    activePromotions: 0,
  });

  const storedCustomer = getCustomerToken() ? getStoredCustomerUser() : null;
  const viewCustomer = searchParams.get('view') === 'customer';
  const rawRoleUpper = (user?.role || '').toString().toUpperCase();
  const isCustomerDashboard =
    Boolean(viewCustomer && storedCustomer) ||
    Boolean(!user && storedCustomer) ||
    (!isPortalStaff(user) && ['STAFF', 'FIELD STAFF', 'FIELD_STAFF', 'CUSTOMER', 'USER'].includes(rawRoleUpper));

  const processedCatDistribution = React.useMemo(() => {
    return processTopCategories(catDistribution);
  }, [catDistribution]);

  useEffect(() => {
    if (isCustomerDashboard) return;
    if (!isMainSuperAdmin(user)) {
      setStats({
        totalUsers: 0,
        totalMerchants: 0,
        totalSearches: 0,
        totalRevenue: 0,
        activeAds: 0,
        userGrowth: '0%',
        merchantGrowth: '0%',
        searchGrowth: '0%',
        revenueGrowth: '0%',
        adsGrowth: '0%',
      });
      setGrowthData([]);
      setCatDistribution([]);
      setActivityFeed([]);
      setQuickCounts({
        pendingRegistrations: 0,
        openComplaints: 0,
        suspendedMerchants: 0,
        activePromotions: 0,
      });
      return;
    }
    async function loadLiveDashboard() {
      try {
        const [liveStats, walletSummary] = await Promise.all([
          adminService.getDashboardStats().catch(() => null),
          fetchAdminWalletSummary().catch(() => null),
        ]);
        if (liveStats) {
          setStats({
            totalUsers: extractCount(liveStats.total_users ?? liveStats.totalUsers ?? liveStats.cards?.total_users),
            totalMerchants: extractCount(liveStats.total_merchants ?? liveStats.totalMerchants ?? liveStats.cards?.total_merchants),
            totalSearches: extractCount(liveStats.total_searches ?? liveStats.totalSearches ?? liveStats.total_views ?? liveStats.cards?.total_searches),
            totalRevenue:
              extractCount(liveStats.total_revenue ?? liveStats.totalRevenue ?? liveStats.cards?.revenue) ||
              Number(walletSummary?.total_received ?? walletSummary?.company_balance ?? 0),
            activeAds: extractCount(liveStats.active_ads ?? liveStats.activeAds),
            userGrowth: extractGrowth(liveStats.total_users, liveStats.user_growth ?? liveStats.growth?.users_change_pct ?? '0%'),
            merchantGrowth: extractGrowth(liveStats.total_merchants, liveStats.merchant_growth ?? liveStats.growth?.merchants_change_pct ?? '0%'),
            searchGrowth: extractGrowth(liveStats.total_searches, liveStats.search_growth ?? liveStats.growth?.searches_change_pct ?? '0%'),
            revenueGrowth: extractGrowth(liveStats.total_revenue, liveStats.revenue_growth ?? liveStats.growth?.revenue_change_pct ?? '0%'),
            adsGrowth: liveStats.ads_growth ?? '0%',
          });
          if (Array.isArray(liveStats.category_distribution) && liveStats.category_distribution.length > 0) {
            setCatDistribution(
              liveStats.category_distribution.map((c) => ({
                name: c.name || c.category || 'Category',
                value: Number(c.logo_count ?? c.count ?? c.value ?? 0),
              }))
            );
          }
        }
      } catch (err) {
        console.warn('Backend live dashboard stats notice:', err);
      }

      try {
        const chartsData = await adminService.getDashboardCharts();
        if (chartsData) {
          if (Array.isArray(chartsData.growth_trends)) setGrowthData(chartsData.growth_trends);
          if (Array.isArray(chartsData.weekly_trends)) setWeeklyGrowthData(chartsData.weekly_trends);
          if (Array.isArray(chartsData.category_distribution) && chartsData.category_distribution.length > 0) {
            setCatDistribution(chartsData.category_distribution);
          }
        }
      } catch (chartErr) {
        console.warn('Backend live dashboard charts notice:', chartErr);
      }

      try {
        const formatRelative = (iso) => {
          if (!iso) return 'Recent';
          const d = new Date(iso);
          if (Number.isNaN(d.getTime())) return String(iso);
          const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
          if (diffSec < 60) return 'Just now';
          if (diffSec < 3600) return `${Math.floor(diffSec / 60)} min ago`;
          if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} hr ago`;
          return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        };

        const logsRes = await fetchAdminActivityLogs({ limit: 8 }).catch(() => null);
        const rawLogs = Array.isArray(logsRes?.items) && logsRes.items.length > 0
          ? logsRes.items
          : await adminService.getDashboardRecentActivity(8).catch(() => []);

        if (Array.isArray(rawLogs) && rawLogs.length > 0) {
          const formatted = rawLogs.map((act, index) => {
            const rawType = (act.type || act.action_type || act.action || act.entity_type || 'registration').toString().toLowerCase();
            let type = 'registration';
            if (rawType.includes('approve') || rawType.includes('active')) type = 'approval';
            else if (rawType.includes('complaint')) type = 'complaint';
            else if (rawType.includes('user') || rawType.includes('impersonat')) type = 'user';
            else if (rawType.includes('promo')) type = 'promotion';
            else if (rawType.includes('suspend') || rawType.includes('reject')) type = 'suspension';

            const defaultColorMap = {
              registration: { color: '#6C63FF', bgColor: '#F0EFFF' },
              approval: { color: '#10B981', bgColor: '#D1FAE5' },
              complaint: { color: '#EF4444', bgColor: '#FEE2E2' },
              user: { color: '#3B82F6', bgColor: '#DBEAFE' },
              promotion: { color: '#FFB946', bgColor: '#FEF3C7' },
              suspension: { color: '#EF4444', bgColor: '#FEE2E2' },
            };
            const colors = defaultColorMap[type] || defaultColorMap.registration;
            const actor = act.user_name || act.user_email || 'System';
            const cleanAction = String(act.action || '').replace(/_/g, ' ');
            const entityPart = act.entity_type ? `${act.entity_type}${act.entity_id ? ` #${act.entity_id}` : ''}` : '';
            const labelText =
              act.text ||
              act.description ||
              act.message ||
              [actor, cleanAction, entityPart].filter(Boolean).join(' • ') ||
              'Activity recorded';

            return {
              id: act.id || act._id || `act-${index}`,
              type,
              text: labelText,
              time: formatRelative(act.created_at || act.timestamp || act.time),
              color: act.color || colors.color,
              bgColor: act.bgColor || act.bg_color || colors.bgColor,
            };
          });
          setActivityFeed(formatted);
        }
      } catch (actErr) {
        console.warn('Backend live recent activity notice:', actErr);
      }

      try {
        const [regRes, promoReqRes, subReqRes, compRes, mStatsRes, promosRes] = await Promise.all([
          apiFetch('/api/v1/merchants/registration-requests?status=PENDING&limit=100').then((r) => r.json()).catch(() => null),
          apiFetch('/api/v1/merchants/promo-access-requests?status=PENDING').then((r) => r.json()).catch(() => null),
          apiFetch('/api/v1/subscriptions/admin/requests?status=PENDING').then((r) => r.json()).catch(() => null),
          apiFetch('/api/v1/complaints/counts').then((r) => r.json()).catch(() => null),
          apiFetch('/api/v1/merchants/stats').then((r) => r.json()).catch(() => null),
          apiFetch('/api/v1/promotions?status=active').then((r) => r.json()).catch(() => null),
        ]);
        const regCount = Array.isArray(regRes?.data) ? regRes.data.length : 0;
        const promoReqCount = Array.isArray(promoReqRes?.data) ? promoReqRes.data.length : 0;
        const subReqCount = Array.isArray(subReqRes?.data) ? subReqRes.data.length : 0;
        const openComp = Number(compRes?.data?.open ?? compRes?.open ?? 0);
        const suspendedM = Number(mStatsRes?.data?.suspended ?? mStatsRes?.suspended ?? 0);
        const activeP = Array.isArray(promosRes?.data) ? promosRes.data.length : Array.isArray(promosRes?.promotions) ? promosRes.promotions.length : 0;
        setQuickCounts({
          pendingRegistrations: regCount + promoReqCount + subReqCount,
          openComplaints: openComp,
          suspendedMerchants: suspendedM,
          activePromotions: activeP,
        });
      } catch (_) { }
    }
    loadLiveDashboard();
  }, [isCustomerDashboard]);

  if (isCustomerDashboard) {
    return <FieldStaffDashboard />;
  }

  return (
    <div>
      {/* Stats Grid */}
      <div className="stats-grid">
        <StatsCard
          icon={<HiOutlineUsers size={22} />}
          label="Total Users"
          value={(stats.totalUsers || 0).toLocaleString()}
          trend="up"
          trendValue={stats.userGrowth || '+9.2%'}
          color="primary"
          delay={0}
        />
        <StatsCard
          icon={<HiOutlineOfficeBuilding size={22} />}
          label="Total Merchants"
          value={(stats.totalMerchants || 0).toLocaleString()}
          trend="up"
          trendValue={stats.merchantGrowth || '+14.8%'}
          color="success"
          delay={1}
        />
        <StatsCard
          icon={<HiOutlineSearch size={22} />}
          label="Total Searches"
          value={(stats.totalSearches || 0).toLocaleString()}
          trend="up"
          trendValue={stats.searchGrowth || '+24.5%'}
          color="info"
          delay={2}
        />
        <StatsCard
          icon={<HiOutlineCurrencyRupee size={22} />}
          label="Revenue (₹)"
          value={`₹${Number(stats.totalRevenue ?? 0).toLocaleString()}`}
          trend="up"
          trendValue={stats.revenueGrowth || '0%'}
          color="warning"
          delay={3}
        />
      </div>

      {/* Charts Row */}
      <div className="dashboard-charts-grid" style={{ marginBottom: 28 }}>
        {/* Platform Growth */}
        <motion.div
          className="card"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <div className="card-header">
            <h3 className="card-header-title">Platform Growth</h3>
            <div className="tabs" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`tab ${growthPeriod === 'monthly' ? 'active' : ''}`}
                onClick={() => setGrowthPeriod('monthly')}
              >
                Monthly
              </button>
              <button
                type="button"
                className={`tab ${growthPeriod === 'weekly' ? 'active' : ''}`}
                onClick={() => setGrowthPeriod('weekly')}
              >
                Weekly
              </button>
            </div>
          </div>
          <div className="card-body">
            <div className="chart-container">
              <ResponsiveContainer>
                <LineChart data={growthPeriod === 'weekly' && weeklyGrowthData.length > 0 ? weeklyGrowthData : growthData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" />
                  <XAxis dataKey="month" stroke="#9CA3AF" fontSize={12} />
                  <YAxis stroke="#9CA3AF" fontSize={12} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line
                    type="monotone"
                    dataKey="users"
                    name="Users"
                    stroke="#6C63FF"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#6C63FF' }}
                    activeDot={{ r: 6 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="merchants"
                    name="Merchants"
                    stroke="#10B981"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#10B981' }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </motion.div>

        {/* Category Distribution */}
        <motion.div
          className="card"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          <div className="card-header">
            <h3 className="card-header-title">Categories</h3>
          </div>
          <div className="card-body">
            <div className="chart-container">
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={processedCatDistribution}
                    cx="50%"
                    cy="45%"
                    innerRadius={55}
                    outerRadius={90}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {processedCatDistribution.map((entry, index) => (
                      <Cell key={index} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend
                    verticalAlign="bottom"
                    height={60}
                    iconSize={8}
                    iconType="circle"
                    formatter={(value) => (
                      <span style={{ fontSize: 12, color: '#6B7280' }}>{value}</span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Bottom Row */}
      <div className="dashboard-bottom-grid">
        {/* Recent Activity */}
        <motion.div
          className="card"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          <div className="card-header">
            <h3 className="card-header-title">Recent Activity</h3>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => navigate('/activity-logs')}
            >
              View All
            </button>
          </div>
          <div className="card-body" style={{ padding: '12px 24px' }}>
            {activityFeed.length === 0 ? (
              <div style={{ padding: '24px 0', textAlign: 'center', color: '#94A3B8', fontSize: 13 }}>
                No recent activity recorded yet.
              </div>
            ) : activityFeed.map((item) => (
              <div key={item.id} className="activity-item">
                <div
                  className="activity-icon"
                  style={{ background: item.bgColor, color: item.color }}
                >
                  {item.type === 'registration' && <HiOutlineClipboardCheck />}
                  {item.type === 'approval' && <HiOutlineTrendingUp />}
                  {item.type === 'complaint' && <HiOutlineExclamationCircle />}
                  {item.type === 'user' && <HiOutlineUsers />}
                  {item.type === 'promotion' && <HiOutlineSpeakerphone />}
                  {item.type === 'suspension' && <HiOutlineExclamationCircle />}
                </div>
                <div className="activity-content">
                  <p
                    className="activity-text"
                    dangerouslySetInnerHTML={{ __html: item.text }}
                  />
                  <p className="activity-time">{item.time}</p>
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Quick Actions */}
        <motion.div
          className="card"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
        >
          <div className="card-header">
            <h3 className="card-header-title">Quick Actions</h3>
          </div>
          <div className="card-body">
            <div className="dashboard-quick-actions-grid">
              {[
                { icon: <HiOutlineClipboardCheck size={24} />, label: 'Pending Registrations', count: String(quickCounts.pendingRegistrations), color: '#6C63FF', bg: '#F0EFFF', path: '/registration-requests' },
                { icon: <HiOutlineExclamationCircle size={24} />, label: 'Open Complaints', count: String(quickCounts.openComplaints), color: '#EF4444', bg: '#FEE2E2', path: '/complaints' },
                { icon: <HiOutlineOfficeBuilding size={24} />, label: 'Suspended Merchants', count: String(quickCounts.suspendedMerchants), color: '#F59E0B', bg: '#FEF3C7', path: '/merchants' },
                { icon: <HiOutlineSpeakerphone size={24} />, label: 'Active Promotions', count: String(quickCounts.activePromotions), color: '#10B981', bg: '#D1FAE5', path: '/promotions' },
              ].map((action, idx) => (
                <button
                  key={idx}
                  onClick={() => navigate(action.path)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 10,
                    padding: '24px 16px',
                    borderRadius: 'var(--radius-md)',
                    background: action.bg,
                    border: 'none',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                  }}
                  onMouseOver={(e) => (e.currentTarget.style.transform = 'scale(1.03)')}
                  onMouseOut={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                >
                  <span style={{ color: action.color }}>{action.icon}</span>
                  <span style={{ fontSize: 24, fontWeight: 800, color: action.color }}>{action.count}</span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: action.color, textAlign: 'center' }}>
                    {action.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
