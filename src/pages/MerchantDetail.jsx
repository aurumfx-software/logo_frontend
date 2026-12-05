import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  HiOutlineLocationMarker,
  HiOutlinePhone,
  HiOutlineStar,
  HiOutlinePhotograph,
  HiOutlineVideoCamera,
  HiOutlineShare,
  HiOutlinePencil,
  HiCheckCircle,
  HiX,
  HiOutlineGlobe,
  HiChevronLeft,
  HiChevronRight,
  HiOutlineEye,
  HiOutlineZoomIn,
} from 'react-icons/hi';
import {
  FaWhatsapp,
  FaFacebook,
  FaInstagram,
  FaTwitter,
  FaYoutube,
  FaGlobe,
  FaEnvelope,
} from 'react-icons/fa';
import { fetchMerchantsList, getMerchantById, formatMediaUrl } from '../api/merchantApi';
import { getUnlockedPermissionItems } from '../utils/merchantPermissions';
import { computeDaysRemaining } from '../api/subscriptionApi';
import { useAuth } from '../context/AuthContext';
import { isMainSuperAdmin } from '../utils/rbac';
import ZeashellShopModal from '../components/landing/ZeashellShopModal';
import MerchantAdBanner from '../components/landing/MerchantAdBanner';

function formatSocialUrl(url) {
  if (!url) return '';
  const str = String(url).trim();
  if (!str) return '';
  if (str.startsWith('http://') || str.startsWith('https://') || str.startsWith('mailto:')) {
    return str;
  }
  return `https://${str.replace(/^\/+/, '')}`;
}

// Standard fallback establishments matching landing page
const FALLBACK_MERCHANTS = [
  {
    id: 'mock-001',
    name: 'Kerala Spice Garden Restaurant',
    business_name: 'Kerala Spice Garden Restaurant',
    category: 'Restaurants',
    address: 'MG Road, Ernakulam, Kochi, Kerala 682011',
    city: 'Ernakulam',
    district: 'Ernakulam',
    phone: '+91 484 236 7890',
    whatsapp: '914842367890',
    rating: 5.0,
    reviews: 342,
    service_timing: '11:00 AM - 10:30 PM',
    about:
      'Authentic Kerala cuisine with traditional recipes passed down through generations. Famous for our fish curry and appam.',
    description:
      'Authentic Kerala cuisine with traditional recipes passed down through generations. Famous for our fish curry and appam.',
    image: '',
    latitude: 9.9716,
    longitude: 76.2846,
    status: 'active',
  },
  {
    id: 'm1',
    name: 'HOTEL TOPFORM',
    category: 'Hotel & Restaurants',
    address: 'Main Road, Payyanur, Kannur, Kerala',
    city: 'Payyanur',
    district: 'Kannur',
    phone: '+91 4985 205882',
    rating: 4.5,
    reviews: 320,
    about:
      'Authentic Malabar cuisine, Biryani, seafood delicacies, and comfortable dining experience.',
    description:
      'Authentic Malabar cuisine, Biryani, seafood delicacies, and comfortable dining experience.',
    highlights: [
      'Famous Malabar Biryani',
      'Family Restaurant',
      'AC & Non-AC Rooms',
      'Free Parking Available',
      'Cards & UPI Accepted',
    ],
    image: '',
    latitude: 12.1025,
    longitude: 75.2032,
    status: 'active',
  },
  {
    id: 'm2',
    name: 'Aroma Fresh Bakery',
    category: 'Bakery',
    address: 'Near Old Bus Stand, Payyanur, Kannur',
    city: 'Payyanur',
    district: 'Kannur',
    phone: '+91 98471 23456',
    rating: 4.8,
    reviews: 194,
    about:
      'Freshly baked cakes, pastries, traditional snacks, and hot beverages served daily.',
    description:
      'Freshly baked cakes, pastries, traditional snacks, and hot beverages served daily.',
    highlights: ['Custom Cakes', 'Fresh Pastries', 'Drive-through', 'Clean Hygiene'],
    image: '',
    latitude: 12.105,
    longitude: 75.201,
    status: 'active',
  },
  {
    id: 'm3',
    name: 'Apex Helmets & Biking Gear',
    category: 'Helmets & Accessories',
    address: 'NH 66 Bypass Road, Perumba, Payyanur',
    city: 'Payyanur',
    district: 'Kannur',
    phone: '+91 94472 88990',
    rating: 4.7,
    reviews: 142,
    about:
      'Premium ISI & ECE certified helmets, riding jackets, gloves, and motorcycle accessories.',
    description:
      'Premium ISI & ECE certified helmets, riding jackets, gloves, and motorcycle accessories.',
    highlights: ['Certified Gear', 'Top Brands', 'Rider Discounts', 'Visor Replacement'],
    image: '',
    latitude: 12.098,
    longitude: 75.208,
    status: 'active',
  },
];

