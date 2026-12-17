import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  HiChevronLeft,
  HiCheckCircle,
  HiOutlineTruck,
  HiLocationMarker,
  HiStar,
  HiExclamationCircle,
  HiExternalLink,
  HiOutlineCreditCard,
  HiOutlineShoppingBag,
  HiOutlineRefresh,
  HiChatAlt2,
  HiPhotograph,
} from 'react-icons/hi';
import { FaWhatsapp } from 'react-icons/fa';
import {
  getBuyerOrderById,
  cancelBuyerOrder,
  fetchPublicProducts,
  getSavedDeliveryAddress,
  submitOrderReview,
  getMarketplaceOrderTracking,
  createReturnRequest,
  fetchMyReturns,
  fetchReturnTracking,
  uploadReturnProofMedia,
  fetchOrderMessages,
  sendOrderMessage,
  uploadOrderChatMedia,
  fetchOrderUnreadCounts,
  formatMediaUrl,
} from '../api/productApi';
import ProductCard from '../components/market/ProductCard';
import '../components/market/market-web.css';

const TRACKING_STEPS = [
  { key: 'PLACED', label: 'Order placed', offsetDays: 0 },
  { key: 'CONFIRMED', label: 'Seller confirmed', offsetDays: 1 },
  { key: 'SHIPPED', label: 'Shipped', offsetDays: 2 },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for delivery', offsetDays: 3 },
  { key: 'DELIVERED', label: 'Delivered', offsetDays: 4 },
];

const STEP_DESCRIPTIONS = {
  PLACED: 'Order placed & awaiting seller confirmation',
  ORDERED: 'Order placed & awaiting seller confirmation',
  CONFIRMED: 'Order confirmed & being packed by seller',
  SHIPPED: 'Package packed & dispatched with courier partner',
  OUT_FOR_DELIVERY: 'Package arrived at local delivery hub',
  DELIVERED: 'Package handed over to customer',
};

