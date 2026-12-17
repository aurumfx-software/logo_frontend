import React, { useEffect, useState } from 'react';
import {
  HiSearch,
  HiOutlineTruck,
  HiOutlineRefresh,
  HiCheckCircle,
  HiClock,
  HiXCircle,
  HiUser,
  HiOfficeBuilding,
  HiCube,
  HiChatAlt2,
  HiExternalLink,
} from 'react-icons/hi';
import {
  fetchAdminEcommerceOrders,
  lookupAdminEcommerceOrder,
  formatMediaUrl,
} from '../api/productApi';

const fmtDateTime = (val) => {
  if (!val) return '—';
  try {
    return new Date(val).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return String(val);
  }
};

const ORDER_STATUS_COLORS = {
  PLACED: { bg: '#fef3c7', color: '#b45309' },
  CONFIRMED: { bg: '#dbeafe', color: '#1d4ed8' },
  SHIPPED: { bg: '#f3e8ff', color: '#7e22ce' },
  OUT_FOR_DELIVERY: { bg: '#e0e7ff', color: '#4338ca' },
  DELIVERED: { bg: '#dcfce7', color: '#15803d' },
  CANCELLED: { bg: '#fee2e2', color: '#b91c1c' },
};

const RETURN_PIPELINE = [
  { key: 'REQUESTED', label: 'Return Requested' },
  { key: 'APPROVED', label: 'Seller Confirmed' },
  { key: 'PICKUP_SCHEDULED', label: 'Pickup Scheduled' },
  { key: 'RETURN_SHIPPED', label: 'Return In Transit' },
  { key: 'COMPLETED', label: 'Returned & Received' },
  { key: 'REFUNDED', label: 'Refunded' },
];