export default function MerchantDetail({ isPublic = false }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const passedMerchant = location.state?.merchant;
  const { user, isAuthenticated } = useAuth();

  const [merchant, setMerchant] = useState(passedMerchant || null);
  const [loading, setLoading] = useState(!passedMerchant);
  const [activePhoto, setActivePhoto] = useState(0);
  const [copied, setCopied] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const heroTouchStartX = useRef(null);

  useEffect(() => {
    async function load() {
      try {
        if (!merchant) setLoading(true);

        if (id) {
          try {
            const fetched = await getMerchantById(id);
            if (fetched && (fetched.name || fetched.business_name)) {
              setMerchant(fetched);
              setLoading(false);
              return;
            }
          } catch (apiErr) {
            console.warn('Backend getMerchantById fallback notice:', apiErr.message);
          }
        }

        if (passedMerchant) {
          setMerchant(passedMerchant);
          setLoading(false);
          return;
        }

        const userId = user?.id || user?.user_id;
        const userCode = user?.user_code || user?.userCode;
        const list = await fetchMerchantsList(userId, userCode);

        let found = Array.isArray(list)
          ? list.find((m) => String(m.id) === String(id) || String(m._id) === String(id))
          : null;

        if (!found) {
          found = FALLBACK_MERCHANTS.find(
            (m) => String(m.id) === String(id) || String(m.name).toLowerCase() === String(id).toLowerCase()
          );
        }

        if (!found && id) {
          found = {
            ...FALLBACK_MERCHANTS[0],
            id: id,
            name: id.length > 3 ? id.replace(/-/g, ' ').toUpperCase() : 'HOTEL TOPFORM',
          };
        }

        setMerchant(found || FALLBACK_MERCHANTS[0]);
      } catch (err) {
        console.error('Error loading merchant detail:', err);
        setMerchant(passedMerchant || FALLBACK_MERCHANTS[0]);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id, user, passedMerchant]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleOpenMaps = () => {
    if (merchant) {
      const query = merchant.latitude && merchant.longitude
        ? `${merchant.latitude},${merchant.longitude}`
        : encodeURIComponent(`${merchant.name}, ${merchant.address || merchant.city || 'Payyanur'}`);
      window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank');
    }
  };

  const handleBack = () => {
    if (window.history.length > 2) {
      navigate(-1);
    } else {
      navigate(isAuthenticated ? '/merchants' : '/');
    }
  };

  // Raw photos array — filter out dummy images completely and only keep real photos
  const rawPhotos = merchant
    ? [
      ...(Array.isArray(merchant.photos) ? merchant.photos : []),
      ...(Array.isArray(merchant.merchant_photos) ? merchant.merchant_photos : []),
      merchant.photo_1,
      merchant.photo_2,
      merchant.photo_3,
      merchant.photo_4,
      merchant.photo_5,
      merchant.photo_6,
      merchant.image,
    ]
      .filter((p) => p && typeof p === 'string' && p.trim() && !p.includes('images.unsplash.com'))
      .map((p) => formatMediaUrl(p.trim()))
    : [];

  const photos = Array.from(new Set(rawPhotos));

  // Promo video URL
  const promoVideo =
    merchant?.videoUrl ||
    merchant?.video_url ||
    (Array.isArray(merchant?.merchant_videos) && merchant.merchant_videos[0]) ||
    null;
  const formattedVideoUrl = promoVideo ? formatMediaUrl(promoVideo) : null;

  // Key highlights
  const highlights =
    merchant && Array.isArray(merchant.highlights) && merchant.highlights.length > 0
      ? merchant.highlights
      : [
        'Famous Malabar Biryani',
        'Family Restaurant',
        'AC & Non-AC Rooms',
        'Free Parking Available',
        'Cards & UPI Accepted',
      ];

  if (loading) {
    return (
      <div style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ textAlign: 'center' }}>
          <div
            style={{
              width: 52,
              height: 52,
              border: '4px solid #E2E8F0',
              borderTopColor: '#6C63FF',
              borderRadius: '50%',
              margin: '0 auto 16px',
              animation: 'spin 0.8s linear infinite',
            }}
          />
          <p style={{ color: '#64748B', fontWeight: 600, fontSize: 15 }}>Loading merchant details...</p>
        </div>
      </div>
    );
  }

  if (isPublic && merchant) {
    return (
      <ZeashellShopModal
        merchant={merchant}
        onClose={handleBack}
      />
    );
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#F8FAFC',
        padding: '24px 16px 40px',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        style={{
          width: '100%',
          maxWidth: 960,
          background: '#FFFFFF',
          borderRadius: 24,
          border: '1px solid #E2E8F0',
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.08)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* ── TOP HEADER (Matching Screenshot Header) ── */}
        <div
          style={{
            padding: '24px 28px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #F1F5F9',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div>
            <h1
              style={{
                fontSize: 'clamp(22px, 3.5vw, 30px)',
                fontWeight: 800,
                color: '#0F172A',
                margin: 0,
                letterSpacing: '-0.02em',
                lineHeight: 1.2,
              }}
            >
              {merchant.name || 'HOTEL TOPFORM'}
            </h1>
            <p
              style={{
                fontSize: 15,
                fontWeight: 600,
                color: '#64748B',
                margin: '6px 0 0',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}
            >
              {merchant.category || 'Hotel & Restaurants'}
              {merchant.status && (
                <span
                  style={{
                    background: merchant.status === 'active' ? '#D1FAE5' : '#FEF3C7',
                    color: merchant.status === 'active' ? '#059669' : '#D97706',
                    padding: '2px 10px',
                    borderRadius: 20,
                    fontSize: 12,
                    fontWeight: 700,
                    textTransform: 'capitalize',
                  }}
                >
                  {merchant.status}
                </span>
              )}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              onClick={handleCopyLink}
              title="Share Page"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '8px 16px',
                borderRadius: 20,
                border: '1.5px solid #E2E8F0',
                background: '#FFFFFF',
                color: '#475569',
                fontWeight: 600,
                fontSize: 13,
                cursor: 'pointer',
                transition: 'all 0.15s',
              }}
            >
              {copied ? <HiCheckCircle style={{ color: '#10B981' }} size={16} /> : <HiOutlineShare size={16} />}
              {copied ? 'Copied Link!' : 'Share'}
            </button>

            {isAuthenticated && isMainSuperAdmin(user) && (
              <button
                onClick={() =>
                  navigate(`/merchants?edit=${merchant.id || merchant.merchant_id}`, {
                    state: { editMerchant: merchant },
                  })
                }
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 16px',
                  borderRadius: 20,
                  border: '1.5px solid #C7D2FE',
                  background: '#EEF2FF',
                  color: '#4F46E5',
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                <HiOutlinePencil size={15} /> Edit
              </button>
            )}

            {/* Close / Back ✕ Button */}
            <button
              onClick={handleBack}
              title="Close Page"
              style={{
                width: 40,
                height: 40,
                borderRadius: '50%',
                border: 'none',
                background: '#F1F5F9',
                color: '#1E293B',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                fontSize: 18,
                transition: 'all 0.15s',
              }}
              onMouseOver={(e) => (e.currentTarget.style.background = '#E2E8F0')}
              onMouseOut={(e) => (e.currentTarget.style.background = '#F1F5F9')}
            >
              <HiX />
            </button>
          </div>
        </div>

        {/* ── ADMIN VIEW: SUBSCRIBED PLAN & ACTIVE PERMISSIONS DETAILS ── */}
        {isAuthenticated && !isPublic && (() => {
          const subs = Array.isArray(merchant.active_subscriptions) ? merchant.active_subscriptions : [];
          const grantedList = getUnlockedPermissionItems({ grants: merchant.merchant_grants || {} });
          const planTitle = merchant.subscription_plan_name || subs.map((s) => s.package_name).filter(Boolean).join(', ');
          return (
            <div style={{ padding: '16px 28px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
              <div style={{ padding: '14px 18px', borderRadius: 14, background: planTitle ? '#ECFDF5' : '#FFFBEB', border: planTitle ? '1.5px solid #A7F3D0' : '1.5px solid #FDE68A' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: subs.length > 0 || grantedList.length > 0 ? 12 : 0 }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: planTitle ? '#047857' : '#92400E' }}>
                      💳 Subscribed Plan Details (Admin View)
                    </div>
                    <div style={{ fontSize: 16, fontWeight: 900, color: '#0F172A', marginTop: 2 }}>
                      {planTitle || 'No Active Paid Subscription Plan'}
                    </div>
                    {merchant.login_id && (
                      <div style={{ fontSize: 12, color: '#475569', fontWeight: 600, marginTop: 2 }}>
                        Merchant Login ID: <strong>{merchant.login_id}</strong> {merchant.email ? `• ${merchant.email}` : ''}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/subscribers')}
                    style={{ padding: '7px 14px', borderRadius: 10, border: '1px solid #10B981', background: '#FFFFFF', color: '#065F46', fontSize: 12.5, fontWeight: 800, cursor: 'pointer' }}
                  >
                    Manage in Subscribers →
                  </button>
                </div>

                {subs.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 10, marginBottom: grantedList.length > 0 ? 10 : 0 }}>
                    {subs.map((sub, sIdx) => {
                      const daysLeft = computeDaysRemaining(sub);
                      return (
                        <div key={sub.id || sIdx} style={{ background: '#FFFFFF', borderRadius: 10, padding: '10px 14px', border: '1px solid #D1FAE5' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                            <strong style={{ fontSize: 13.5, color: '#0F172A' }}>{sub.package_name}</strong>
                            <span style={{ fontSize: 14, fontWeight: 900, color: '#059669' }}>
                              ₹{Number(sub.amount_paid ?? sub.price ?? 0).toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.55 }}>
                            <div>
                              <strong>Status:</strong> {sub.status || 'ACTIVE'}
                              {daysLeft !== null ? ` • ⏳ ${daysLeft} Days Left` : ''}
                            </div>
                            {sub.started_at && (
                              <div>
                                <strong>Subscribed:</strong> {new Date(sub.started_at).toLocaleString('en-IN')}
                              </div>
                            )}
                            {sub.expires_at && (
                              <div>
                                <strong>Expires:</strong> {new Date(sub.expires_at).toLocaleString('en-IN')}
                              </div>
                            )}
                            {sub.payment_reference && (
                              <div>
                                <strong>Payment Ref:</strong> {sub.payment_reference}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {grantedList.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {grantedList.map((item) => (
                      <span key={item.key} style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: '#FFFFFF', color: '#065F46', border: '1px solid #6EE7B7' }}>
                        ✓ {item.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* ── MAIN CONTENT CANVAS ── */}
        <div style={{ padding: '24px 28px 32px', display: 'grid', gap: 28 }}>
          {/* ── SWIPEABLE HERO BANNER IMAGE ── */}
          <div
            style={{ position: 'relative', borderRadius: 20, overflow: 'hidden', boxShadow: '0 8px 30px rgba(0,0,0,0.1)' }}
            onTouchStart={(e) => {
              heroTouchStartX.current = e.touches?.[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (heroTouchStartX.current === null || photos.length <= 1) return;
              const endX = e.changedTouches?.[0]?.clientX ?? heroTouchStartX.current;
              const diff = heroTouchStartX.current - endX;
              if (Math.abs(diff) > 35) {
                setActivePhoto((prev) =>
                  diff > 0 ? (prev + 1) % photos.length : (prev - 1 + photos.length) % photos.length
                );
              }
              heroTouchStartX.current = null;
            }}
          >
            {photos.length > 0 ? (
              <>
                <img
                  src={photos[activePhoto] || photos[0]}
                  alt={merchant.name}
                  style={{
                    width: '100%',
                    height: 'clamp(220px, 42vw, 380px)',
                    objectFit: 'cover',
                    display: 'block',
                    imageRendering: '-webkit-optimize-contrast',
                    filter: 'contrast(1.02) saturate(1.02)',
                  }}
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.style.display = 'none';
                  }}
                />
                {photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActivePhoto((prev) => (prev - 1 + photos.length) % photos.length)}
                      aria-label="Previous photo"
                      style={{
                        position: 'absolute',
                        left: 12,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        width: 38,
                        height: 38,
                        borderRadius: '50%',
                        border: 'none',
                        background: 'rgba(15, 23, 42, 0.58)',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        zIndex: 4,
                      }}
                    >
                      <HiChevronLeft size={22} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePhoto((prev) => (prev + 1) % photos.length)}
                      aria-label="Next photo"
                      style={{
                        position: 'absolute',
                        right: 12,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        width: 38,
                        height: 38,
                        borderRadius: '50%',
                        border: 'none',
                        background: 'rgba(15, 23, 42, 0.58)',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        zIndex: 4,
                      }}
                    >
                      <HiChevronRight size={22} />
                    </button>
                  </>
                )}
              </>
            ) : (
              <div
                style={{
                  width: '100%',
                  height: 'clamp(200px, 35vw, 300px)',
                  background: 'linear-gradient(135deg, #F8FAFC 0%, #EEF2F6 100%)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 12,
                  border: '1px solid #E2E8F0',
                }}
              >
                <div
                  style={{
                    width: 60,
                    height: 60,
                    borderRadius: 16,
                    background: '#EDE9FE',
                    color: '#6D28D9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 26,
                  }}
                >
                  <HiOutlinePhotograph />
                </div>
                <div style={{ textAlign: 'center' }}>
                  <h4 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700, color: '#334155' }}>
                    {merchant.name || 'Merchant Store'}
                  </h4>
                  <p style={{ margin: 0, fontSize: 13, color: '#64748B' }}>
                    No storefront photos uploaded yet
                  </p>
                </div>
              </div>
            )}

            {/* Thumbnail selector overlay if multiple photos */}
            {photos.length > 1 && (
              <div
                style={{
                  position: 'absolute',
                  bottom: 14,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  display: 'flex',
                  gap: 8,
                  background: 'rgba(15, 23, 42, 0.65)',
                  padding: '6px 12px',
                  borderRadius: 30,
                  backdropFilter: 'blur(8px)',
                }}
              >
                {photos.slice(0, 6).map((imgUrl, idx) => (
                  <button
                    key={idx}
                    onClick={() => setActivePhoto(idx)}
                    style={{
                      width: 46,
                      height: 34,
                      borderRadius: 8,
                      overflow: 'hidden',
                      border: idx === activePhoto ? '2px solid #FFFFFF' : '2px solid transparent',
                      opacity: idx === activePhoto ? 1 : 0.6,
                      cursor: 'pointer',
                      padding: 0,
                      transition: 'all 0.15s',
                    }}
                  >
                    <img src={imgUrl} alt={`Thumb ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </button>
                ))}
              </div>
            )}

            <div
              style={{
                position: 'absolute',
                top: 14,
                right: 14,
                background: 'rgba(15, 23, 42, 0.75)',
                color: '#FFFFFF',
                padding: '4px 12px',
                borderRadius: 20,
                fontSize: 12,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                backdropFilter: 'blur(6px)',
              }}
            >
              <HiOutlinePhotograph size={14} /> {activePhoto + 1}/{photos.length}
            </div>
          </div>

          {/* ── MERCHANT ADVERTISEMENT (ABOVE LOCATION) ── */}
          <MerchantAdBanner
            merchantId={merchant.id || merchant.merchant_id}
            merchantName={merchant.business_name || merchant.name}
            initialAds={merchant.advertisements}
          />

          {/* ── 3 INFO BLOCKS GRID (Matching Screenshot Layout) ── */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))',
              gap: 20,
              background: '#FAFAFA',
              padding: '24px 20px',
              borderRadius: 20,
              border: '1px solid #F1F5F9',
            }}
          >
            {/* Block 1: Location / Address */}
            <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 14,
                  background: '#EFF6FF',
                  color: '#2563EB',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 22,
                  flexShrink: 0,
                }}
              >
                <HiOutlineLocationMarker />
              </div>
              <div style={{ flex: 1 }}>
                <h4 style={{ fontSize: 15, fontWeight: 700, color: '#0F172A', margin: '0 0 4px' }}>Location / Address</h4>
                <p style={{ fontSize: 14, color: '#475569', margin: '0 0 10px', lineHeight: 1.45 }}>
                  {merchant.address || 'Main Road, Payyanur, Kannur, Kerala'}
                </p>
                <button
                  onClick={handleOpenMaps}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 14px',
                    borderRadius: 20,
                    background: '#EFF6FF',
                    border: '1px solid #BFDBFE',
                    color: '#2563EB',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                  }}
                  onMouseOver={(e) => (e.currentTarget.style.background = '#DBEAFE')}
                  onMouseOut={(e) => (e.currentTarget.style.background = '#EFF6FF')}
                >
                  📍 View Location on Google Maps
                </button>
              </div>
            </div>

            {/* Block 2: Phone Contact */}
            <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 14,
                  background: '#F0EFFF',
                  color: '#6C63FF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 22,
                  flexShrink: 0,
                }}
              >
                <HiOutlinePhone />
              </div>
              <div>
                <h4 style={{ fontSize: 15, fontWeight: 700, color: '#0F172A', margin: '0 0 4px' }}>Phone Contact</h4>
                <a
                  href={`tel:${merchant.phone || '+91 4985 205882'}`}
                  style={{
                    fontSize: 14,
                    color: '#1E293B',
                    fontWeight: 600,
                    textDecoration: 'none',
                    display: 'inline-block',
                  }}
                >
                  {merchant.phone || '+91 4985 205882'}
                </a>
                {merchant.whatsapp && (
                  <p style={{ fontSize: 13, color: '#16A34A', margin: '4px 0 0', fontWeight: 600 }}>
                    WhatsApp: {merchant.whatsapp}
                  </p>
                )}
              </div>
            </div>

            {/* Block 3: Rating & Reviews */}
            <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 14,
                  background: '#FEF3C7',
                  color: '#F59E0B',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 22,
                  flexShrink: 0,
                }}
              >
                <HiOutlineStar />
              </div>
              <div>
                <h4 style={{ fontSize: 15, fontWeight: 700, color: '#0F172A', margin: '0 0 4px' }}>Rating & Reviews</h4>
                <p style={{ fontSize: 14, color: '#475569', margin: 0, fontWeight: 600 }}>
                  <span style={{ color: '#0F172A', fontWeight: 700 }}>{merchant.rating || 4.5} Stars</span> ({merchant.reviews || 320} user reviews)
                </p>
              </div>
            </div>
          </div>

          {/* ── ABOUT SECTION ── */}
          <div style={{ display: 'grid', gap: 8 }}>
            <h3 style={{ fontSize: 18, fontWeight: 800, color: '#0F172A', margin: 0 }}>About</h3>
            <p
              style={{
                fontSize: 15,
                color: '#475569',
                lineHeight: 1.65,
                margin: 0,
                fontWeight: 400,
              }}
            >
              {merchant.about ||
                merchant.description ||
                'Authentic Malabar cuisine, Biryani, seafood delicacies, and comfortable dining experience.'}
            </p>
          </div>

          {/* ── SOCIAL MEDIA & WEB LINKS SECTION ── */}
          <div style={{ display: 'grid', gap: 12 }}>
            <h3 style={{ fontSize: 18, fontWeight: 800, color: '#0F172A', margin: 0 }}>
              Social Media & Web Links
            </h3>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 12,
              }}
            >
              {[
                {
                  name: 'WhatsApp',
                  icon: <FaWhatsapp size={18} />,
                  color: '#25D366',
                  bgColor: '#E8F5E9',
                  borderColor: '#A5D6A7',
                  url: merchant.whatsapp
                    ? formatSocialUrl(merchant.whatsapp.includes('http') || merchant.whatsapp.includes('wa.me') ? merchant.whatsapp : `wa.me/${merchant.whatsapp.replace(/\D/g, '')}`)
                    : `https://wa.me/${(merchant.phone || '919847012345').replace(/\D/g, '')}`,
                  label: merchant.whatsapp || merchant.phone || 'Chat on WhatsApp',
                },
                {
                  name: 'Facebook',
                  icon: <FaFacebook size={18} />,
                  color: '#1877F2',
                  bgColor: '#E8F0FE',
                  borderColor: '#90CAF9',
                  url: merchant.facebook
                    ? formatSocialUrl(merchant.facebook)
                    : `https://facebook.com/search/top?q=${encodeURIComponent(merchant.name || 'hotel topform')}`,
                  label: merchant.facebook ? merchant.facebook.replace(/^https?:\/\/(www\.)?/, '') : 'Facebook Page',
                },
                {
                  name: 'Instagram',
                  icon: <FaInstagram size={18} />,
                  color: '#E1306C',
                  bgColor: '#FCE4EC',
                  borderColor: '#F48FB1',
                  url: merchant.instagram
                    ? formatSocialUrl(merchant.instagram)
                    : `https://instagram.com/explore/tags/${encodeURIComponent((merchant.name || 'hoteltopform').replace(/\s+/g, '').toLowerCase())}`,
                  label: merchant.instagram ? merchant.instagram.replace(/^https?:\/\/(www\.)?/, '') : 'Instagram Profile',
                },
                {
                  name: 'Twitter / X',
                  icon: <FaTwitter size={18} />,
                  color: '#1DA1F2',
                  bgColor: '#E1F5FE',
                  borderColor: '#81D4FA',
                  url: merchant.twitter
                    ? formatSocialUrl(merchant.twitter)
                    : `https://twitter.com/search?q=${encodeURIComponent(merchant.name || 'hotel topform')}`,
                  label: merchant.twitter ? merchant.twitter.replace(/^https?:\/\/(www\.)?/, '') : 'Twitter / X',
                },
                {
                  name: 'YouTube',
                  icon: <FaYoutube size={18} />,
                  color: '#FF0000',
                  bgColor: '#FFEBEE',
                  borderColor: '#EF9A9A',
                  url: merchant.youtube
                    ? formatSocialUrl(merchant.youtube)
                    : `https://youtube.com/results?search_query=${encodeURIComponent(merchant.name || 'hotel topform')}`,
                  label: merchant.youtube ? merchant.youtube.replace(/^https?:\/\/(www\.)?/, '') : 'YouTube Channel',
                },
                {
                  name: 'Website',
                  icon: <FaGlobe size={18} />,
                  color: '#4F46E5',
                  bgColor: '#EEF2FF',
                  borderColor: '#C7D2FE',
                  url: merchant.website
                    ? formatSocialUrl(merchant.website)
                    : 'https://www.topformpayyanur.com',
                  label: merchant.website ? merchant.website.replace(/^https?:\/\//, '') : 'Official Website',
                },
              ].map((social, idx) => (
                <a
                  key={idx}
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '10px 14px',
                    borderRadius: 14,
                    background: social.bgColor,
                    border: `1px solid ${social.borderColor}`,
                    color: '#0F172A',
                    textDecoration: 'none',
                    fontWeight: 600,
                    fontSize: 13,
                    transition: 'all 0.2s ease',
                  }}
                  onMouseOver={(e) => {
                    e.currentTarget.style.transform = 'translateY(-2px)';
                    e.currentTarget.style.boxShadow = `0 4px 12px ${social.color}25`;
                  }}
                  onMouseOut={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 10,
                      background: '#FFFFFF',
                      color: social.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
                    }}
                  >
                    {social.icon}
                  </div>
                  <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                    <div style={{ fontSize: 11, color: '#64748B', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      {social.name}
                    </div>
                    <div style={{ fontSize: 13, color: '#0F172A', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {social.label}
                    </div>
                  </div>
                  <span style={{ fontSize: 12, color: social.color, fontWeight: 700 }}>↗</span>
                </a>
              ))}
            </div>
          </div>
          <div style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ fontSize: 18, fontWeight: 800, color: '#0F172A', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <HiOutlinePhotograph style={{ color: '#6C63FF' }} /> Photo Gallery
                <span style={{ fontSize: 13, background: photos.length > 0 ? '#EDE9FE' : '#F1F5F9', color: photos.length > 0 ? '#5B21B6' : '#64748B', padding: '2px 10px', borderRadius: 20, fontWeight: 700 }}>
                  {photos.length} Photos
                </span>
              </h3>
              {photos.length > 0 && (
                <span style={{ fontSize: 12, color: '#64748B', fontWeight: 600 }}>Click photo to enlarge</span>
              )}
            </div>

            {photos.length > 0 ? (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
                  gap: 12,
                }}
              >
                {photos.map((photoUrl, idx) => (
                  <div
                    key={idx}
                    onClick={() => setLightboxIndex(idx)}
                    style={{
                      position: 'relative',
                      height: 120,
                      borderRadius: 14,
                      overflow: 'hidden',
                      cursor: 'pointer',
                      boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                      border: '1px solid #E2E8F0',
                      transition: 'all 0.2s ease',
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.transform = 'scale(1.03)';
                      e.currentTarget.style.boxShadow = '0 8px 20px rgba(108, 99, 255, 0.25)';
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.transform = 'scale(1)';
                      e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.06)';
                    }}
                  >
                    <img
                      src={photoUrl}
                      alt={`Gallery photo ${idx + 1}`}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.style.display = 'none';
                      }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.4)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#FFFFFF',
                        opacity: 0,
                        transition: 'opacity 0.2s ease',
                      }}
                      onMouseOver={(e) => (e.currentTarget.style.opacity = 1)}
                      onMouseOut={(e) => (e.currentTarget.style.opacity = 0)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(0,0,0,0.75)', padding: '6px 12px', borderRadius: 20, fontSize: 12, fontWeight: 700 }}>
                        <HiOutlineZoomIn size={16} /> View Photo
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div
                style={{
                  textAlign: 'center',
                  padding: '36px 16px',
                  background: '#F8FAFC',
                  borderRadius: 14,
                  border: '1.5px dashed #CBD5E1',
                }}
              >
                <HiOutlinePhotograph style={{ fontSize: 36, color: '#94A3B8', margin: '0 auto 8px', display: 'block' }} />
                <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: '#64748B' }}>
                  No photos uploaded for this merchant yet
                </p>
              </div>
            )}
          </div>

          {/* ── MAP EMBED & COORDINATES SECTION ── */}
          {(() => {
            const lat = merchant.latitude || 12.094541;
            const lng = merchant.longitude || 75.201402;

            return (
              <div style={{ display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <h3 style={{ fontSize: 18, fontWeight: 800, color: '#0F172A', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <HiOutlineLocationMarker style={{ color: '#2563EB' }} /> Location & Map
                  </h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ fontSize: 13, background: '#EFF6FF', color: '#1D4ED8', padding: '5px 14px', borderRadius: 20, fontWeight: 700, border: '1px solid #BFDBFE' }}>
                      📍 Coordinates: {Number(lat).toFixed(6)}, {Number(lng).toFixed(6)}
                    </div>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ fontSize: 13, color: '#2563EB', fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      Open Map ↗
                    </a>
                  </div>
                </div>

                <div style={{ borderRadius: 16, overflow: 'hidden', border: '1px solid #E2E8F0', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }}>
                  <iframe
                    title="Google Maps Embed"
                    width="100%"
                    height="240"
                    style={{ border: 0, display: 'block' }}
                    loading="lazy"
                    src={`https://www.google.com/maps?q=${lat},${lng}&hl=en&z=15&output=embed`}
                  />
                </div>
              </div>
            );
          })()}

          {/* ── PROMO VIDEO IF PRESENT ── */}
          {formattedVideoUrl && (
            <div style={{ display: 'grid', gap: 10 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, color: '#0F172A', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <HiOutlineVideoCamera style={{ color: '#6C63FF' }} /> Promo Video
              </h3>
              <div style={{ background: '#0F172A', borderRadius: 16, overflow: 'hidden' }}>
                <video
                  controls
                  playsInline
                  preload="metadata"
                  key={formattedVideoUrl}
                  src={formattedVideoUrl}
                  style={{ width: '100%', maxHeight: 360, display: 'block' }}
                />
              </div>
            </div>
          )}

          {/* ── BOTTOM ACTION BUTTONS (Matching Screenshot) ── */}
          <div
            style={{
              paddingTop: 16,
              borderTop: '1px solid #F1F5F9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 14,
              flexWrap: 'wrap',
            }}
          >
            <a
              href={`tel:${merchant.phone || '+91 4985 205882'}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '12px 28px',
                borderRadius: 12,
                background: '#6C63FF',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: 15,
                textDecoration: 'none',
                boxShadow: '0 6px 20px rgba(108, 99, 255, 0.3)',
                transition: 'all 0.15s',
                minWidth: 160,
              }}
              onMouseOver={(e) => (e.currentTarget.style.background = '#5A52D5')}
              onMouseOut={(e) => (e.currentTarget.style.background = '#6C63FF')}
            >
              <HiOutlinePhone size={18} /> Call Merchant
            </a>

            <button
              onClick={handleOpenMaps}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '12px 28px',
                borderRadius: 12,
                background: '#0F172A',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: 15,
                border: 'none',
                cursor: 'pointer',
                transition: 'all 0.15s',
                minWidth: 160,
              }}
              onMouseOver={(e) => (e.currentTarget.style.background = '#1E293B')}
              onMouseOut={(e) => (e.currentTarget.style.background = '#0F172A')}
            >
              <HiOutlineLocationMarker size={18} /> Google Maps
            </button>

            <button
              onClick={handleBack}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '12px 28px',
                borderRadius: 12,
                background: '#EDE9FE',
                color: '#4F46E5',
                fontWeight: 700,
                fontSize: 15,
                border: 'none',
                cursor: 'pointer',
                transition: 'all 0.15s',
                minWidth: 120,
              }}
              onMouseOver={(e) => (e.currentTarget.style.background = '#DDD6FE')}
              onMouseOut={(e) => (e.currentTarget.style.background = '#EDE9FE')}
            >
              Close
            </button>
          </div>
        </div>
      </motion.div>

      {/* ── FULLSCREEN LIGHTBOX OVERLAY ── */}
      {lightboxIndex !== null && (
        <div
          onClick={() => setLightboxIndex(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.94)',
            backdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
          }}
        >
          {/* Close button */}
          <button
            onClick={() => setLightboxIndex(null)}
            style={{
              position: 'absolute',
              top: 24,
              right: 24,
              width: 44,
              height: 44,
              borderRadius: '50%',
              background: 'rgba(255,255,255,0.15)',
              color: '#FFFFFF',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 22,
              zIndex: 10000,
            }}
          >
            <HiX />
          </button>

          {/* Photo Counter */}
          <div
            style={{
              position: 'absolute',
              top: 28,
              left: 28,
              color: '#FFFFFF',
              fontSize: 14,
              fontWeight: 700,
              background: 'rgba(255,255,255,0.15)',
              padding: '6px 16px',
              borderRadius: 20,
            }}
          >
            Photo {lightboxIndex + 1} of {photos.length}
          </div>

          {/* Previous Button */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIndex((prev) => (prev === 0 ? photos.length - 1 : prev - 1));
            }}
            style={{
              position: 'absolute',
              left: 24,
              width: 48,
              height: 48,
              borderRadius: '50%',
              background: 'rgba(255,255,255,0.2)',
              color: '#FFFFFF',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 26,
              zIndex: 10000,
            }}
          >
            <HiChevronLeft />
          </button>

          {/* Main Image */}
          <img
            onClick={(e) => e.stopPropagation()}
            src={photos[lightboxIndex]}
            alt={`Photo ${lightboxIndex + 1}`}
            style={{
              maxWidth: '90vw',
              maxHeight: '82vh',
              borderRadius: 16,
              objectFit: 'contain',
              boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
            }}
          />

          {/* Next Button */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIndex((prev) => (prev === photos.length - 1 ? 0 : prev + 1));
            }}
            style={{
              position: 'absolute',
              right: 24,
              width: 48,
              height: 48,
              borderRadius: '50%',
              background: 'rgba(255,255,255,0.2)',
              color: '#FFFFFF',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 26,
              zIndex: 10000,
            }}
          >
            <HiChevronRight />
          </button>
        </div>
      )}

      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