export default function OrderTrackingPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [recommendedProducts, setRecommendedProducts] = useState([]);
  const [deliveryAddress, setDeliveryAddress] = useState(null);

  // Review State
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');

  // Live Tracking & Return State
  const [refreshingTracking, setRefreshingTracking] = useState(false);
  const [returnData, setReturnData] = useState(null);
  const [returnLoading, setReturnLoading] = useState(false);
  const [showReturnForm, setShowReturnForm] = useState(false);
  const [returnReason, setReturnReason] = useState('PRODUCT_DAMAGED');
  const [returnNotes, setReturnNotes] = useState('');
  const [returnProofMedia, setReturnProofMedia] = useState([]);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [proofUploadError, setProofUploadError] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  // Customer <-> Seller Order Chat (Help / Grievance)
  const [showOrderChat, setShowOrderChat] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMedia, setChatMedia] = useState([]);
  const [chatUploading, setChatUploading] = useState(false);
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [orderUnreadCount, setOrderUnreadCount] = useState(0);

  useEffect(() => {
    const oid = order?.id || id;
    if (!oid) return;
    let cancelled = false;
    const checkUnread = async () => {
      const res = await fetchOrderUnreadCounts().catch(() => ({ counts: {} }));
      if (!cancelled) {
        setOrderUnreadCount(Number(res?.counts?.[String(oid)] || 0));
      }
    };
    checkUnread();
    const timer = setInterval(checkUnread, 12000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [order?.id, id]);

  useEffect(() => {
    if (!showOrderChat) return;
    const oid = order?.id || id;
    if (!oid) return;
    const timer = setInterval(async () => {
      const msgs = await fetchOrderMessages(oid).catch(() => null);
      if (Array.isArray(msgs)) {
        setChatMessages(msgs);
        setOrderUnreadCount(0);
      }
    }, 6000);
    return () => clearInterval(timer);
  }, [showOrderChat, order?.id, id]);

  const openOrderChatModal = async () => {
    setShowOrderChat(true);
    setChatError('');
    setChatLoading(true);
    try {
      const msgs = await fetchOrderMessages(order?.id || id);
      setChatMessages(Array.isArray(msgs) ? msgs : []);
      setOrderUnreadCount(0);
    } catch {
      setChatMessages([]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleChatMediaSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setChatUploading(true);
    setChatError('');
    try {
      const uploaded = await Promise.all(
        files.map((file) => uploadOrderChatMedia(order?.id || id, file))
      );
      setChatMedia((prev) => [
        ...prev,
        ...uploaded.map((u) => ({ url: u.url, media_type: u.media_type || 'IMAGE' })),
      ]);
    } catch (err) {
      setChatError(err?.message || 'Failed to upload image/video');
    } finally {
      setChatUploading(false);
    }
  };

  const handleSendOrderChat = async (e) => {
    e.preventDefault();
    const txt = chatInput.trim();
    if (!txt && chatMedia.length === 0) return;
    setChatSending(true);
    setChatError('');
    try {
      const created = await sendOrderMessage(order?.id || id, txt, chatMedia);
      setChatMessages((prev) => [...prev, created]);
      setChatInput('');
      setChatMedia([]);
    } catch (err) {
      setChatError(err?.message || 'Failed to send message');
    } finally {
      setChatSending(false);
    }
  };
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [ord, addr, recs, myReturns] = await Promise.all([
        getBuyerOrderById(id),
        getSavedDeliveryAddress(),
        fetchPublicProducts({ limit: 10 }),
        fetchMyReturns().catch(() => []),
      ]);
      setOrder(ord);
      setDeliveryAddress(addr);
      setRecommendedProducts(recs || []);

      const matchedRet = (myReturns || []).find(
        (r) => String(r.order_id) === String(ord?.id || id)
      );
      if (matchedRet) {
        setReturnData(matchedRet);
        fetchReturnTracking(matchedRet.id, true)
          .then((fresh) => {
            if (fresh) setReturnData(fresh);
          })
          .catch(() => {});
      } else {
        setReturnData(null);
      }
    } catch (err) {
      console.warn('Failed to load order details:', err);
    } finally {
      setLoading(false);
    }
  };

  const refreshLiveTracking = async () => {
    if (!id) return;
    setRefreshingTracking(true);
    try {
      const tracking = await getMarketplaceOrderTracking(id);
      if (tracking) {
        setOrder((prev) => ({
          ...(prev || {}),
          status: tracking.status || prev?.status,
          delivery_status: tracking.delivery_status || tracking.status || prev?.delivery_status,
          is_cancelled: Boolean(
            tracking.is_cancelled ??
              prev?.is_cancelled ??
              String(tracking.status || '').toUpperCase() === 'CANCELLED'
          ),
          cancellation_reason: tracking.cancellation_reason || prev?.cancellation_reason,
          cancelled_at: tracking.cancelled_at || prev?.cancelled_at,
          estimated_delivery_date:
            tracking.estimated_delivery_date || tracking.estimated_delivery_at || prev?.estimated_delivery_date,
          courier_partner: tracking.courier_partner || prev?.courier_partner,
          tracking_number: tracking.tracking_number || prev?.tracking_number,
          tracking_url: tracking.tracking_url || prev?.tracking_url,
          delivery_steps: tracking.delivery_steps || prev?.delivery_steps,
          courier_events: tracking.courier_events || tracking.events || prev?.courier_events,
          tracking_id: tracking.tracking_id || prev?.tracking_id,
          tracking_status: tracking.tracking_status || prev?.tracking_status,
          current_location: tracking.current_location || prev?.current_location,
          last_updated: tracking.last_updated || prev?.last_updated,
          tracking_history: tracking.tracking_history || prev?.tracking_history,
        }));
      }
    } catch (_) {
    } finally {
      setRefreshingTracking(false);
    }
  };

  const refreshLiveReturnTracking = async () => {
    if (!returnData?.id) return;
    setReturnLoading(true);
    try {
      const fresh = await fetchReturnTracking(returnData.id, true);
      if (fresh) setReturnData(fresh);
    } catch (err) {
      alert(err?.message || 'Failed to refresh return tracking');
    } finally {
      setReturnLoading(false);
    }
  };

  const handleReturnProofUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setProofUploadError('');
    setUploadingProof(true);
    try {
      for (const file of files) {
        const isVideo = String(file.type || '').startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(file.name || '');
        const maxBytes = isVideo ? 50 * 1024 * 1024 : 5 * 1024 * 1024;
        if (file.size > maxBytes) {
          throw new Error(`${file.name} exceeds ${isVideo ? '50 MB video' : '5 MB photo'} limit.`);
        }
        const uploaded = await uploadReturnProofMedia(file);
        if (uploaded?.url) {
          const localPreviewUrl = typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(file) : '';
          setReturnProofMedia((prev) => [
            ...prev,
            {
              ...uploaded,
              media_type: isVideo ? 'video' : uploaded.media_type,
              name: file.name,
              localPreviewUrl,
            },
          ]);
        }
      }
    } catch (err) {
      setProofUploadError(err?.message || 'Failed to upload proof file');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitReturn = async (e) => {
    e.preventDefault();
    if (!order?.id) return;
    setSubmittingReturn(true);
    try {
      const proofUrls = returnProofMedia.map((m) => m.url).filter(Boolean);
      const created = await createReturnRequest({
        order_id: order.id,
        quantity: Number(order.quantity || 1),
        return_reason: returnReason,
        description: returnNotes,
        return_type: 'MANUAL_PICKUP',
        proof_media_urls: proofUrls,
        image_urls: returnProofMedia.filter((m) => m.media_type !== 'video').map((m) => m.url),
      });
      setReturnData(created);
      setShowReturnForm(false);
      setReturnNotes('');
      setReturnProofMedia([]);
      setProofUploadError('');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('logo-seller-orders-changed', { detail: { orderId: order.id } }));
      }
      alert('Return request submitted successfully! Seller will confirm pickup soon.');
    } catch (err) {
      alert(err?.message || 'Failed to submit return request');
    } finally {
      setSubmittingReturn(false);
    }
  };

  useEffect(() => {
    if (id) loadData();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const onOrderSync = () => loadData();
    window.addEventListener('logo-buyer-orders-changed', onOrderSync);
    const timer = setInterval(refreshLiveTracking, 30000);
    return () => {
      window.removeEventListener('logo-buyer-orders-changed', onOrderSync);
      clearInterval(timer);
    };
  }, [id]);

  const handleCancelOrder = async () => {
    const reason = window.prompt(
      'Are you sure you want to cancel this order? Please enter a reason:',
      'Changed my mind'
    );
    if (!reason) return;

    setCancelling(true);
    try {
      await cancelBuyerOrder(id, reason);
      const updated = await getBuyerOrderById(id);
      setOrder(updated);
      alert('Order cancelled successfully.');
    } catch (err) {
      alert(err?.message || 'Failed to cancel order');
    } finally {
      setCancelling(false);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewTitle.trim() && !reviewComment.trim()) return;

    setSubmittingReview(true);
    try {
      await submitOrderReview(id, {
        rating: reviewRating,
        title: reviewTitle,
        comment: reviewComment,
      });
      setReviewSubmitted(true);
      alert('Review submitted successfully! Thank you.');
    } catch (err) {
      alert(err?.message || 'Failed to submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  const formatDateWithOffset = (isoDate, offsetDays) => {
    const base = isoDate ? new Date(isoDate) : new Date();
    const d = new Date(base.getTime() + offsetDays * 86400000);
    return d.toLocaleDateString('en-IN', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  };

  if (loading) {
    return (
      <div className="mkt-page-wrapper" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '80vh' }}>
        <div style={{ width: '44px', height: '44px', border: '3px solid rgba(37, 99, 235, 0.2)', borderTopColor: '#2563eb', borderRadius: '50%', animation: 'spin 0.8s linear infinite', marginBottom: '14px' }} />
        <p style={{ fontSize: '14px', fontWeight: 700, color: '#64748b' }}>Loading live tracking details...</p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mkt-page-wrapper" style={{ textAlign: 'center', padding: '100px 20px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 800, margin: '0 0 8px', color: '#0f172a' }}>Order Not Found</h2>
        <p style={{ fontSize: '13px', color: '#64748b', maxWidth: '360px', margin: '0 auto 20px' }}>
          We could not find order details for #{id}.
        </p>
        <button
          type="button"
          onClick={() => navigate('/market')}
          style={{ padding: '10px 24px', fontSize: '13px', fontWeight: 800, color: '#fff', background: '#2563eb', border: 'none', borderRadius: '10px', cursor: 'pointer' }}
        >
          Back to Marketplace
        </button>
      </div>
    );
  }

  const rawStatus = (order.delivery_status || order.status || 'PLACED').toUpperCase();
  const statusMap = {
    ORDERED: 'PLACED',
    NEW: 'PLACED',
    PENDING: 'PLACED',
    PACKED: 'CONFIRMED',
    CONTACTED: 'CONFIRMED',
    IN_TRANSIT: 'SHIPPED',
    PICKED_UP: 'SHIPPED',
  };
  const status = statusMap[rawStatus] || rawStatus;
  const isCancelled = order.is_cancelled || status === 'CANCELLED';
  const isDelivered = status === 'DELIVERED';
  const isDispatched =
    Boolean((order.tracking_number && String(order.tracking_number).trim()) || (order.courier_partner && String(order.courier_partner).trim())) ||
    ['SHIPPED', 'IN_TRANSIT', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(rawStatus);
  const canCancelOrder = !isCancelled && !isDispatched;

  const stepKeys = ['PLACED', 'CONFIRMED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'];
  let currentStepIdx = stepKeys.indexOf(status);
  if (currentStepIdx < 0) currentStepIdx = 0;

  const placedDateStr = order.placed_at || order.created_at
    ? new Date(order.placed_at || order.created_at).toLocaleDateString('en-IN', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Recent';

  const unitPrice =
    Number(order.unit_price) ||
    Number(order.price) ||
    (order.quantity && (Number(order.total_price) || Number(order.total_amount))
      ? (Number(order.total_price) || Number(order.total_amount)) / Number(order.quantity)
      : 0);

  const totalAmount =
    Number(order.total_price) ||
    Number(order.total_amount) ||
    Number(order.amount_paid) ||
    unitPrice * Number(order.quantity || 1) ||
    0;

  const paymentMethodLabel =
    String(order.payment_method || '').toUpperCase() === 'RAZORPAY' ||
    String(order.payment_method || '').toLowerCase() === 'online'
      ? 'Online (Razorpay)'
      : 'Cash on Delivery (COD)';

  return (
    <div className="mkt-page-wrapper">
      {/* ── Top Header ── */}
      <header className="mkt-navbar">
        <div className="mkt-container">
          <div className="mkt-navbar-inner">
            <div className="mkt-nav-left">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="mkt-nav-back-btn"
                title="Back"
              >
                <HiChevronLeft size={20} />
              </button>
              <div>
                <h1 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#0f172a' }}>
                  Order #{order.order_code || id}
                </h1>
                <p style={{ margin: 0, fontSize: '11px', color: '#64748b' }}>Placed on {placedDateStr}</p>
              </div>
            </div>

            <span
              style={{
                fontSize: '11px',
                fontWeight: 900,
                padding: '5px 12px',
                borderRadius: '9999px',
                textTransform: 'uppercase',
                background: returnData ? '#f5f3ff' : isCancelled ? '#fee2e2' : isDelivered ? '#d1fae5' : '#dbeafe',
                color: returnData ? '#6d28d9' : isCancelled ? '#dc2626' : isDelivered ? '#059669' : '#2563eb',
                letterSpacing: '0.04em',
              }}
            >
              {returnData
                ? `RETURN: ${String(returnData.return_status || returnData.status || 'REQUESTED').replace(/_/g, ' ')}`
                : status}
            </span>
          </div>
        </div>
      </header>

      {/* ── Main Tracking Body (2-Column Responsive Layout) ── */}
      <main className="mkt-checkout-wrap">
        <div className="mkt-checkout-grid">
          {/* ── LEFT COLUMN: Stepper + Item Info + Customer Reviews ── */}
          <div className="mkt-checkout-main">
            {/* If Cancelled Alert */}
            {isCancelled && (
              <div style={{ padding: '16px 20px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '16px', marginBottom: '20px' }}>
                <div style={{ fontSize: '13px', fontWeight: 900, color: '#dc2626', textTransform: 'uppercase', marginBottom: '6px' }}>
                  Order Cancelled
                </div>
                <p style={{ margin: '0 0 10px', fontSize: '12.5px', color: '#991b1b', lineHeight: 1.5 }}>
                  Reason: {order.cancellation_reason || 'Cancelled by buyer'}
                </p>
                <div style={{ padding: '10px 14px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '8px', fontSize: '12px', color: '#065f46', fontWeight: 600 }}>
                  If paid online, refund is processed directly to your source account within 24–48 hours.
                </div>
              </div>
            )}

            {/* Live Tracking Timeline Stepper (also shows Cancelled step when cancelled) */}
              <div className="mkt-checkout-card">
                <div className="mkt-checkout-card-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <h3 className="mkt-checkout-card-title">
                    <HiOutlineTruck size={18} color={isCancelled ? '#dc2626' : '#2563eb'} />
                    <span>Live Delivery Tracking</span>
                  </h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {isCancelled ? (
                      <span style={{ fontSize: '12px', color: '#dc2626', fontWeight: 800 }}>
                        Cancelled
                      </span>
                    ) : (
                      <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>
                        Est. Delivery:{' '}
                        <strong style={{ color: '#2563eb' }}>
                          {order.estimated_delivery_date
                            ? new Date(order.estimated_delivery_date).toLocaleDateString('en-IN', {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                              })
                            : formatDateWithOffset(order.placed_at || order.created_at, 4)}
                        </strong>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={refreshLiveTracking}
                      disabled={refreshingTracking}
                      title="Refresh live tracking"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '4px 9px',
                        borderRadius: 8,
                        border: '1px solid #cbd5e1',
                        background: '#f8fafc',
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: '#334155',
                        cursor: 'pointer',
                      }}
                    >
                      <HiOutlineRefresh size={13} />
                      <span>{refreshingTracking ? 'Syncing...' : 'Refresh'}</span>
                    </button>
                  </div>
                </div>

                {(order.current_location || order.tracking_status) && (
                  <div
                    style={{
                      marginBottom: 12,
                      padding: '8px 12px',
                      background: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      borderRadius: 10,
                      fontSize: 12,
                      color: '#1e40af',
                      display: 'flex',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <span>
                      <strong>Status:</strong> {order.tracking_status || status}
                    </span>
                    {order.current_location && (
                      <span>
                        <strong>Location:</strong> {order.current_location}
                      </span>
                    )}
                  </div>
                )}

                {/* Stepper Steps */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '26px', padding: '16px 0 16px 28px', position: 'relative' }}>
                  {(() => {
                    const baseSteps =
                      Array.isArray(order.delivery_steps) && order.delivery_steps.length > 0
                        ? order.delivery_steps
                        : TRACKING_STEPS;
                    const displaySteps =
                      isCancelled && !baseSteps.some((s) => String(s.key || '').toUpperCase() === 'CANCELLED')
                        ? [
                            ...baseSteps.slice(0, Math.max(1, currentStepIdx + 1)),
                            {
                              key: 'CANCELLED',
                              label: 'Cancelled',
                              done: true,
                              current: true,
                              at: order.cancelled_at || new Date().toISOString(),
                            },
                          ]
                        : baseSteps;
                    return displaySteps;
                  })().map((st, idx, arr) => {
                    const stepKey = String(st.key || '').toUpperCase();
                    const isCancelStep = stepKey === 'CANCELLED';
                    const isDone =
                      typeof st.done === 'boolean'
                        ? st.done
                        : typeof st.completed === 'boolean'
                        ? st.completed
                        : currentStepIdx > idx;
                    const isCurrent =
                      typeof st.current === 'boolean' ? st.current : currentStepIdx === idx;
                    const isPassed = isDone || isCurrent;
                    const rawAt = st.at || st.timestamp;
                    const stepTimeLabel = rawAt
                      ? new Date(rawAt).toLocaleDateString('en-IN', {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                        })
                      : isCurrent
                      ? isCancelStep
                        ? 'Cancelled'
                        : 'In Progress'
                      : isDone
                      ? formatDateWithOffset(order.placed_at || order.created_at, st.offsetDays ?? idx)
                      : 'Pending';

                    return (
                      <div key={st.key || idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '16px', position: 'relative' }}>
                        {/* Connecting Line */}
                        {idx < arr.length - 1 && (
                          <div
                            style={{
                              position: 'absolute',
                              left: '-17px',
                              top: '22px',
                              bottom: '-28px',
                              width: '2px',
                              background:
                                String(arr[idx + 1]?.key || '').toUpperCase() === 'CANCELLED'
                                  ? '#fca5a5'
                                  : isDone && !isCurrent
                                  ? '#2563eb'
                                  : '#e2e8f0',
                            }}
                          />
                        )}

                        {/* Circle Indicator */}
                        <div
                          style={{
                            position: 'absolute',
                            left: '-26px',
                            top: '0',
                            width: '22px',
                            height: '22px',
                            borderRadius: '50%',
                            background: isCancelStep ? '#dc2626' : isPassed ? '#2563eb' : '#ffffff',
                            color: isCancelStep || isPassed ? '#ffffff' : '#94a3b8',
                            border: isCancelStep || isPassed ? 'none' : '2px solid #cbd5e1',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '11px',
                            fontWeight: 900,
                            boxShadow: isCancelStep
                              ? '0 0 0 4px #fee2e2'
                              : isCurrent
                              ? '0 0 0 4px #dbeafe'
                              : 'none',
                            zIndex: 2,
                          }}
                        >
                          {isCancelStep ? '✕' : isPassed ? '✓' : idx + 1}
                        </div>

                        <div>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
                            <h4
                              style={{
                                margin: 0,
                                fontSize: '13.5px',
                                fontWeight: 800,
                                color: isCancelStep
                                  ? '#dc2626'
                                  : isCurrent
                                  ? '#2563eb'
                                  : isPassed
                                  ? '#0f172a'
                                  : '#94a3b8',
                              }}
                            >
                              {st.label}
                            </h4>
                            <span style={{ fontSize: '11.5px', color: isCancelStep ? '#dc2626' : '#94a3b8', fontWeight: 600 }}>
                              {stepTimeLabel}
                            </span>
                          </div>
                          <p style={{ margin: '4px 0 0', fontSize: '12px', color: isCancelStep ? '#991b1b' : '#64748b', lineHeight: 1.4 }}>
                            {isCancelStep
                              ? order.cancellation_reason
                                ? `Cancelled: ${order.cancellation_reason}`
                                : 'Order cancelled by buyer'
                              : st.description || STEP_DESCRIPTIONS[stepKey] || ''}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Live Courier / Shipment History Events */}
                {((Array.isArray(order.tracking_history) && order.tracking_history.length > 0) ||
                  (Array.isArray(order.courier_events) && order.courier_events.length > 0)) && (
                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#334155', marginBottom: 8 }}>
                      Shipment Tracking Updates
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {(order.tracking_history?.length ? order.tracking_history : order.courier_events).map((ev, i) => (
                        <div
                          key={i}
                          style={{
                            fontSize: 12,
                            color: '#475569',
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 10,
                            background: '#f8fafc',
                            padding: '6px 10px',
                            borderRadius: 8,
                          }}
                        >
                          <span>
                            <strong>{ev.status || ev.event || 'Update'}</strong>
                            {ev.location ? ` (${ev.location})` : ''}
                            {ev.note || ev.description ? ` — ${ev.note || ev.description}` : ''}
                          </span>
                          {(ev.timestamp || ev.at) && (
                            <span style={{ fontSize: 11, color: '#94a3b8', whiteSpace: 'nowrap' }}>
                              {new Date(ev.timestamp || ev.at).toLocaleString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

            {/* Return & Live Return Tracking Card (for Delivered Orders) */}
            {(isDelivered || returnData) && (
              <div className="mkt-checkout-card">
                <div className="mkt-checkout-card-header">
                  <h3 className="mkt-checkout-card-title">
                    <HiOutlineRefresh size={18} color="#7c3aed" />
                    <span>{returnData ? 'Live Return Tracking' : 'Returns & Refunds'}</span>
                  </h3>
                  {returnData && (
                    <button
                      type="button"
                      onClick={refreshLiveReturnTracking}
                      disabled={returnLoading}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 8,
                        border: '1px solid #ddd6fe',
                        background: '#f5f3ff',
                        color: '#6d28d9',
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {returnLoading ? 'Refreshing...' : 'Refresh Return Status'}
                    </button>
                  )}
                </div>

                {returnData ? (
                  <div style={{ fontSize: 13 }}>
                    {(() => {
                      const retStatus = String(returnData.return_status || returnData.status || 'REQUESTED').toUpperCase();
                      const retSteps = [
                        { key: 'REQUESTED', label: 'Return Requested', desc: '7-day return request submitted by buyer' },
                        { key: 'APPROVED', label: 'Seller Confirmed', desc: 'Seller confirmed return request' },
                        { key: 'PICKUP_SCHEDULED', label: 'Pickup Scheduled', desc: 'Courier pickup scheduled from buyer address' },
                        { key: 'RETURN_SHIPPED', label: 'Return In Transit', desc: 'Parcel returning back to seller' },
                        { key: 'COMPLETED', label: 'Returned & Completed', desc: 'Received by seller & refund processed' },
                      ];
                      const statusOrder = {
                        REQUESTED: 0,
                        UNDER_REVIEW: 0,
                        APPROVED: 1,
                        PICKUP_SCHEDULED: 2,
                        PICKUP_COMPLETED: 3,
                        RETURN_SHIPPED: 3,
                        RECEIVED: 4,
                        INSPECTED: 4,
                        REFUND_PROCESSING: 4,
                        REFUNDED: 4,
                        COMPLETED: 4,
                      };
                      const activeRetIdx = retStatus === 'REJECTED' ? -1 : (statusOrder[retStatus] ?? 0);
                      const historyList = Array.isArray(returnData.history) && returnData.history.length > 0
                        ? returnData.history
                        : Array.isArray(returnData.tracking_history)
                        ? returnData.tracking_history
                        : [];

                      return (
                        <>
                          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                            <span>
                              <strong>Return #{returnData.return_number || returnData.id}:</strong>{' '}
                              <span style={{ color: retStatus === 'REJECTED' ? '#dc2626' : '#6d28d9', fontWeight: 800 }}>
                                {retStatus.replace(/_/g, ' ')}
                              </span>
                            </span>
                            {(returnData.awb_number || returnData.tracking_id) && (
                              <span>
                                <strong>AWB / Tracking ID:</strong> {returnData.awb_number || returnData.tracking_id}
                              </span>
                            )}
                          </div>

                          {/* Customer Return Route Map / Stepper (Below Delivered) */}
                          {retStatus !== 'REJECTED' && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 18, padding: '8px 0 8px 26px', position: 'relative', marginBottom: 12 }}>
                              {retSteps.map((rs, rIdx) => {
                                const passed = activeRetIdx >= rIdx;
                                const isCurr = activeRetIdx === rIdx;
                                return (
                                  <div key={rs.key} style={{ position: 'relative', display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                                    {rIdx < retSteps.length - 1 && (
                                      <div
                                        style={{
                                          position: 'absolute',
                                          left: -17,
                                          top: 20,
                                          bottom: -20,
                                          width: 2,
                                          background: activeRetIdx > rIdx ? '#7c3aed' : '#e2e8f0',
                                        }}
                                      />
                                    )}
                                    <div
                                      style={{
                                        position: 'absolute',
                                        left: -25,
                                        top: 0,
                                        width: 18,
                                        height: 18,
                                        borderRadius: '50%',
                                        background: passed ? '#7c3aed' : '#fff',
                                        color: passed ? '#fff' : '#94a3b8',
                                        border: passed ? 'none' : '2px solid #cbd5e1',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: 10,
                                        fontWeight: 900,
                                        boxShadow: isCurr ? '0 0 0 4px #ede9fe' : 'none',
                                      }}
                                    >
                                      {passed ? '✓' : rIdx + 1}
                                    </div>
                                    <div>
                                      <div style={{ fontSize: 12.5, fontWeight: 800, color: isCurr ? '#6d28d9' : passed ? '#0f172a' : '#94a3b8' }}>
                                        {rs.label}
                                      </div>
                                      <div style={{ fontSize: 11.5, color: '#64748b' }}>{rs.desc}</div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {(() => {
                            const proofItems = [];
                            (Array.isArray(returnData.items) ? returnData.items : []).forEach((it) => {
                              (Array.isArray(it.proof_media) ? it.proof_media : []).forEach((pm) => {
                                if (pm?.url) proofItems.push(pm);
                              });
                              (Array.isArray(it.image_urls) ? it.image_urls : []).forEach((u) => {
                                if (u && !proofItems.some((p) => p.url === u)) {
                                  proofItems.push({ url: u, media_type: /\.(mp4|mov|m4v|webm)$/i.test(u) ? 'video' : 'image' });
                                }
                              });
                            });
                            if (proofItems.length === 0) return null;
                            return (
                              <div style={{ marginBottom: 12 }}>
                                <div style={{ fontSize: 11.5, fontWeight: 700, color: '#475569', marginBottom: 6 }}>
                                  Uploaded Proof (Photos &amp; Videos):
                                </div>
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                  {proofItems.map((pm, idx) => {
                                    const fullUrl = formatMediaUrl(pm.url);
                                    const isVid = String(pm.media_type || '').toLowerCase() === 'video' || /\.(mp4|mov|m4v|webm)(\?|$)/i.test(pm.url || '');
                                    return isVid ? (
                                      <video
                                        key={idx}
                                        src={fullUrl}
                                        controls
                                        playsInline
                                        preload="metadata"
                                        style={{ width: 150, height: 96, borderRadius: 8, background: '#0f172a', border: '1px solid #cbd5e1', objectFit: 'cover' }}
                                      />
                                    ) : (
                                      <a key={idx} href={fullUrl} target="_blank" rel="noreferrer">
                                        <img
                                          src={fullUrl}
                                          alt={`Return proof ${idx + 1}`}
                                          style={{ width: 72, height: 72, borderRadius: 8, objectFit: 'cover', border: '1px solid #cbd5e1' }}
                                        />
                                      </a>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })()}

                          {historyList.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                              {historyList.map((h, i) => (
                                <div
                                  key={i}
                                  style={{
                                    fontSize: 12,
                                    background: '#faf5ff',
                                    border: '1px solid #ede9fe',
                                    padding: '6px 10px',
                                    borderRadius: 8,
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                  }}
                                >
                                  <span>
                                    <strong>{String(h.status || 'Update').replace(/_/g, ' ')}</strong>
                                    {h.location ? ` (${h.location})` : ''}
                                    {h.remarks || h.description || h.note ? ` — ${h.remarks || h.description || h.note}` : ''}
                                  </span>
                                  {(h.created_at || h.timestamp) && (
                                    <span style={{ fontSize: 11, color: '#94a3b8' }}>
                                      {new Date(h.created_at || h.timestamp).toLocaleString('en-IN', {
                                        day: '2-digit',
                                        month: 'short',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                ) : !showReturnForm ? (
                  (() => {
                    const retDays = order?.return_days !== undefined && order?.return_days !== null ? Number(order.return_days) : 7;
                    if (retDays <= 0) {
                      return (
                        <p style={{ margin: 0, fontSize: 12.5, color: '#64748b' }}>
                          Returns are not enabled by the seller for this product.
                        </p>
                      );
                    }
                    const deliveredRef = order.delivered_at || order.updated_at || order.placed_at || order.created_at;
                    const daysSinceDelivery = deliveredRef
                      ? (Date.now() - new Date(deliveredRef).getTime()) / 86400000
                      : 0;
                    const withinWindow = daysSinceDelivery <= retDays;
                    return (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                        <p style={{ margin: 0, fontSize: 12.5, color: '#64748b' }}>
                          {withinWindow
                            ? `${retDays}-Day Return Policy: Not satisfied? Request a return pickup within ${retDays} days of delivery.`
                            : `${retDays}-day return window for this delivered order has closed.`}
                        </p>
                        {withinWindow && (
                          <button
                            type="button"
                            onClick={() => setShowReturnForm(true)}
                            style={{
                              padding: '8px 14px',
                              borderRadius: 8,
                              border: '1px solid #7c3aed',
                              background: '#f5f3ff',
                              color: '#6d28d9',
                              fontSize: 12.5,
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Request Return ({retDays} Days)
                          </button>
                        )}
                      </div>
                    );
                  })()
                ) : (
                  <form onSubmit={handleSubmitReturn} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <select
                      value={returnReason}
                      onChange={(e) => setReturnReason(e.target.value)}
                      style={{ padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                    >
                      <option value="PRODUCT_DAMAGED">Defective or damaged item</option>
                      <option value="WRONG_PRODUCT">Wrong item delivered</option>
                      <option value="SIZE_OR_FIT">Size or fit issue</option>
                      <option value="NOT_AS_DESCRIBED">Not as described</option>
                      <option value="QUALITY_ISSUE">Quality issue / Do not want item</option>
                      <option value="MISSING_ACCESSORIES">Missing parts or accessories</option>
                    </select>
                    <textarea
                      rows={2}
                      placeholder="Additional details (optional)..."
                      value={returnNotes}
                      onChange={(e) => setReturnNotes(e.target.value)}
                      style={{ padding: 8, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                    />
                    <div style={{ background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 10, padding: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div>
                          <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a' }}>
                            Upload Damage Photo / Video Proof
                          </div>
                          <div style={{ fontSize: 11, color: '#64748b' }}>
                            JPG/PNG/WEBP (max 5 MB) · MP4/MOV/M4V/WEBM (max 50 MB)
                          </div>
                        </div>
                        <label
                          style={{
                            padding: '6px 12px',
                            borderRadius: 8,
                            background: '#ede9fe',
                            color: '#6d28d9',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: uploadingProof ? 'wait' : 'pointer',
                            border: '1px solid #ddd6fe',
                          }}
                        >
                          {uploadingProof ? 'Uploading...' : '+ Add Photo / Video'}
                          <input
                            type="file"
                            multiple
                            accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/x-m4v,video/webm"
                            onChange={handleReturnProofUpload}
                            disabled={uploadingProof}
                            style={{ display: 'none' }}
                          />
                        </label>
                      </div>
                      {proofUploadError && (
                        <div style={{ marginTop: 6, fontSize: 11.5, color: '#dc2626', fontWeight: 700 }}>
                          {proofUploadError}
                        </div>
                      )}
                      {returnProofMedia.length > 0 && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                          {returnProofMedia.map((pm, idx) => {
                            const previewSrc = pm.localPreviewUrl || formatMediaUrl(pm.url);
                            const isVid = String(pm.media_type || '').toLowerCase() === 'video' || /\.(mp4|mov|m4v|webm)(\?|$)/i.test(pm.url || pm.name || '');
                            return (
                              <div key={idx} style={{ position: 'relative' }}>
                                {isVid ? (
                                  <video
                                    src={previewSrc}
                                    controls
                                    playsInline
                                    preload="metadata"
                                    style={{ width: 120, height: 76, borderRadius: 8, objectFit: 'cover', background: '#0f172a', border: '1px solid #cbd5e1' }}
                                  />
                                ) : (
                                  <img
                                    src={previewSrc}
                                    alt={pm.name || `Proof ${idx + 1}`}
                                    style={{ width: 76, height: 76, borderRadius: 8, objectFit: 'cover', border: '1px solid #cbd5e1' }}
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={() => setReturnProofMedia((prev) => prev.filter((_, i) => i !== idx))}
                                  style={{
                                    position: 'absolute',
                                    top: -6,
                                    right: -6,
                                    width: 18,
                                    height: 18,
                                    borderRadius: '50%',
                                    border: 'none',
                                    background: '#dc2626',
                                    color: '#fff',
                                    fontSize: 11,
                                    fontWeight: 900,
                                    cursor: 'pointer',
                                  }}
                                  title="Remove"
                                >
                                  ×
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="submit"
                        disabled={submittingReturn}
                        style={{
                          padding: '8px 14px',
                          borderRadius: 8,
                          border: 'none',
                          background: '#6d28d9',
                          color: '#fff',
                          fontSize: 12.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {submittingReturn ? 'Submitting...' : 'Submit Return Request'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowReturnForm(false)}
                        style={{
                          padding: '8px 12px',
                          borderRadius: 8,
                          border: '1px solid #cbd5e1',
                          background: '#fff',
                          fontSize: 12.5,
                          cursor: 'pointer',
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* Ordered Product Card */}
            <div className="mkt-checkout-card">
              <div className="mkt-checkout-card-header">
                <h3 className="mkt-checkout-card-title">
                  <HiOutlineShoppingBag size={18} color="#2563eb" />
                  <span>Package Contents</span>
                </h3>
                <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>
                  Item #{order.product_id || 1}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                {formatMediaUrl(order.product_image) ? (
                  <img
                    src={formatMediaUrl(order.product_image)}
                    alt={order.product_name}
                    style={{ width: '84px', height: '84px', borderRadius: '12px', objectFit: 'cover', background: '#f8fafc', border: '1px solid #e2e8f0', flexShrink: 0 }}
                  />
                ) : (
                  <div style={{ width: '84px', height: '84px', borderRadius: '12px', background: '#f1f5f9', border: '1px solid #e2e8f0', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '11px', fontWeight: 700 }}>
                    No Image
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h4 style={{ margin: '0 0 6px', fontSize: '14.5px', fontWeight: 800, color: '#0f172a', lineHeight: 1.3 }}>
                    {order.product_name || 'Kerala Marketplace Item'}
                  </h4>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                    <span style={{ fontSize: '11.5px', background: '#f1f5f9', padding: '3px 8px', borderRadius: '6px', color: '#475569', fontWeight: 700 }}>
                      Size: <strong style={{ color: '#0f172a' }}>{order.selected_size || 'Standard'}</strong>
                    </span>
                    <span style={{ fontSize: '11.5px', background: '#f1f5f9', padding: '3px 8px', borderRadius: '6px', color: '#475569', fontWeight: 700 }}>
                      Qty: <strong style={{ color: '#0f172a' }}>{order.quantity || 1}</strong>
                    </span>
                    {unitPrice > 0 && (
                      <span style={{ fontSize: '11.5px', color: '#64748b' }}>
                        (₹{unitPrice.toLocaleString('en-IN')} each)
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '17px', fontWeight: 900, color: '#0f172a' }}>
                    ₹{totalAmount.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>

            {/* Customer Rating & Review Card */}
            {!isCancelled && (
              <div className="mkt-checkout-card">
                <div className="mkt-checkout-card-header">
                  <h3 className="mkt-checkout-card-title">
                    <HiStar size={18} color="#f59e0b" />
                    <span>Rate Your Experience</span>
                  </h3>
                  <span style={{ fontSize: '11.5px', color: '#64748b' }}>Verified Buyer</span>
                </div>

                {reviewSubmitted ? (
                  <div style={{ padding: '14px 16px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '10px', color: '#065f46', fontSize: '13px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <HiCheckCircle size={20} color="#059669" />
                    <span>Thank you! Your feedback has been recorded for this product.</span>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitReview} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div>
                      <label className="mkt-form-label">Overall Rating</label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setReviewRating(star)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px', fontSize: '24px', color: star <= reviewRating ? '#f59e0b' : '#cbd5e1', transition: 'color 0.15s ease' }}
                          >
                            ★
                          </button>
                        ))}
                        <span style={{ fontSize: '13px', fontWeight: 800, color: '#334155', marginLeft: '8px' }}>
                          {reviewRating} of 5 stars
                        </span>
                      </div>
                    </div>

                    <div className="mkt-form-group" style={{ margin: 0 }}>
                      <label className="mkt-form-label">Review Headline</label>
                      <input
                        type="text"
                        placeholder="e.g. Excellent quality, fast dispatch!"
                        value={reviewTitle}
                        onChange={(e) => setReviewTitle(e.target.value)}
                        className="mkt-form-input"
                      />
                    </div>

                    <div className="mkt-form-group" style={{ margin: 0 }}>
                      <label className="mkt-form-label">Detailed Comments</label>
                      <textarea
                        rows={3}
                        placeholder="Share your thoughts about product quality, freshness, and packaging..."
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        className="mkt-form-textarea"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submittingReview}
                      className="mkt-btn-buy-now"
                      style={{ alignSelf: 'flex-start', flex: 'unset', padding: '10px 24px', fontSize: '13px' }}
                    >
                      {submittingReview ? 'Submitting...' : 'Submit Review'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>

          {/* ── RIGHT COLUMN (Sidebar): Summary + Shipping Address + Seller Support + Courier ── */}
          <div className="mkt-checkout-sidebar">
            {/* Order Summary & Actions */}
            <div className="mkt-checkout-card">
              <div className="mkt-checkout-card-header">
                <h3 className="mkt-checkout-card-title">
                  <HiOutlineCreditCard size={18} color="#2563eb" />
                  <span>Order Summary</span>
                </h3>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12.5px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}>
                  <span>Order Reference</span>
                  <strong style={{ color: '#0f172a' }}>#{order.order_code || id}</strong>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}>
                  <span>Order Date</span>
                  <span style={{ color: '#0f172a', fontWeight: 600 }}>{placedDateStr}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}>
                  <span>Payment Mode</span>
                  <span style={{ color: '#0f172a', fontWeight: 700 }}>{paymentMethodLabel}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}>
                  <span>Payment Status</span>
                  <span
                    style={{
                      fontWeight: 800,
                      fontSize: '11px',
                      padding: '2px 8px',
                      borderRadius: '4px',
                      background: String(order.payment_status || '').toUpperCase() === 'PAID' ? '#dcfce7' : '#fef9c3',
                      color: String(order.payment_status || '').toUpperCase() === 'PAID' ? '#15803d' : '#854d0e',
                    }}
                  >
                    {String(order.payment_status || 'PENDING').toUpperCase()}
                  </span>
                </div>

                <div style={{ height: '1px', background: '#f1f5f9', margin: '4px 0' }} />

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a' }}>
                    {String(order.payment_status || '').toUpperCase() === 'PAID' ? 'Total Paid' : 'Total Payable'}
                  </span>
                  <span style={{ fontSize: '20px', fontWeight: 900, color: '#2563eb' }}>
                    ₹{totalAmount.toLocaleString('en-IN')}
                  </span>
                </div>

                {/* Cancel Button if eligible */}
                {canCancelOrder ? (
                  <button
                    type="button"
                    onClick={handleCancelOrder}
                    disabled={cancelling}
                    style={{
                      marginTop: '12px',
                      width: '100%',
                      padding: '10px 14px',
                      background: '#ffffff',
                      border: '1.5px solid #fecaca',
                      color: '#dc2626',
                      borderRadius: '10px',
                      fontSize: '12.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                    onMouseOver={(e) => (e.currentTarget.style.background = '#fef2f2')}
                    onMouseOut={(e) => (e.currentTarget.style.background = '#ffffff')}
                  >
                    {cancelling ? 'Cancelling...' : 'Cancel Order'}
                  </button>
                ) : !isCancelled && !isDelivered ? (
                  <div
                    style={{
                      marginTop: '12px',
                      padding: '10px 12px',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '10px',
                      fontSize: '11.5px',
                      color: '#64748b',
                      lineHeight: 1.45,
                    }}
                  >
                    Order has already been dispatched and cannot be cancelled. You can request a return once delivered.
                  </div>
                ) : null}
              </div>
            </div>

            {/* Courier Dispatch Card */}
            {order.courier_partner && (
              <div className="mkt-checkout-card">
                <div className="mkt-checkout-card-header">
                  <h3 className="mkt-checkout-card-title">
                    <HiOutlineTruck size={18} color="#2563eb" />
                    <span>Courier Partner</span>
                  </h3>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a' }}>
                    {order.courier_partner}
                  </div>
                  {order.tracking_number && (
                    <div style={{ fontSize: '12px', color: '#64748b' }}>
                      Waybill / AWB: <strong style={{ color: '#0f172a' }}>{order.tracking_number}</strong>
                    </div>
                  )}
                  {order.tracking_url && (
                    <a
                      href={order.tracking_url}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        marginTop: '4px',
                        padding: '8px 14px',
                        background: '#eff6ff',
                        color: '#2563eb',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: 800,
                        textDecoration: 'none',
                      }}
                    >
                      <span>Track on Carrier Website</span>
                      <HiExternalLink size={14} />
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Shipping Address Card */}
            <div className="mkt-checkout-card">
              <div className="mkt-checkout-card-header">
                <h3 className="mkt-checkout-card-title">
                  <HiLocationMarker size={18} color="#2563eb" />
                  <span>Delivery Address</span>
                </h3>
              </div>
              <div style={{ fontSize: '13px' }}>
                <p style={{ margin: '0 0 4px', fontWeight: 800, color: '#0f172a' }}>
                  {order.buyer_name || deliveryAddress?.name || 'Customer'}{' '}
                  <span style={{ color: '#64748b', fontWeight: 600 }}>({order.buyer_phone || deliveryAddress?.phone})</span>
                </p>
                <p style={{ margin: 0, color: '#475569', lineHeight: 1.5 }}>
                  {order.buyer_address || deliveryAddress?.address},{' '}
                  {order.buyer_city || order.buyer_district || deliveryAddress?.district}, Kerala -{' '}
                  {order.buyer_pincode || deliveryAddress?.pincode}
                </p>
              </div>
            </div>

            {/* Seller Contact & Support Card */}
            <div className="mkt-checkout-card">
              <div className="mkt-checkout-card-header">
                <h3 className="mkt-checkout-card-title">
                  <span>Merchant &amp; Seller</span>
                </h3>
              </div>
              <div>
                <h4 style={{ margin: '0 0 2px', fontSize: '14px', fontWeight: 800, color: '#0f172a' }}>
                  {order.seller_name || 'Verified Kerala Merchant'}
                </h4>
                <p style={{ margin: '0 0 12px', fontSize: '12px', color: '#64748b' }}>
                  Direct seller partner dispatching your item
                </p>

                {(order.seller_phone || order.seller_whatsapp) && (
                  <a
                    href={`https://wa.me/91${String(order.seller_whatsapp || order.seller_phone).replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Inquiring regarding order #${order.order_code || id} for "${order.product_name}".`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mkt-whatsapp-btn"
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    <FaWhatsapp size={16} />
                    <span>WhatsApp Seller</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={openOrderChatModal}
                  style={{
                    marginTop: 8,
                    width: '100%',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: '1px solid #bfdbfe',
                    background: '#eff6ff',
                    color: '#1d4ed8',
                    fontSize: 13.5,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  <HiChatAlt2 size={17} />
                  <span>Chat with Seller (Help / Grievance)</span>
                  {orderUnreadCount > 0 && (
                    <span style={{ background: '#dc2626', color: '#fff', fontSize: 11, fontWeight: 900, padding: '2px 7px', borderRadius: 999 }}>
                      {orderUnreadCount} new
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {showOrderChat && (
          <div
            onClick={() => setShowOrderChat(false)}
            style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ background: '#fff', borderRadius: 16, width: '100%', maxWidth: 480, height: 520, maxHeight: '88vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 50px rgba(0,0,0,0.25)', overflow: 'hidden' }}
            >
              <div style={{ padding: '14px 18px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 900, color: '#0f172a' }}>
                    Order Help &amp; Seller Chat
                  </h3>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>
                    #{order.order_code || id} · {order.seller_name || 'Seller'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOrderChat(false)}
                  style={{ border: 'none', background: 'transparent', fontSize: 18, fontWeight: 800, cursor: 'pointer', color: '#64748b' }}
                >
                  ✕
                </button>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 10, background: '#f1f5f9' }}>
                {chatLoading ? (
                  <div style={{ textAlign: 'center', color: '#64748b', fontSize: 13, marginTop: 24 }}>Loading messages...</div>
                ) : chatMessages.length === 0 ? (
                  <div style={{ textAlign: 'center', color: '#64748b', fontSize: 13, marginTop: 24 }}>
                    No messages yet. Ask the seller about this order or raise a grievance here.
                  </div>
                ) : (
                  chatMessages.map((m) => {
                    const isBuyer = String(m.sender_role || '').toUpperCase() === 'BUYER';
                    return (
                      <div key={m.id} style={{ alignSelf: isBuyer ? 'flex-end' : 'flex-start', maxWidth: '82%' }}>
                        <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748b', marginBottom: 2, textAlign: isBuyer ? 'right' : 'left' }}>
                          {isBuyer ? 'You' : (m.sender_name || 'Seller')}
                        </div>
                        <div
                          style={{
                            padding: '9px 12px',
                            borderRadius: 12,
                            background: isBuyer ? '#2563eb' : '#fff',
                            color: isBuyer ? '#fff' : '#0f172a',
                            border: isBuyer ? 'none' : '1px solid #e2e8f0',
                            fontSize: 13,
                            lineHeight: 1.45,
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {m.message && <div>{m.message}</div>}
                          {Array.isArray(m.media_urls) && m.media_urls.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: m.message ? 6 : 0 }}>
                              {m.media_urls.map((att, aIdx) => {
                                const mUrl = formatMediaUrl(typeof att === 'string' ? att : att?.url);
                                const isVid = String(typeof att === 'object' ? att?.media_type : '').toUpperCase() === 'VIDEO' || /\.(mp4|mov|webm|m4v)(\?|$)/i.test(mUrl);
                                return isVid ? (
                                  <video key={aIdx} src={mUrl} controls style={{ maxWidth: 220, borderRadius: 8 }} />
                                ) : (
                                  <a key={aIdx} href={mUrl} target="_blank" rel="noreferrer">
                                    <img src={mUrl} alt="attachment" style={{ maxWidth: 220, maxHeight: 180, borderRadius: 8, objectFit: 'cover', display: 'block' }} />
                                  </a>
                                );
                              })}
                            </div>
                          )}
                        </div>
                        <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2, textAlign: isBuyer ? 'right' : 'left' }}>
                          {m.created_at ? new Date(m.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {chatError && (
                <div style={{ padding: '6px 16px', background: '#fef2f2', color: '#b91c1c', fontSize: 12, fontWeight: 600 }}>
                  {chatError}
                </div>
              )}

              {chatMedia.length > 0 && (
                <div style={{ padding: '8px 12px', borderTop: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {chatMedia.map((att, idx) => (
                    <div key={idx} style={{ position: 'relative' }}>
                      {att.media_type === 'VIDEO' ? (
                        <div style={{ width: 52, height: 52, borderRadius: 8, background: '#0f172a', color: '#fff', fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          VIDEO
                        </div>
                      ) : (
                        <img src={formatMediaUrl(att.url)} alt="" style={{ width: 52, height: 52, borderRadius: 8, objectFit: 'cover', border: '1px solid #cbd5e1' }} />
                      )}
                      <button
                        type="button"
                        onClick={() => setChatMedia((prev) => prev.filter((_, i) => i !== idx))}
                        style={{ position: 'absolute', top: -6, right: -6, width: 18, height: 18, borderRadius: 999, border: 'none', background: '#ef4444', color: '#fff', fontSize: 10, fontWeight: 900, cursor: 'pointer' }}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleSendOrderChat} style={{ padding: 12, borderTop: '1px solid #e2e8f0', display: 'flex', gap: 8, alignItems: 'center', background: '#fff' }}>
                <label
                  title="Attach photo or video"
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '9px 10px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#334155', cursor: chatUploading ? 'wait' : 'pointer' }}
                >
                  <HiPhotograph size={18} />
                  <input
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    disabled={chatUploading}
                    onChange={handleChatMediaSelect}
                    style={{ display: 'none' }}
                  />
                </label>
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={chatUploading ? 'Uploading media...' : 'Type your message to the seller...'}
                  style={{ flex: 1, padding: '9px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13 }}
                />
                <button
                  type="submit"
                  disabled={chatSending || chatUploading || (!chatInput.trim() && chatMedia.length === 0)}
                  style={{ padding: '9px 16px', borderRadius: 10, border: 'none', background: '#2563eb', color: '#fff', fontSize: 13, fontWeight: 800, cursor: 'pointer', opacity: chatSending || chatUploading || (!chatInput.trim() && chatMedia.length === 0) ? 0.6 : 1 }}
                >
                  {chatSending ? '...' : 'Send'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ── You May Also Like Products Grid ── */}
        {recommendedProducts.length > 0 && (
          <div style={{ marginTop: '48px', paddingTop: '28px', borderTop: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 900, margin: '0 0 4px', color: '#0f172a' }}>
                  You May Also Like
                </h3>
                <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>Explore top trending picks from verified merchants</p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/market')}
                style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '13px', fontWeight: 800, cursor: 'pointer', padding: 0 }}
              >
                View All →
              </button>
            </div>
            <div className="mkt-product-grid">
              {recommendedProducts.slice(0, 5).map((prod) => (
                <ProductCard key={prod.id} product={prod} />
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