export default function EcommerceOrdersAdmin() {
  const [searchInput, setSearchInput] = useState('');
  const [ordersList, setOrdersList] = useState([]);
  const [listLoading, setListLoading] = useState(false);
  const [selectedData, setSelectedData] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const loadOrdersList = async (q = '') => {
    setListLoading(true);
    try {
      const res = await fetchAdminEcommerceOrders(q, 50, 0);
      setOrdersList(Array.isArray(res?.orders) ? res.orders : []);
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to load orders list');
    } finally {
      setListLoading(false);
    }
  };

  useEffect(() => {
    loadOrdersList('');
  }, []);

  const handleLookup = async (orderNumber) => {
    const clean = String(orderNumber || searchInput || '').trim();
    if (!clean) {
      setErrorMsg('Please enter an Order Number (e.g. ORD-52810 or 76).');
      return;
    }
    setErrorMsg('');
    setLookupLoading(true);
    try {
      const data = await lookupAdminEcommerceOrder(clean);
      setSelectedData(data);
    } catch (err) {
      setSelectedData(null);
      setErrorMsg(err?.message || `Order '${clean}' not found.`);
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadOrdersList(searchInput);
    if (searchInput.trim()) {
      handleLookup(searchInput.trim());
    }
  };

  const ord = selectedData?.order;
  const prod = selectedData?.product;
  const seller = selectedData?.seller;
  const cust = selectedData?.customer;
  const returns = selectedData?.returns || [];
  const messages = selectedData?.messages || [];

  return (
    <div style={{ padding: '20px 24px', maxWidth: 1320, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 900, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 10 }}>
            <HiOutlineTruck size={26} color="#2563eb" />
            <span>E-Commerce Order Inspector</span>
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            Search any Order Number to view A-to-Z order details, route map, seller &amp; customer info, return route map, and chat history.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            loadOrdersList(searchInput);
            if (ord?.order_code) handleLookup(ord.order_code);
          }}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 14px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#fff', color: '#334155', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
        >
          <HiOutlineRefresh size={16} /> Refresh
        </button>
      </div>

      {/* Order Number Search Bar */}
      <form
        onSubmit={handleSearchSubmit}
        style={{ display: 'flex', gap: 10, flexWrap: 'wrap', background: '#fff', padding: 14, borderRadius: 14, border: '1px solid #e2e8f0', marginBottom: 18, boxShadow: '0 1px 3px rgba(15,23,42,0.04)' }}
      >
        <div style={{ position: 'relative', flex: 1, minWidth: 260 }}>
          <HiSearch size={18} color="#64748b" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by Order Number (e.g. ORD-52810, 76), buyer name, phone, or AWB..."
            style={{ width: '100%', boxSizing: 'border-box', padding: '10px 14px 10px 38px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 14, fontWeight: 600 }}
          />
        </div>
        <button
          type="submit"
          disabled={lookupLoading}
          style={{ padding: '10px 20px', borderRadius: 10, border: 'none', background: '#2563eb', color: '#fff', fontSize: 13.5, fontWeight: 800, cursor: 'pointer' }}
        >
          {lookupLoading ? 'Searching...' : 'Search Order'}
        </button>
        {searchInput && (
          <button
            type="button"
            onClick={() => {
              setSearchInput('');
              setErrorMsg('');
              loadOrdersList('');
            }}
            style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
          >
            Clear
          </button>
        )}
      </form>

      {errorMsg && (
        <div style={{ padding: '12px 16px', borderRadius: 10, background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: 13, fontWeight: 700, marginBottom: 16 }}>
          {errorMsg}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: selectedData ? 'minmax(300px, 360px) 1fr' : '1fr', gap: 18, alignItems: 'start' }}>
        {/* Left: Recent / Filtered Orders List */}
        <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e2e8f0', overflow: 'hidden' }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 13.5, color: '#0f172a' }}>All E-Commerce Orders ({ordersList.length})</strong>
            {listLoading && <span style={{ fontSize: 11.5, color: '#64748b' }}>Loading...</span>}
          </div>
          <div style={{ maxHeight: 680, overflowY: 'auto' }}>
            {ordersList.length === 0 ? (
              <div style={{ padding: 28, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                No orders found.
              </div>
            ) : (
              ordersList.map((item) => {
                const isSelected = ord && String(ord.id) === String(item.id);
                const stMeta = ORDER_STATUS_COLORS[item.status] || { bg: '#f1f5f9', color: '#334155' };
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      setSearchInput(item.order_code || String(item.id));
                      handleLookup(item.order_code || String(item.id));
                    }}
                    style={{
                      padding: '12px 14px',
                      borderBottom: '1px solid #f1f5f9',
                      cursor: 'pointer',
                      background: isSelected ? '#eff6ff' : '#fff',
                      borderLeft: isSelected ? '4px solid #2563eb' : '4px solid transparent',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 900, color: '#0f172a' }}>#{item.order_code}</span>
                      <span style={{ fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 999, background: stMeta.bg, color: stMeta.color }}>
                        {item.status}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#334155', marginTop: 4 }}>
                      {item.product_name || 'Product'} · ₹{Number(item.total_price || 0).toFixed(2)}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                      Seller: {item.seller_name || '—'} → Buyer: {item.buyer_name || '—'}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, fontSize: 11, color: '#94a3b8' }}>
                      <span>{fmtDateTime(item.created_at)}</span>
                      {item.has_return && (
                        <span style={{ background: '#f3e8ff', color: '#7e22ce', fontWeight: 800, padding: '1px 6px', borderRadius: 6 }}>
                          {item.return_number} ({item.return_status})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Full A-to-Z Order Details */}
        {selectedData && ord && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* 1. Order Summary Header */}
            <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e2e8f0', padding: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: 20, fontWeight: 900, color: '#0f172a' }}>
                      Order #{ord.order_code}
                    </h2>
                    <span style={{ fontSize: 11.5, fontWeight: 800, padding: '3px 10px', borderRadius: 999, background: (ORDER_STATUS_COLORS[ord.status] || {}).bg || '#f1f5f9', color: (ORDER_STATUS_COLORS[ord.status] || {}).color || '#334155' }}>
                      {ord.status}
                    </span>
                    <span style={{ fontSize: 11.5, fontWeight: 800, padding: '3px 10px', borderRadius: 999, background: ord.payment_status === 'PAID' ? '#dcfce7' : '#fef3c7', color: ord.payment_status === 'PAID' ? '#15803d' : '#b45309' }}>
                      {ord.payment_method} · {ord.payment_status}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                    Order ID: <strong>{ord.id}</strong> · Placed: <strong>{fmtDateTime(ord.created_at)}</strong> · Last Updated: <strong>{fmtDateTime(ord.updated_at)}</strong>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 700 }}>Total Order Amount</div>
                  <div style={{ fontSize: 24, fontWeight: 900, color: '#2563eb' }}>₹{Number(ord.total_price || 0).toFixed(2)}</div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10, fontSize: 12.5, background: '#f8fafc', padding: 12, borderRadius: 10 }}>
                <div><strong>Unit Price:</strong> ₹{Number(ord.unit_price || 0).toFixed(2)}</div>
                <div><strong>Quantity:</strong> {ord.quantity}</div>
                <div><strong>Selected Size:</strong> {ord.selected_size || 'Free Size'}</div>
                <div><strong>Channel:</strong> {prod?.listing_channel || 'MY_PRODUCTS'}</div>
                {ord.razorpay_order_id && <div><strong>Razorpay Order ID:</strong> {ord.razorpay_order_id}</div>}
                {ord.razorpay_payment_id && <div><strong>Razorpay Payment ID:</strong> {ord.razorpay_payment_id}</div>}
                {ord.notes && <div><strong>Order Notes:</strong> {ord.notes}</div>}
                {ord.cancellation_reason && (
                  <div style={{ color: '#b91c1c' }}>
                    <strong>Cancelled:</strong> {ord.cancellation_reason} ({fmtDateTime(ord.cancelled_at)})
                  </div>
                )}
              </div>
            </div>

            {/* 2. Product Details */}
            {prod && (
              <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e2e8f0', padding: 16 }}>
                <h3 style={{ margin: '0 0 10px', fontSize: 14.5, fontWeight: 900, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <HiCube size={17} color="#2563eb" /> Product Details
                </h3>
                <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
                  {prod.images?.[0] ? (
                    <img
                      src={formatMediaUrl(prod.images[0])}
                      alt={prod.name || 'Product'}
                      style={{ width: 64, height: 64, borderRadius: 10, objectFit: 'cover', border: '1px solid #e2e8f0' }}
                    />
                  ) : (
                    <div style={{ width: 64, height: 64, borderRadius: 10, border: '1px solid #e2e8f0', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 10, fontWeight: 700 }}>
                      No Img
                    </div>
                  )}
                  <div style={{ flex: 1, minWidth: 200, fontSize: 12.5 }}>
                    <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>{prod.name || 'Product'}</div>
                    <div style={{ color: '#64748b', marginTop: 2 }}>
                      Category: {prod.category || 'General'} · Product ID: #{prod.id} · Return Policy: <strong>{prod.return_days} Days</strong>
                    </div>
                    <div style={{ color: '#334155', marginTop: 2 }}>
                      Listing Price: ₹{Number(prod.price || 0).toFixed(2)} {prod.original_price ? `(MRP ₹${Number(prod.original_price).toFixed(2)})` : ''}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 3. Seller Details & Customer Details */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
              <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e2e8f0', padding: 16, fontSize: 12.5 }}>
                <h3 style={{ margin: '0 0 10px', fontSize: 14.5, fontWeight: 900, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <HiOfficeBuilding size={17} color="#059669" /> Seller Details
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, color: '#334155' }}>
                  <div><strong>Name:</strong> {seller?.name || '—'}</div>
                  {seller?.business_name && <div><strong>Business Name:</strong> {seller.business_name}</div>}
                  <div><strong>Seller Type:</strong> {seller?.seller_type || '—'} (User ID: #{seller?.id}{seller?.merchant_id ? ` · Merchant #${seller.merchant_id}` : ''})</div>
                  <div><strong>Phone:</strong> {seller?.phone || '—'}</div>
                  <div><strong>WhatsApp:</strong> {seller?.whatsapp || '—'}</div>
                  <div><strong>Email:</strong> {seller?.email || '—'}</div>
                  <div><strong>Location:</strong> {[seller?.city, seller?.district].filter(Boolean).join(', ') || '—'}</div>
                </div>
              </div>

              <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e2e8f0', padding: 16, fontSize: 12.5 }}>
                <h3 style={{ margin: '0 0 10px', fontSize: 14.5, fontWeight: 900, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <HiUser size={17} color="#7c3aed" /> Customer (Buyer) Details
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, color: '#334155' }}>
                  <div><strong>Name:</strong> {cust?.name || '—'} {cust?.user_id ? `(User ID: #${cust.user_id})` : ''}</div>
                  <div><strong>Phone:</strong> {cust?.phone || '—'}</div>
                  <div><strong>Email:</strong> {cust?.email || '—'}</div>
                  <div><strong>Address:</strong> {cust?.address || '—'}</div>
                  <div><strong>City / District:</strong> {[cust?.city, cust?.district].filter(Boolean).join(', ') || '—'}</div>
                  <div><strong>PIN Code:</strong> {cust?.pincode || '—'}</div>
                  {cust?.location && <div><strong>Location Pin:</strong> {cust.location}</div>}
                </div>
              </div>
            </div>

            {/* 4. Order Route Map & Courier Timeline */}
            <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e2e8f0', padding: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 900, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <HiOutlineTruck size={18} color="#2563eb" /> Order Route Map &amp; Courier Timeline
                </h3>
                {ord.courier_partner && (
                  <div style={{ fontSize: 12, color: '#5b21b6', background: '#f5f3ff', padding: '5px 10px', borderRadius: 8, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span>{ord.courier_partner} {ord.tracking_number ? `· AWB: ${ord.tracking_number}` : ''}</span>
                    {ord.tracking_url && (
                      <a href={ord.tracking_url} target="_blank" rel="noreferrer" style={{ color: '#2563eb', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        Track <HiExternalLink size={13} />
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* Delivery Pipeline Steps */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
                {(ord.delivery_steps || []).map((step, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 12px', borderRadius: 10, background: step.completed ? '#f0fdf4' : '#f8fafc', border: `1px solid ${step.completed ? '#bbf7d0' : '#e2e8f0'}` }}>
                    {step.completed ? (
                      <HiCheckCircle size={18} color="#16a34a" style={{ marginTop: 2, flexShrink: 0 }} />
                    ) : (
                      <HiClock size={18} color="#94a3b8" style={{ marginTop: 2, flexShrink: 0 }} />
                    )}
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                        <strong style={{ fontSize: 13, color: '#0f172a' }}>{step.label || step.status}</strong>
                        <span style={{ fontSize: 11.5, fontWeight: 700, color: step.completed ? '#15803d' : '#94a3b8' }}>
                          {step.at ? fmtDateTime(step.at) : 'Pending'}
                        </span>
                      </div>
                      {step.note && <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>{step.note}</div>}
                    </div>
                  </div>
                ))}
              </div>

              {/* Full Status History & Courier Events */}
              {((ord.status_history || []).length > 0 || (ord.courier_events || []).length > 0) && (
                <div style={{ background: '#f8fafc', padding: 12, borderRadius: 10, fontSize: 12 }}>
                  <strong style={{ display: 'block', marginBottom: 8, color: '#0f172a' }}>Detailed Status &amp; Courier Event Log</strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {(ord.status_history || []).map((ev, i) => (
                      <div key={`sh-${i}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, borderBottom: '1px dashed #e2e8f0', paddingBottom: 4 }}>
                        <span><strong>{ev.status}</strong> {ev.note ? `— ${ev.note}` : ''}</span>
                        <span style={{ color: '#64748b', flexShrink: 0 }}>{fmtDateTime(ev.at)}</span>
                      </div>
                    ))}
                    {(ord.courier_events || []).map((ev, i) => (
                      <div key={`ce-${i}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, borderBottom: '1px dashed #e2e8f0', paddingBottom: 4, color: '#5b21b6' }}>
                        <span><strong>COURIER: {ev.status || ev.event}</strong> {ev.note ? `— ${ev.note}` : ''} {ev.location ? `(${ev.location})` : ''}</span>
                        <span style={{ color: '#64748b', flexShrink: 0 }}>{fmtDateTime(ev.at || ev.timestamp)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 5. Return Details & Return Route Map */}
            {returns.length > 0 && (
              <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #ddd6fe', padding: 18 }}>
                <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 900, color: '#5b21b6' }}>
                  Return Details &amp; Return Route Map ({returns.length})
                </h3>
                {returns.map((ret) => {
                  const activeRetIdx = RETURN_PIPELINE.findIndex((s) => s.key === String(ret.return_status || '').toUpperCase());
                  return (
                    <div key={ret.id} style={{ border: '1px solid #e9d5ff', borderRadius: 12, padding: 14, background: '#faf5ff', marginBottom: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                        <div>
                          <strong style={{ fontSize: 14, color: '#4c1d95' }}>{ret.return_number}</strong>
                          <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 999, background: '#ede9fe', color: '#6d28d9' }}>
                            {ret.return_status}
                          </span>
                        </div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>
                          Created: <strong>{fmtDateTime(ret.created_at)}</strong> · Updated: <strong>{fmtDateTime(ret.updated_at)}</strong>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8, fontSize: 12.5, marginBottom: 12 }}>
                        <div><strong>Reason:</strong> {ret.return_reason}</div>
                        <div><strong>Type:</strong> {ret.return_type}</div>
                        <div><strong>Refund Amount:</strong> {ret.refund_amount != null ? `₹${Number(ret.refund_amount).toFixed(2)}` : '—'}</div>
                        <div><strong>Refund Status:</strong> {ret.refund_status || 'PENDING'}</div>
                        {ret.courier_name && <div><strong>Return Courier:</strong> {ret.courier_name} {ret.awb_number ? `(${ret.awb_number})` : ''}</div>}
                        {ret.pickup_date && <div><strong>Pickup Date:</strong> {ret.pickup_date}</div>}
                        {ret.rejection_reason && <div style={{ color: '#b91c1c' }}><strong>Rejection:</strong> {ret.rejection_reason}</div>}
                      </div>
                      {ret.description && (
                        <div style={{ fontSize: 12.5, color: '#334155', marginBottom: 10 }}>
                          <strong>Buyer Comments:</strong> {ret.description}
                        </div>
                      )}

                      {/* Return Route Map */}
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                        {RETURN_PIPELINE.map((step, idx) => {
                          const done = activeRetIdx >= idx;
                          return (
                            <span
                              key={step.key}
                              style={{
                                fontSize: 11,
                                fontWeight: 800,
                                padding: '4px 10px',
                                borderRadius: 999,
                                background: done ? '#7c3aed' : '#fff',
                                color: done ? '#fff' : '#64748b',
                                border: done ? 'none' : '1px solid #ddd6fe',
                              }}
                            >
                              {done ? '✓ ' : ''}{step.label}
                            </span>
                          );
                        })}
                      </div>

                      {/* Return History with Date & Time */}
                      {(ret.history || []).length > 0 && (
                        <div style={{ background: '#fff', padding: 10, borderRadius: 8, border: '1px solid #e9d5ff', fontSize: 12 }}>
                          <strong style={{ display: 'block', marginBottom: 6, color: '#4c1d95' }}>Return Route Timeline</strong>
                          {ret.history.map((h) => (
                            <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '4px 0', borderBottom: '1px dashed #f3e8ff' }}>
                              <span>
                                <strong>{h.status}</strong> {h.remarks ? `— ${h.remarks}` : ''}
                                {h.updated_by_name ? ` (by ${h.updated_by_name})` : ''}
                              </span>
                              <span style={{ color: '#64748b', flexShrink: 0 }}>{fmtDateTime(h.created_at)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* 6. Buyer-Seller Order Chat Log */}
            {messages.length > 0 && (
              <div style={{ background: '#fff', borderRadius: 14, border: '1px solid #e2e8f0', padding: 18 }}>
                <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 900, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <HiChatAlt2 size={18} color="#2563eb" /> Order Grievance / Chat History ({messages.length})
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {messages.map((m) => (
                    <div key={m.id} style={{ padding: '10px 12px', borderRadius: 10, background: m.sender_role === 'SELLER' ? '#ecfdf5' : '#eff6ff', fontSize: 12.5 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <strong>{m.sender_role}: {m.sender_name || m.sender_role}</strong>
                        <span style={{ fontSize: 11, color: '#64748b' }}>{fmtDateTime(m.created_at)}</span>
                      </div>
                      {m.message && <div>{m.message}</div>}
                      {Array.isArray(m.media_urls) && m.media_urls.length > 0 && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: m.message ? 6 : 0 }}>
                          {m.media_urls.map((att, aIdx) => {
                            const mUrl = formatMediaUrl(typeof att === 'string' ? att : att?.url);
                            const isVid = String(typeof att === 'object' ? att?.media_type : '').toUpperCase() === 'VIDEO' || /\.(mp4|mov|webm|m4v)(\?|$)/i.test(mUrl);
                            return isVid ? (
                              <video key={aIdx} src={mUrl} controls style={{ maxWidth: 220, borderRadius: 8 }} />
                            ) : (
                              <a key={aIdx} href={mUrl} target="_blank" rel="noreferrer">
                                <img src={mUrl} alt="chat attachment" style={{ maxWidth: 180, maxHeight: 140, borderRadius: 8, objectFit: 'cover', display: 'block', border: '1px solid #cbd5e1' }} />
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
