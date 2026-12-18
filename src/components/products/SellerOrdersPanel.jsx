import React, { useEffect, useMemo, useState } from 'react';
import {
  HiSearch,
  HiOutlineTruck,
  HiCheckCircle,
  HiCash,
  HiShieldCheck,
  HiCube,
  HiPhone,
  HiExternalLink,
  HiClipboardCopy,
  HiXCircle,
  HiOutlineCreditCard,
  HiChatAlt2,
  HiPhotograph,
} from 'react-icons/hi';
import { FaWhatsapp } from 'react-icons/fa';
import {
  fetchSellerAnalytics,
  dispatchSellerOrder,
  updateSellerOrderStatus,
  fetchEcommerceSellerAnalytics,
  dispatchEcommerceOrder,
  updateEcommerceOrderStatus,
  fetchSellerBankDetails,
  saveSellerBankDetails,
  fetchMyWalletSummary,
  fetchMyWalletTransactions,
  requestWalletWithdrawal,
  fetchSellerReturns,
  approveReturnRequest,
  updateReturnStatus,
  rejectReturnRequest,
  receiveReturnRequest,
  refundReturnToCustomer,
  sellerInitiateReturn,
  markCodPaymentReceived,
  fetchReturnTracking,
  fetchProductById,
  fetchOrderMessages,
  sendOrderMessage,
  uploadOrderChatMedia,
  fetchOrderUnreadCounts,
  fetchSellerCodCommissions,
  paySellerCodCommission,
  payAllSellerCodCommissions,
  createCodCommissionRazorpayOrder,
  verifyCodCommissionRazorpay,
  createAllCodCommissionRazorpayOrder,
  verifyAllCodCommissionRazorpay,
  requestAdminRefundForCancelledOrder,
  requestAdminReturnRefund,
  fetchSellerOnlineEscrow,
  formatMediaUrl,
} from '../../api/productApi';

const COURIER_PARTNERS = [
  { name: 'India Post (Speed Post)', defaultUrl: 'https://www.indiapost.gov.in' },
  { name: 'DTDC Express', defaultUrl: 'https://www.dtdc.in/tracking.asp' },
  { name: 'Delhivery', defaultUrl: 'https://www.delhivery.com/tracking' },
  { name: 'The Professional Couriers', defaultUrl: 'https://www.tpcindia.com' },
  { name: 'ST Courier', defaultUrl: 'https://stcourier.com/track' },
  { name: 'Blue Dart', defaultUrl: 'https://www.bluedart.com/tracking' },
  { name: 'Trackon Couriers', defaultUrl: 'https://trackon.in' },
  { name: 'Self / Local Handover', defaultUrl: '' },
  { name: 'Others', defaultUrl: '' },
];

const CANCELLATION_REASONS = [
  { id: 'out_of_stock', label: 'Out of Stock / Damaged', text: 'Item is out of stock or damaged and cannot be fulfilled at this time.' },
  { id: 'unserviceable', label: 'Location Unserviceable', text: 'Delivery address/location is unserviceable by our courier partners.' },
  { id: 'customer_request', label: 'Customer Requested', text: 'Order cancelled per customer request.' },
  { id: 'pricing_error', label: 'Price / Listing Error', text: 'Order cancelled due to an accidental pricing or listing error.' },
  { id: 'dispatch_delay', label: 'Unable to Dispatch in Time', text: 'Unable to dispatch within expected timeframe due to supply delay.' },
  { id: 'other', label: 'Other Reason', text: '' },
];

function getStatusBadge(status = 'PLACED') {
  const st = String(status || 'PLACED').toUpperCase();
  if (st === 'PLACED' || st === 'NEW' || st === 'PENDING') {
    return { label: 'New Order', bg: '#fef3c7', color: '#b45309', border: '#fde68a' };
  }
  if (st === 'CONFIRMED' || st === 'CONTACTED' || st === 'PACKED') {
    return { label: 'Confirmed', bg: '#dbeafe', color: '#1d4ed8', border: '#bfdbfe' };
  }
  if (st === 'SHIPPED' || st === 'IN_TRANSIT' || st === 'OUT_FOR_DELIVERY') {
    return { label: st === 'OUT_FOR_DELIVERY' ? 'Out for Delivery' : 'Shipped', bg: '#f3e8ff', color: '#7e22ce', border: '#e9d5ff' };
  }
  if (st === 'DELIVERED') {
    return { label: 'Delivered', bg: '#dcfce7', color: '#15803d', border: '#bbf7d0' };
  }
  if (st === 'CANCELLED') {
    return { label: 'Cancelled', bg: '#fee2e2', color: '#b91c1c', border: '#fecaca' };
  }
  return { label: st, bg: '#f1f5f9', color: '#475569', border: '#e2e8f0' };
}

function getPaymentMeta(order) {
  const pStatus = String(order?.payment_status || '').toUpperCase();
  const pMethod = String(order?.payment_method || '').toUpperCase();
  const isOnline = pStatus === 'PAID' || pMethod === 'ONLINE' || pMethod === 'RAZORPAY' || pMethod === 'UPI';
  if (isOnline) {
    return {
      isOnline: true,
      label: pStatus === 'PAID' ? 'PAID ONLINE (Prepaid)' : 'ONLINE (Razorpay)',
      bg: '#dcfce7',
      color: '#15803d',
      border: '#86efac',
      hint: pStatus === 'PAID' ? 'Prepaid · Do Not Collect Cash' : 'Online Payment Selected',
    };
  }
  return {
    isOnline: false,
    label: 'CASH ON DELIVERY (COD)',
    bg: '#fef3c7',
    color: '#b45309',
    border: '#fde68a',
    hint: `Collect ₹${Number(order?.total_price ?? order?.total_amount ?? 0).toFixed(2)} Cash`,
  };
}

export default function SellerOrdersPanel({
  mode = 'orders', // 'orders' | 'dispatched'
  sellerOrders = [],
  setSellerOrders,
  buyerOrders = [],
  ordersSubTab = 'seller',
  setOrdersSubTab,
  isSellerSubscribed = false,
  renderPlanLockCard,
  navigate,
  onReload,
  setNoticeMsg,
  setErrorMsg,
  ecommerceMode = false,
}) {
  const [analyticsPeriod, setAnalyticsPeriod] = useState('all');
  const [serverAnalytics, setServerAnalytics] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL'); // For orders: ALL/NEW/CONTACTED/SHIPPED/DELIVERED/CANCELLED; dispatched: ALL/IN_TRANSIT/DELIVERED
  const [paymentFilter, setPaymentFilter] = useState('ALL'); // ALL | ONLINE | COD
  const [searchQuery, setSearchQuery] = useState('');

  // Dispatch Modal
  const [dispatchModalOrder, setDispatchModalOrder] = useState(null);
  const [dispatchForm, setDispatchForm] = useState({
    courier_partner: COURIER_PARTNERS[0].name,
    custom_courier: '',
    tracking_number: '',
    tracking_url: COURIER_PARTNERS[0].defaultUrl,
    note: '',
  });
  const [dispatching, setDispatching] = useState(false);
  const [orderChatModal, setOrderChatModal] = useState(null); // { order, messages, loading, input, media, uploading, sending, error }
  const [unreadMsgCounts, setUnreadMsgCounts] = useState({});

  // Cancel Reason Modal
  const [cancelModalOrder, setCancelModalOrder] = useState(null);
  const [cancelReasonId, setCancelReasonId] = useState(CANCELLATION_REASONS[0].id);
  const [cancelReasonText, setCancelReasonText] = useState(CANCELLATION_REASONS[0].text);
  const [cancelling, setCancelling] = useState(false);

  // Seller Bank Account & Wallet Withdrawal State
  const [bankDetails, setBankDetails] = useState(null);
  const [walletSummary, setWalletSummary] = useState(null);
  const [walletTransactions, setWalletTransactions] = useState([]);
  const [walletFilter, setWalletFilter] = useState('ALL');
  const [selectedWalletTxn, setSelectedWalletTxn] = useState(null);
  const [productDetailModal, setProductDetailModal] = useState(null);
  const [showBankModal, setShowBankModal] = useState(false);
  const [bankModalTab, setBankModalTab] = useState('bank'); // 'bank' | 'withdraw'
  const [bankForm, setBankForm] = useState({
    account_holder_name: '',
    bank_name: '',
    account_number: '',
    ifsc_code: '',
    upi_id: '',
  });
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [payoutMode, setPayoutMode] = useState('IMPS');
  const [savingBank, setSavingBank] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [bankModalMsg, setBankModalMsg] = useState({ type: '', text: '' });
  const [sellerReturns, setSellerReturns] = useState([]);
  const [refreshingWallet, setRefreshingWallet] = useState(false);
  const [codCommData, setCodCommData] = useState({ pending_total: 0, settled_total: 0, pending_count: 0, settled_count: 0, items: [] });
  const [onlineEscrowData, setOnlineEscrowData] = useState({ held_gross_total: 0, held_net_total: 0, released_net_total: 0, items: [] });
  const [payingCodOrderId, setPayingCodOrderId] = useState(null);
  const [payingAllCod, setPayingAllCod] = useState(false);
  const [codConfirmModal, setCodConfirmModal] = useState(null); // { mode: 'single', item } | { mode: 'all' }
  const [refundingOrderId, setRefundingOrderId] = useState(null);
  const [refundConfirmOrder, setRefundConfirmOrder] = useState(null);
  const [returnActionLoadingId, setReturnActionLoadingId] = useState(null);
  const [returnedToSellerIds, setReturnedToSellerIds] = useState(() => {
    try {
      const raw = localStorage.getItem('logo_seller_rto_confirmed_ids');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const loadBankAndWallet = async () => {
    try {
      const [bank, wallet, retList, txns, codComms, escrowRes] = await Promise.all([
        fetchSellerBankDetails().catch(() => null),
        fetchMyWalletSummary().catch(() => null),
        fetchSellerReturns().catch(() => []),
        fetchMyWalletTransactions(1, 50).catch(() => []),
        fetchSellerCodCommissions().catch(() => null),
        fetchSellerOnlineEscrow().catch(() => null),
      ]);
      if (codComms) setCodCommData(codComms);
      if (escrowRes) setOnlineEscrowData(escrowRes);
      if (Array.isArray(txns)) setWalletTransactions(txns);
      if (Array.isArray(retList)) {
        const orderIdSet = new Set((sellerOrders || []).map((o) => String(o.id)));
        setSellerReturns(retList.filter((r) => orderIdSet.has(String(r.order_id))));
      }
      if (bank) {
        setBankDetails(bank);
        setBankForm({
          account_holder_name: bank.account_holder_name || '',
          bank_name: bank.bank_name || '',
          account_number: bank.account_number || '',
          ifsc_code: bank.ifsc_code || '',
          upi_id: bank.upi_id || '',
        });
      }
      if (wallet) setWalletSummary(wallet);
    } catch (_) {}
  };

  const ensureRazorpayScript = () =>
    new Promise((resolve) => {
      if (window.Razorpay) {
        resolve(true);
        return;
      }
      const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(true));
        existing.addEventListener('error', () => resolve(false));
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const handlePaySingleCodCommission = async (item) => {
    if (!item?.can_send_to_admin) {
      setErrorMsg(item?.return_lock_reason || 'Return window must complete before sending COD commission to Admin.');
      return;
    }
    setPayingCodOrderId(item.order_id);
    setErrorMsg('');
    try {
      const ok = await ensureRazorpayScript();
      if (!ok || !window.Razorpay) throw new Error('Unable to load Razorpay Checkout. Please check your internet connection.');
      const rz = await createCodCommissionRazorpayOrder(item.order_id);
      const rzp = new window.Razorpay({
        key: rz.key_id,
        amount: rz.amount,
        currency: rz.currency || 'INR',
        name: 'Logo Platform',
        description: `COD Admin Commission for Order #${item.order_code}`,
        order_id: rz.razorpay_order_id,
        handler: async (response) => {
          try {
            const vRes = await verifyCodCommissionRazorpay(item.order_id, response);
            setNoticeMsg(vRes?.message || `₹${Number(item.commission_amount || 0).toFixed(2)} sent to Admin via Razorpay!`);
            await loadBankAndWallet();
          } catch (err) {
            setErrorMsg(err?.message || 'Razorpay verification failed');
          } finally {
            setPayingCodOrderId(null);
          }
        },
        modal: {
          ondismiss: () => setPayingCodOrderId(null),
        },
        theme: { color: '#059669' },
      });
      rzp.open();
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to initiate Razorpay COD commission payment');
      setPayingCodOrderId(null);
    }
  };

  const handlePayAllCodCommissions = async () => {
    setPayingAllCod(true);
    setErrorMsg('');
    try {
      const ok = await ensureRazorpayScript();
      if (!ok || !window.Razorpay) throw new Error('Unable to load Razorpay Checkout.');
      const rz = await createAllCodCommissionRazorpayOrder();
      const rzp = new window.Razorpay({
        key: rz.key_id,
        amount: rz.amount,
        currency: rz.currency || 'INR',
        name: 'Logo Platform',
        description: `Bulk COD Admin Commission (${rz.count} orders)`,
        order_id: rz.razorpay_order_id,
        handler: async (response) => {
          try {
            const vRes = await verifyAllCodCommissionRazorpay(response);
            setNoticeMsg(vRes?.message || 'Eligible COD commissions sent to Admin via Razorpay!');
            await loadBankAndWallet();
          } catch (err) {
            setErrorMsg(err?.message || 'Razorpay bulk verification failed');
          } finally {
            setPayingAllCod(false);
          }
        },
        modal: {
          ondismiss: () => setPayingAllCod(false),
        },
        theme: { color: '#d97706' },
      });
      rzp.open();
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to initiate Razorpay COD commission payment');
      setPayingAllCod(false);
    }
  };

  const handleRefundCancelledOnlineOrder = async (ord) => {
    if (!ord) return;
    setRefundingOrderId(ord.id);
    setErrorMsg('');
    try {
      const res = await requestAdminRefundForCancelledOrder(ord.id);
      setNoticeMsg(res?.message || `Cancellation notice for #${ord.order_code} sent to Admin for Razorpay refund!`);
      if (onReload) await onReload();
      await loadBankAndWallet();
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to send cancellation notice to Admin');
    } finally {
      setRefundingOrderId(null);
    }
  };

  const openProductDetails = async (ord) => {
    if (!ord) return;
    const pid = ord.product_id || ord.productId;
    setProductDetailModal({ order: ord, product: null, loading: Boolean(pid), activeImgIdx: 0 });
    if (!pid) return;
    try {
      const prod = await fetchProductById(pid);
      setProductDetailModal((prev) =>
        prev && prev.order?.id === ord.id ? { ...prev, product: prod, loading: false } : prev
      );
    } catch {
      setProductDetailModal((prev) =>
        prev && prev.order?.id === ord.id ? { ...prev, loading: false } : prev
      );
    }
  };

  const handleRefreshWallet = async () => {
    setRefreshingWallet(true);
    try {
      await Promise.all([
        loadBankAndWallet(),
        loadAnalytics(analyticsPeriod),
        typeof onReload === 'function' ? Promise.resolve(onReload()) : Promise.resolve(),
      ]);
      setNoticeMsg?.('Wallet & order transactions refreshed!');
    } finally {
      setRefreshingWallet(false);
    }
  };

  const isMerchantPortal =
    typeof window !== 'undefined' && Boolean(window.location?.pathname?.startsWith('/merchant'));

  const sellerWalletEntries = useMemo(() => {
    const SELLER_TXN_TYPES = new Set([
      'ORDER_SALE_CREDIT',
      'SELLER_ORDER_CREDIT',
      'COD_ORDER_CREDIT',
      'ONLINE_ORDER_CREDIT',
      'SELLER_RETURN_REFUND',
      'SELLER_WITHDRAWAL',
      ...(isMerchantPortal ? ['WITHDRAWAL', 'BANK_WITHDRAWAL'] : []),
    ]);

    const ledgerEntries = (walletTransactions || [])
      .map((t, idx) => {
        const refId = String(t.reference_id || '');
        const refParts = refId.split(':');
        const orderIdMatch =
          refParts.length >= 2 && /^\d+$/.test(refParts[1]) ? refParts[1] : null;
        const descText = String(t.description || t.note || '');
        const matchedOrd = orderIdMatch
          ? (sellerOrders || []).find((o) => String(o.id) === String(orderIdMatch))
          : (sellerOrders || []).find(
              (o) =>
                o.order_code &&
                (descText.includes(String(o.order_code)) || refId.includes(String(o.order_code)))
            ) || null;
        const dir = String(t.direction || t.entry_direction || 'CREDIT').toUpperCase();
        const txnType = String(t.transaction_type || '').toUpperCase();
        const isSellerRefundDebit =
          (txnType === 'ORDER_RETURN_REFUND' || txnType === 'RETURN_REFUND') && dir === 'DEBIT';
        const isSellerRelevant =
          Boolean(matchedOrd) ||
          SELLER_TXN_TYPES.has(txnType) ||
          isSellerRefundDebit ||
          refId.startsWith('PRODUCT_ORDER:') ||
          refId.startsWith('ECOM_ORDER:') ||
          refId.startsWith('SELLER_WITHDRAWAL:');

        if (!isSellerRelevant) return null;

        return {
          key: `txn-${t.id || idx}`,
          direction: dir,
          badge: String(t.transaction_type || dir).replace(/_/g, ' '),
          title: t.description || t.note || String(t.transaction_type || '').replace(/_/g, ' '),
          amount: Number(t.amount || 0),
          referenceId: refId,
          createdAt: t.created_at,
          paymentMethod: matchedOrd ? (getPaymentMeta(matchedOrd).isOnline ? 'ONLINE' : 'COD') : 'WALLET',
          paymentStatus: matchedOrd ? String(matchedOrd.payment_status || 'PAID').toUpperCase() : 'SETTLED',
          order: matchedOrd,
          rawTxn: t,
        };
      })
      .filter(Boolean);

    const ledgerOrderRefs = new Set(
      ledgerEntries.map((e) => (e.order ? String(e.order.id) : '')).filter(Boolean)
    );

    const orderEntries = (sellerOrders || [])
      .filter((o) => !ledgerOrderRefs.has(String(o.id)))
      .map((ord) => {
        const pm = getPaymentMeta(ord);
        const ordSt = String(ord.status || '').toUpperCase();
        const isCanc = ordSt === 'CANCELLED';
        const pSt = String(ord.payment_status || (pm.isOnline ? 'PAID' : 'PENDING')).toUpperCase();
        let badge = pm.isOnline ? 'ONLINE PAYMENT' : pSt === 'PAID' ? 'COD PAID' : 'COD TO COLLECT';
        if (isCanc) {
          badge = pm.isOnline
            ? pSt === 'REFUNDED'
              ? 'ONLINE REFUNDED (HISTORY)'
              : 'ONLINE CANCELLED (HISTORY)'
            : 'COD CANCELLED (HISTORY)';
        } else if (pm.isOnline || pSt === 'PAID') {
          badge = 'HELD IN ADMIN ESCROW (RETURN WINDOW)';
        }
        return {
          key: `ord-${ord.id}`,
          direction: isCanc ? 'HISTORY' : pm.isOnline || pSt === 'PAID' ? 'ESCROW' : 'PENDING_COD',
          badge,
          title: `${ord.product_name || 'Order'} (#${ord.order_code || ord.id})`,
          amount: Number(ord.total_price ?? ord.total_amount ?? 0),
          referenceId: `PRODUCT_ORDER:${ord.id}`,
          createdAt: ord.placed_at || ord.created_at,
          paymentMethod: pm.isOnline ? 'ONLINE' : 'COD',
          paymentStatus: pSt,
          order: ord,
          rawTxn: null,
        };
      });

    return [...ledgerEntries, ...orderEntries].sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  }, [walletTransactions, sellerOrders, isMerchantPortal]);

  const displayedSellerBalance = useMemo(() => {
    if (walletSummary && walletSummary.balance !== undefined && walletSummary.balance !== null) {
      return Math.max(0, Number(walletSummary.balance || 0));
    }
    const net = sellerWalletEntries.reduce((sum, entry) => {
      if (!entry.rawTxn) return sum;
      if (entry.direction === 'CREDIT') return sum + Number(entry.amount || 0);
      if (entry.direction === 'DEBIT') return sum - Number(entry.amount || 0);
      return sum;
    }, 0);
    return Math.max(0, net);
  }, [walletSummary, sellerWalletEntries]);

  useEffect(() => {
    if (isSellerSubscribed) {
      loadBankAndWallet();
    }
  }, [isSellerSubscribed, mode, sellerOrders.length]);

  const handleSaveBankDetails = async (e) => {
    e.preventDefault();
    setSavingBank(true);
    setBankModalMsg({ type: '', text: '' });
    try {
      const saved = await saveSellerBankDetails({
        account_holder_name: bankForm.account_holder_name.trim(),
        bank_name: bankForm.bank_name.trim(),
        account_number: bankForm.account_number.trim(),
        ifsc_code: bankForm.ifsc_code.trim().toUpperCase(),
        upi_id: bankForm.upi_id.trim() || undefined,
      });
      setBankDetails(saved);
      setBankModalMsg({ type: 'success', text: 'Bank account connected successfully!' });
    } catch (err) {
      setBankModalMsg({ type: 'error', text: err?.message || 'Failed to save bank details' });
    } finally {
      setSavingBank(false);
    }
  };

  const handleWithdrawSubmit = async (e) => {
    e.preventDefault();
    if (!bankDetails) {
      setBankModalMsg({ type: 'error', text: 'Please connect your bank account first.' });
      setBankModalTab('bank');
      return;
    }
    const amt = Number(withdrawAmount);
    if (!Number.isFinite(amt) || amt < 1) {
      setBankModalMsg({ type: 'error', text: 'Minimum withdrawal amount is ₹1.00' });
      return;
    }
    setWithdrawing(true);
    setBankModalMsg({ type: '', text: '' });
    try {
      const res = await requestWalletWithdrawal({
        amount: amt,
        account_holder_name: bankDetails.account_holder_name,
        account_number: bankDetails.account_number,
        ifsc: bankDetails.ifsc_code,
        payout_mode: payoutMode,
      });
      setWithdrawAmount('');
      setBankModalMsg({
        type: 'success',
        text: `Withdrawal of ₹${amt.toFixed(2)} submitted (${res?.status || 'PENDING'})!`,
      });
      await loadBankAndWallet();
    } catch (err) {
      setBankModalMsg({ type: 'error', text: err?.message || 'Withdrawal request failed' });
    } finally {
      setWithdrawing(false);
    }
  };

  const returnsByOrderId = useMemo(() => {
    const map = {};
    (sellerReturns || []).forEach((r) => {
      if (r?.order_id) map[String(r.order_id)] = r;
    });
    return map;
  }, [sellerReturns]);

  const handleSellerConfirmReturn = async (ret) => {
    setReturnActionLoadingId(ret.id);
    try {
      const updated = await approveReturnRequest(ret.id, 'Confirmed by seller');
      setSellerReturns((prev) => prev.map((r) => (r.id === ret.id ? updated : r)));
      setNoticeMsg(`Return ${ret.return_number} confirmed!`);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('logo-buyer-orders-changed', { detail: { orderId: ret.order_id } }));
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to confirm return');
    } finally {
      setReturnActionLoadingId(null);
    }
  };

  const handleSellerRejectReturn = async (ret) => {
    const reason = window.prompt('Enter reason for rejecting this return:', 'Item not eligible for return');
    if (reason === null) return;
    setReturnActionLoadingId(ret.id);
    try {
      const updated = await rejectReturnRequest(ret.id, reason.trim() || 'Rejected by seller');
      setSellerReturns((prev) => prev.map((r) => (r.id === ret.id ? updated : r)));
      setNoticeMsg(`Return ${ret.return_number} rejected.`);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('logo-buyer-orders-changed', { detail: { orderId: ret.order_id } }));
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to reject return');
    } finally {
      setReturnActionLoadingId(null);
    }
  };

  const handleSellerReceiveReturn = async (ret) => {
    setReturnActionLoadingId(ret.id);
    try {
      const updated = await receiveReturnRequest(ret.id, 'Return parcel received by seller — 7-day refund eligible');
      setSellerReturns((prev) => prev.map((r) => (r.id === ret.id ? updated : r)));
      setNoticeMsg(`Return ${ret.return_number} received! Customer refund eligible within 7 days.`);
      loadAnalytics(analyticsPeriod);
      loadBankAndWallet();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('logo-buyer-orders-changed', { detail: { orderId: ret.order_id } }));
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to confirm return receipt');
    } finally {
      setReturnActionLoadingId(null);
    }
  };

  const handleSellerRefundCustomer = async (ret, ord) => {
    const amt = Number(ret.refund_amount ?? ord?.total_price ?? ord?.total_amount ?? 0);
    if (!amt || amt <= 0) {
      setErrorMsg('No refundable amount found for this order.');
      return;
    }
    const isOnline = getPaymentMeta(ord).isOnline;
    if (isOnline) {
      if (!window.confirm(`Send return refund request (₹${amt.toFixed(2)}) for ${ret.return_number} to Admin? Admin will refund directly to customer's original Razorpay account and deduct from escrow/seller wallet.`)) {
        return;
      }
      setReturnActionLoadingId(ret.id);
      setErrorMsg('');
      try {
        const res = await requestAdminReturnRefund(ret.id);
        setNoticeMsg(res?.message || `Return refund request for ${ret.return_number} sent to Admin!`);
        await loadBankAndWallet();
        if (onReload) onReload();
      } catch (err) {
        setErrorMsg(err?.message || 'Failed to send return refund request to Admin');
      } finally {
        setReturnActionLoadingId(null);
      }
      return;
    }
    if (!window.confirm(`Refund ₹${amt.toFixed(2)} to customer (${ord?.buyer_name || ret.customer_name || 'Buyer'}) wallet? This will debit ₹${amt.toFixed(2)} from your seller wallet.`)) {
      return;
    }
    setReturnActionLoadingId(ret.id);
    setErrorMsg('');
    try {
      await refundReturnToCustomer(ret.id, amt, 'STORE_WALLET', `7-day return refund for ${ret.return_number}`);
      setNoticeMsg(`₹${amt.toFixed(2)} refunded to customer wallet for ${ret.return_number}!`);
      await loadBankAndWallet();
      if (onReload) onReload();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('logo-buyer-orders-changed', { detail: { orderId: ret.order_id } }));
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to refund customer');
    } finally {
      setReturnActionLoadingId(null);
    }
  };

  const handleMarkCodPaid = async (ord) => {
    setErrorMsg('');
    try {
      const updated = await markCodPaymentReceived(ord.id, ecommerceMode);
      setSellerOrders((prev) =>
        prev.map((o) => (o.id === ord.id ? { ...o, ...(updated || {}), payment_status: 'PAID' } : o))
      );
      setNoticeMsg(`COD payment marked PAID for Order #${ord.order_code || ord.id}. Wallet updated!`);
      loadAnalytics(analyticsPeriod);
      loadBankAndWallet();
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to mark COD payment received');
    }
  };

  const handleSellerInitiateReturn = async (ord) => {
    const desc = window.prompt(
      `Initiate 7-day return for Order #${ord.order_code || ord.id}? Enter reason/notes:`,
      'Customer requested return'
    );
    if (desc === null) return;
    setErrorMsg('');
    try {
      const created = await sellerInitiateReturn({
        order_id: ord.id,
        quantity: Number(ord.quantity || 1),
        return_reason: 'PRODUCT_DAMAGED',
        return_type: 'MANUAL_PICKUP',
        description: desc.trim() || 'Initiated by seller',
      });
      if (created) {
        setSellerReturns((prev) => [created, ...(prev || []).filter((r) => r.id !== created.id)]);
      }
      setNoticeMsg(`Return initiated for Order #${ord.order_code || ord.id}.`);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('logo-buyer-orders-changed', { detail: { orderId: ord.id } }));
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to initiate return');
    }
  };

  const handleSellerReturnStep = async (ret, nextStatus) => {
    setReturnActionLoadingId(ret.id);
    try {
      const updated = await updateReturnStatus(ret.id, nextStatus, `Updated to ${nextStatus.replace(/_/g, ' ')}`);
      setSellerReturns((prev) => prev.map((r) => (r.id === ret.id ? updated : r)));
      setNoticeMsg(`Return ${ret.return_number} updated to ${nextStatus.replace(/_/g, ' ')}`);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('logo-buyer-orders-changed', { detail: { orderId: ret.order_id } }));
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to update return status');
    } finally {
      setReturnActionLoadingId(null);
    }
  };

  const confirmRtoReceived = (orderId) => {
    const next = Array.from(new Set([...returnedToSellerIds, String(orderId)]));
    setReturnedToSellerIds(next);
    try {
      localStorage.setItem('logo_seller_rto_confirmed_ids', JSON.stringify(next));
    } catch (_) {}
    setNoticeMsg(`Return parcel for order #${orderId} marked as received & restocked.`);
  };

  const loadAnalytics = async (period = analyticsPeriod) => {
    const fn = ecommerceMode ? fetchEcommerceSellerAnalytics : fetchSellerAnalytics;
    const data = await fn(period);
    if (data) setServerAnalytics(data);
  };

  useEffect(() => {
    if (isSellerSubscribed && mode === 'orders') {
      loadAnalytics(analyticsPeriod);
    }
  }, [isSellerSubscribed, mode, analyticsPeriod, sellerOrders.length]);

  useEffect(() => {
    setStatusFilter('ALL');
    setPaymentFilter('ALL');
    setSearchQuery('');
  }, [mode]);

  // Event-driven sync only (no automatic 30s page refresh)
  useEffect(() => {
    if (!isSellerSubscribed || !onReload) return;
    const handleSync = () => onReload();
    window.addEventListener('logo-seller-orders-changed', handleSync);
    return () => {
      window.removeEventListener('logo-seller-orders-changed', handleSync);
    };
  }, [isSellerSubscribed, onReload]);

  // Analytics numbers (exact SellerOrdersModal parity + Online/COD counts)
  const analytics = useMemo(() => {
    let onlineCount = 0;
    let codCount = 0;
    let totalSales = 0;
    let activeSales = 0;
    let onlinePaid = 0;
    let codPending = 0;
    let onlineCancelledCount = 0;
    let codCancelledCount = 0;
    let newO = 0;
    let contactedO = 0;
    let shippedO = 0;
    let deliveredO = 0;
    let cancelledO = 0;
    let cancelledAmt = 0;

    (sellerOrders || []).forEach((o) => {
      const st = String(o.status || o.delivery_status || 'PLACED').toUpperCase();
      const pSt = String(o.payment_status || '').toUpperCase();
      const amt = Number(o.total_price ?? o.total_amount ?? 0);
      const pm = getPaymentMeta(o);

      if (st === 'CANCELLED') {
        cancelledO += 1;
        cancelledAmt += amt;
      } else {
        activeSales += amt;
        if (st === 'DELIVERED') deliveredO += 1;
        else if (['SHIPPED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(st)) shippedO += 1;
        else if (['CONFIRMED', 'CONTACTED', 'PACKED'].includes(st)) contactedO += 1;
        else newO += 1;
      }

      totalSales += amt;
      if (pm.isOnline || ['PAID', 'REFUNDED', 'REFUND_PENDING'].includes(pSt)) {
        onlineCount += 1;
        onlinePaid += amt;
        if (st === 'CANCELLED') onlineCancelledCount += 1;
      } else {
        codCount += 1;
        codPending += amt;
        if (st === 'CANCELLED') codCancelledCount += 1;
      }
    });

    const activeOnlinePaid = (sellerOrders || []).reduce((acc, o) => {
      const st = String(o.status || o.delivery_status || 'PLACED').toUpperCase();
      const pSt = String(o.payment_status || '').toUpperCase();
      const pm = getPaymentMeta(o);
      if (st !== 'CANCELLED' && pSt !== 'REFUNDED' && (pm.isOnline || pSt === 'PAID')) {
        return acc + Number(o.total_price ?? o.total_amount ?? 0);
      }
      return acc;
    }, 0);
    const activeCodPending = (sellerOrders || []).reduce((acc, o) => {
      const st = String(o.status || o.delivery_status || 'PLACED').toUpperCase();
      const pSt = String(o.payment_status || '').toUpperCase();
      const pm = getPaymentMeta(o);
      if (st !== 'CANCELLED' && !pm.isOnline && pSt !== 'PAID' && pSt !== 'REFUNDED') {
        return acc + Number(o.total_price ?? o.total_amount ?? 0);
      }
      return acc;
    }, 0);

    if (serverAnalytics) {
      const sPipeline = serverAnalytics.pipeline || {};
      return {
        totalSales: Math.max(totalSales, Number(serverAnalytics.total_sales ?? 0)),
        activeSales,
        activeOnlinePaid,
        activeCodPending,
        onlinePaid: Math.max(onlinePaid, Number(serverAnalytics.online_paid ?? 0)),
        codPending: Math.max(codPending, Number(serverAnalytics.cod_to_collect ?? 0)),
        totalOrders: sellerOrders.length,
        onlineCount: Math.max(onlineCount, Number(serverAnalytics.online_orders_count ?? 0)),
        codCount: Math.max(codCount, Number(serverAnalytics.cod_orders_count ?? 0)),
        onlineCancelledCount,
        codCancelledCount,
        newO: Number(sPipeline.new_orders ?? newO),
        contactedO: Number(sPipeline.contacted_orders ?? contactedO),
        shippedO: Number(sPipeline.shipped_orders ?? shippedO),
        deliveredO: Number(sPipeline.delivered_orders ?? deliveredO),
        cancelledO: Number(sPipeline.cancelled_orders ?? cancelledO),
        cancelledAmt,
      };
    }

    return {
      totalSales,
      activeSales,
      activeOnlinePaid,
      activeCodPending,
      onlinePaid,
      codPending,
      totalOrders: sellerOrders.length,
      onlineCount,
      codCount,
      onlineCancelledCount,
      codCancelledCount,
      newO,
      contactedO,
      shippedO,
      deliveredO,
      cancelledO,
      cancelledAmt,
    };
  }, [sellerOrders, serverAnalytics]);

  const dispatchedOrders = useMemo(
    () =>
      (sellerOrders || []).filter((o) => {
        const st = String(o.status || o.delivery_status || '').toUpperCase();
        return ['SHIPPED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(st) || Boolean(o.tracking_number);
      }),
    [sellerOrders]
  );

  const dispatchedCounts = useMemo(() => {
    let inTransit = 0;
    let delivered = 0;
    dispatchedOrders.forEach((o) => {
      const st = String(o.status || '').toUpperCase();
      if (st === 'DELIVERED') delivered += 1;
      else inTransit += 1;
    });
    return { all: dispatchedOrders.length, inTransit, delivered };
  }, [dispatchedOrders]);

  const filteredList = useMemo(() => {
    let list = mode === 'dispatched' ? [...dispatchedOrders] : [...(sellerOrders || [])];

    if (mode === 'dispatched') {
      if (statusFilter === 'IN_TRANSIT') {
        list = list.filter((o) => String(o.status || '').toUpperCase() !== 'DELIVERED');
      } else if (statusFilter === 'DELIVERED') {
        list = list.filter((o) => String(o.status || '').toUpperCase() === 'DELIVERED');
      }
    } else {
      if (statusFilter === 'NEW') {
        list = list.filter((o) => ['PLACED', 'NEW', 'PENDING'].includes(String(o.status || '').toUpperCase()));
      } else if (statusFilter === 'CONTACTED') {
        list = list.filter((o) => ['CONFIRMED', 'CONTACTED', 'PACKED'].includes(String(o.status || '').toUpperCase()));
      } else if (statusFilter === 'SHIPPED') {
        list = list.filter((o) => ['SHIPPED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(String(o.status || '').toUpperCase()));
      } else if (statusFilter === 'DELIVERED') {
        list = list.filter((o) => String(o.status || '').toUpperCase() === 'DELIVERED');
      } else if (statusFilter === 'CANCELLED') {
        list = list.filter((o) => String(o.status || '').toUpperCase() === 'CANCELLED');
      }

      if (paymentFilter === 'ONLINE') {
        list = list.filter((o) => getPaymentMeta(o).isOnline);
      } else if (paymentFilter === 'COD') {
        list = list.filter((o) => !getPaymentMeta(o).isOnline);
      }
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (o) =>
          (o.order_code || '').toLowerCase().includes(q) ||
          (o.product_name || '').toLowerCase().includes(q) ||
          (o.buyer_name || '').toLowerCase().includes(q) ||
          (o.buyer_phone || '').toLowerCase().includes(q) ||
          (o.tracking_number || '').toLowerCase().includes(q) ||
          (o.courier_partner || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [mode, sellerOrders, dispatchedOrders, statusFilter, paymentFilter, searchQuery]);

  const handleStatusChange = async (orderId, nextStatus, notes = '') => {
    setErrorMsg('');
    try {
      const fn = ecommerceMode ? updateEcommerceOrderStatus : updateSellerOrderStatus;
      const updated = await fn(orderId, nextStatus, notes, notes);
      setSellerOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, ...(updated || {}), status: nextStatus } : o))
      );
      setNoticeMsg(`Order updated to ${nextStatus}.`);
      loadAnalytics(analyticsPeriod);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('logo-buyer-orders-changed', { detail: { orderId, status: nextStatus } }));
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update order status.');
    }
  };

  const openDispatchModal = (ord) => {
    const partner = ord.courier_partner || COURIER_PARTNERS[0].name;
    const matched = COURIER_PARTNERS.find((c) => c.name === partner);
    const isCustom = Boolean(ord.courier_partner && !matched);
    setDispatchModalOrder(ord);
    setDispatchForm({
      courier_partner: isCustom ? 'Others' : partner,
      custom_courier: isCustom ? partner : '',
      tracking_number: ord.tracking_number || '',
      tracking_url: ord.tracking_url || matched?.defaultUrl || COURIER_PARTNERS[0].defaultUrl,
      note: '',
    });
  };

  useEffect(() => {
    if (!isSellerSubscribed) return;
    let cancelled = false;
    const refreshUnread = async () => {
      const res = await fetchOrderUnreadCounts().catch(() => ({ counts: {} }));
      if (!cancelled) {
        setUnreadMsgCounts(res?.counts || {});
      }
    };
    refreshUnread();
    const timer = setInterval(refreshUnread, 12000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isSellerSubscribed, sellerOrders.length]);

  useEffect(() => {
    if (!orderChatModal?.order?.id) return;
    const oid = orderChatModal.order.id;
    const timer = setInterval(async () => {
      const msgs = await fetchOrderMessages(oid).catch(() => null);
      if (Array.isArray(msgs)) {
        setOrderChatModal((prev) => (prev && prev.order?.id === oid ? { ...prev, messages: msgs } : prev));
        setUnreadMsgCounts((prev) => ({ ...prev, [String(oid)]: 0 }));
      }
    }, 6000);
    return () => clearInterval(timer);
  }, [orderChatModal?.order?.id]);

  const openSellerOrderChat = async (ord) => {
    setOrderChatModal({ order: ord, messages: [], loading: true, input: '', media: [], uploading: false, sending: false, error: '' });
    try {
      const msgs = await fetchOrderMessages(ord.id);
      setOrderChatModal((prev) =>
        prev && prev.order?.id === ord.id ? { ...prev, messages: Array.isArray(msgs) ? msgs : [], loading: false } : prev
      );
      setUnreadMsgCounts((prev) => ({ ...prev, [String(ord.id)]: 0 }));
    } catch {
      setOrderChatModal((prev) =>
        prev && prev.order?.id === ord.id ? { ...prev, loading: false } : prev
      );
    }
  };

  const handleSellerChatMediaSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length || !orderChatModal?.order) return;
    const oid = orderChatModal.order.id;
    setOrderChatModal((prev) => (prev ? { ...prev, uploading: true, error: '' } : prev));
    try {
      const uploaded = await Promise.all(files.map((file) => uploadOrderChatMedia(oid, file)));
      const nextAtts = uploaded.map((u) => ({ url: u.url, media_type: u.media_type || 'IMAGE' }));
      setOrderChatModal((prev) =>
        prev && prev.order?.id === oid
          ? { ...prev, uploading: false, media: [...(prev.media || []), ...nextAtts] }
          : prev
      );
    } catch (err) {
      setOrderChatModal((prev) =>
        prev ? { ...prev, uploading: false, error: err?.message || 'Failed to upload image/video' } : prev
      );
    }
  };

  const handleSendSellerOrderChat = async (e) => {
    e.preventDefault();
    if (!orderChatModal?.order) return;
    const txt = (orderChatModal.input || '').trim();
    const media = orderChatModal.media || [];
    if (!txt && media.length === 0) return;
    setOrderChatModal((prev) => (prev ? { ...prev, sending: true, error: '' } : prev));
    try {
      const created = await sendOrderMessage(orderChatModal.order.id, txt, media);
      setOrderChatModal((prev) =>
        prev
          ? { ...prev, sending: false, input: '', media: [], messages: [...(prev.messages || []), created] }
          : prev
      );
    } catch (err) {
      setOrderChatModal((prev) =>
        prev ? { ...prev, sending: false, error: err?.message || 'Failed to send reply' } : prev
      );
    }
  };

  const handleDispatchSubmit = async (e) => {
    e.preventDefault();
    if (!dispatchModalOrder) return;
    const resolvedPartner =
      dispatchForm.courier_partner === 'Others'
        ? dispatchForm.custom_courier.trim()
        : dispatchForm.courier_partner.trim();
    if (!resolvedPartner) {
      setErrorMsg('Please enter the courier partner name.');
      return;
    }
    setDispatching(true);
    setErrorMsg('');
    try {
      const fn = ecommerceMode ? dispatchEcommerceOrder : dispatchSellerOrder;
      const updated = await fn(dispatchModalOrder.id, {
        courier_partner: resolvedPartner || COURIER_PARTNERS[0].name,
        tracking_number: dispatchForm.tracking_number.trim(),
        tracking_url: dispatchForm.tracking_url.trim() || undefined,
        event: 'IN_TRANSIT',
        note: dispatchForm.note.trim() || `Dispatched via ${resolvedPartner}`,
      });
      setSellerOrders((prev) =>
        prev.map((o) =>
          o.id === dispatchModalOrder.id
            ? {
                ...o,
                ...(updated || {}),
                courier_partner: dispatchForm.courier_partner.trim(),
                tracking_number: dispatchForm.tracking_number.trim(),
                tracking_url: dispatchForm.tracking_url.trim(),
                status: 'SHIPPED',
              }
            : o
        )
      );
      setNoticeMsg(`Order #${dispatchModalOrder.order_code || dispatchModalOrder.id} dispatched via ${dispatchForm.courier_partner}!`);
      setDispatchModalOrder(null);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('logo-buyer-orders-changed', { detail: { orderId: dispatchModalOrder.id, status: 'SHIPPED' } }));
      }
      if (onReload) onReload();
    } catch (err) {
      setErrorMsg(err.message || 'Dispatch update failed.');
    } finally {
      setDispatching(false);
    }
  };

  const handleCancelOrderSubmit = async (e) => {
    e.preventDefault();
    if (!cancelModalOrder) return;
    setCancelling(true);
    const reasonText = cancelReasonText.trim() || 'Cancelled by seller';
    await handleStatusChange(cancelModalOrder.id, 'CANCELLED', reasonText);
    setCancelling(false);
    setCancelModalOrder(null);
  };

  const openWhatsAppTracking = (ord) => {
    const cleanPhone = String(ord.buyer_phone || '').replace(/[^0-9]/g, '');
    const withCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const msg = `Hello ${ord.buyer_name || 'Customer'},\n\nYour order #${ord.order_code} for "${ord.product_name}" has been DISPATCHED!\nCourier: ${ord.courier_partner || 'Courier Partner'}\nAWB Tracking: ${ord.tracking_number || 'Pending'}${ord.tracking_url ? `\nTrack: ${ord.tracking_url}` : ''}\n\nThank you for shopping on Logo App!`;
    window.open(withCountry ? `https://wa.me/${withCountry}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  };

  return (
    <div>
      {mode === 'orders' && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <button
            type="button"
            onClick={() => setOrdersSubTab('seller')}
            style={{
              padding: '8px 16px',
              borderRadius: 10,
              border: 'none',
              background: ordersSubTab === 'seller' ? '#2563eb' : '#f1f5f9',
              color: ordersSubTab === 'seller' ? '#fff' : '#334155',
              fontSize: 12.5,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Incoming Customer Orders ({sellerOrders.length})
            {(() => {
              const totalUnread = (sellerOrders || []).reduce(
                (sum, o) => sum + Number(unreadMsgCounts[String(o.id)] || 0),
                0
              );
              return totalUnread > 0 ? (
                <span style={{ marginLeft: 6, background: '#dc2626', color: '#fff', fontSize: 10.5, fontWeight: 900, padding: '2px 7px', borderRadius: 999 }}>
                  {totalUnread} msg
                </span>
              ) : null;
            })()}
          </button>
          <button
            type="button"
            onClick={() => setOrdersSubTab('buyer')}
            style={{
              padding: '8px 16px',
              borderRadius: 10,
              border: 'none',
              background: ordersSubTab === 'buyer' ? '#2563eb' : '#f1f5f9',
              color: ordersSubTab === 'buyer' ? '#fff' : '#334155',
              fontSize: 12.5,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            My Placed Purchases ({buyerOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setOrdersSubTab('returns')}
            style={{
              padding: '8px 16px',
              borderRadius: 10,
              border: 'none',
              background: ordersSubTab === 'returns' ? '#7c3aed' : '#f5f3ff',
              color: ordersSubTab === 'returns' ? '#fff' : '#6d28d9',
              fontSize: 12.5,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Returns ({sellerReturns.length})
          </button>
          <button
            type="button"
            onClick={() => setOrdersSubTab('wallet')}
            style={{
              padding: '8px 16px',
              borderRadius: 10,
              border: 'none',
              background: ordersSubTab === 'wallet' ? '#059669' : '#ecfdf5',
              color: ordersSubTab === 'wallet' ? '#fff' : '#047857',
              fontSize: 12.5,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Wallet (₹{displayedSellerBalance.toFixed(2)})
          </button>
        </div>
      )}

      {(mode === 'wallet' || (mode === 'orders' && ordersSubTab === 'wallet')) ? (
        !isSellerSubscribed ? (
          renderPlanLockCard('Seller Wallet & Payouts')
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, padding: 18, borderRadius: 16, background: 'linear-gradient(135deg, #065f46 0%, #059669 100%)', color: '#fff' }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.9, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Total Seller Wallet Balance (Withdrawable: Online + Paid COD)
                </div>
                <div style={{ fontSize: 30, fontWeight: 900, marginTop: 4 }}>
                  ₹{displayedSellerBalance.toFixed(2)}
                </div>
                <div style={{ fontSize: 11.5, opacity: 0.95, marginTop: 4 }}>
                  Active Online: ₹{Number(analytics.activeOnlinePaid ?? 0).toFixed(2)} · Active COD: ₹{Number(analytics.activeCodPending ?? 0).toFixed(2)} · Cancelled/Refunded: ₹{Number(analytics.cancelledAmt ?? 0).toFixed(2)}
                </div>
                <div style={{ fontSize: 12, opacity: 0.9, marginTop: 4 }}>
                  {bankDetails
                    ? `Connected Bank: ${bankDetails.bank_name} ••••${String(bankDetails.account_number || '').slice(-4)}`
                    : 'Connect your bank account to withdraw your wallet balance'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    setBankModalMsg({ type: '', text: '' });
                    setBankModalTab('bank');
                    setShowBankModal(true);
                  }}
                  style={{ padding: '9px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.45)', background: 'rgba(255,255,255,0.14)', color: '#fff', fontSize: 12.5, fontWeight: 800, cursor: 'pointer' }}
                >
                  {bankDetails ? 'Edit Bank Account' : 'Connect Bank Account'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBankModalMsg({ type: '', text: '' });
                    setBankModalTab(bankDetails ? 'withdraw' : 'bank');
                    setShowBankModal(true);
                  }}
                  style={{ padding: '9px 16px', borderRadius: 10, border: 'none', background: '#fff', color: '#065f46', fontSize: 12.5, fontWeight: 900, cursor: 'pointer' }}
                >
                  Withdraw to Bank
                </button>
                <button
                  type="button"
                  disabled={refreshingWallet}
                  onClick={handleRefreshWallet}
                  style={{ padding: '9px 12px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.35)', background: 'transparent', color: '#fff', fontSize: 12, fontWeight: 700, cursor: refreshingWallet ? 'wait' : 'pointer', opacity: refreshingWallet ? 0.7 : 1 }}
                >
                  {refreshingWallet ? 'Refreshing...' : 'Refresh'}
                </button>
              </div>
            </div>

            {/* Online Orders Held in Admin Escrow (Releases After Return Days) */}
            {(onlineEscrowData?.items || []).length > 0 && (
              <div style={{ padding: 16, borderRadius: 14, background: '#eff6ff', border: '1px solid #bfdbfe', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 900, color: '#1e3a8a' }}>
                      Online Orders Held in Admin Wallet (Return-Window Escrow)
                    </div>
                    <div style={{ fontSize: 12, color: '#1d4ed8', marginTop: 2 }}>
                      Held in Admin Wallet: <strong>₹{Number(onlineEscrowData.held_gross_total || 0).toFixed(2)}</strong> · Your Net After Return Days: <strong>₹{Number(onlineEscrowData.held_net_total || 0).toFixed(2)}</strong> · Released to Wallet: <strong>₹{Number(onlineEscrowData.released_net_total || 0).toFixed(2)}</strong>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {onlineEscrowData.items.map((item) => (
                    <div key={item.order_id} style={{ padding: '10px 12px', borderRadius: 10, background: '#fff', border: '1px solid #dbeafe', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ fontSize: 12.5 }}>
                        <strong style={{ color: '#0f172a' }}>#{item.order_code}</strong> · {item.product_name || 'Product'}
                        <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                          Paid: ₹{Number(item.gross_amount || 0).toFixed(2)} · Admin Fee ({Number(item.commission_percent || 0)}%): -₹{Number(item.commission_amount || 0).toFixed(2)} · Your Net: <strong style={{ color: '#059669' }}>₹{Number(item.seller_net_amount || 0).toFixed(2)}</strong> · Return Window: <strong>{item.return_days}d</strong>
                        </div>
                      </div>
                      <span style={{
                        fontSize: 11.5,
                        fontWeight: 800,
                        padding: '5px 10px',
                        borderRadius: 999,
                        background: item.released_to_seller ? '#dcfce7' : '#fef3c7',
                        color: item.released_to_seller ? '#15803d' : '#92400e',
                      }}>
                        {item.status_label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* COD Commission Due to Admin Card */}
            {(codCommData?.items || []).length > 0 && (() => {
              const eligibleItems = (codCommData.items || []).filter((i) => !i.cod_commission_settled && i.can_send_to_admin);
              const eligibleTotal = eligibleItems.reduce((acc, i) => acc + Number(i.commission_amount || 0), 0);
              return (
              <div style={{ padding: 16, borderRadius: 14, background: '#fffbeb', border: '1px solid #fde68a', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 900, color: '#92400e' }}>
                      COD Commission Payable to Admin (via Razorpay)
                    </div>
                    <div style={{ fontSize: 12, color: '#b45309', marginTop: 2 }}>
                      Pending: <strong>₹{Number(codCommData.pending_total || 0).toFixed(2)}</strong> ({codCommData.pending_count || 0} orders) · Ready after Return Window: <strong>₹{eligibleTotal.toFixed(2)}</strong> ({eligibleItems.length}) · Sent: <strong>₹{Number(codCommData.settled_total || 0).toFixed(2)}</strong> ({codCommData.settled_count || 0})
                    </div>
                  </div>
                  {eligibleTotal > 0 && (
                    <button
                      type="button"
                      disabled={payingAllCod}
                      onClick={() => setCodConfirmModal({ mode: 'all', eligibleTotal, eligibleCount: eligibleItems.length })}
                      style={{ padding: '8px 14px', borderRadius: 10, border: 'none', background: '#d97706', color: '#fff', fontSize: 12.5, fontWeight: 800, cursor: payingAllCod ? 'wait' : 'pointer' }}
                    >
                      {payingAllCod ? 'Opening Razorpay...' : `Pay Ready via Razorpay (₹${eligibleTotal.toFixed(2)})`}
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {codCommData.items.map((item) => (
                    <div key={item.order_id} style={{ padding: '10px 12px', borderRadius: 10, background: '#fff', border: '1px solid #fef3c7', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ fontSize: 12.5 }}>
                        <strong style={{ color: '#0f172a' }}>#{item.order_code}</strong> · {item.product_name || 'Product'}
                        <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                          Sale: ₹{Number(item.sale_amount || 0).toFixed(2)} · Admin Fee ({Number(item.commission_percent || 0)}%): <strong style={{ color: '#b45309' }}>₹{Number(item.commission_amount || 0).toFixed(2)}</strong>
                          {item.return_days > 0 && (
                            <span style={{ marginLeft: 8, color: item.return_window_passed ? '#15803d' : '#b45309', fontWeight: 700 }}>
                              · Return Window: {item.return_days}d {item.return_window_passed ? '(Completed)' : ''}
                            </span>
                          )}
                        </div>
                        {!item.cod_commission_settled && item.return_lock_reason && (
                          <div style={{ fontSize: 11, color: '#b45309', fontWeight: 700, marginTop: 3 }}>
                            🔒 {item.return_lock_reason}
                          </div>
                        )}
                        {item.cod_razorpay_payment_id && (
                          <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                            Razorpay ID: <code>{item.cod_razorpay_payment_id}</code> · {item.cod_admin_verified ? 'Admin Verified ✓' : 'Awaiting Admin Verification'}
                          </div>
                        )}
                      </div>
                      {item.cod_commission_settled ? (
                        <span style={{ fontSize: 11.5, fontWeight: 800, padding: '5px 10px', borderRadius: 999, background: '#dcfce7', color: '#15803d' }}>
                          {item.cod_admin_verified ? 'Admin Verified ✓' : 'Sent via Razorpay ✓'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={payingCodOrderId === item.order_id || !item.can_send_to_admin}
                          onClick={() => setCodConfirmModal({ mode: 'single', item })}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 8,
                            border: 'none',
                            background: item.can_send_to_admin ? '#059669' : '#cbd5e1',
                            color: item.can_send_to_admin ? '#fff' : '#475569',
                            fontSize: 12,
                            fontWeight: 800,
                            cursor: !item.can_send_to_admin ? 'not-allowed' : payingCodOrderId === item.order_id ? 'wait' : 'pointer',
                          }}
                        >
                          {payingCodOrderId === item.order_id
                            ? 'Opening Razorpay...'
                            : !item.can_send_to_admin
                            ? 'Locked (Return Window)'
                            : `Pay ₹${Number(item.commission_amount || 0).toFixed(2)} via Razorpay`}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              );
            })()}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 900, color: '#0f172a' }}>
                  All Wallet &amp; Order Payment Transactions (Online + COD)
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
                  Active Online: ₹{Number(analytics.activeOnlinePaid ?? 0).toFixed(2)} · Active COD: ₹{Number(analytics.activeCodPending ?? 0).toFixed(2)} · Cancelled/Refunded: ₹{Number(analytics.cancelledAmt ?? 0).toFixed(2)} ({analytics.cancelledO} orders)
                </p>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[
                  { key: 'ALL', label: 'All Transactions' },
                  { key: 'CREDIT', label: 'Credited & Escrow (+)' },
                  { key: 'COD', label: 'COD Orders' },
                  { key: 'DEBIT', label: 'Refunds & Withdrawals (-)' },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setWalletFilter(f.key)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 999,
                      border: 'none',
                      background: walletFilter === f.key ? '#059669' : '#f1f5f9',
                      color: walletFilter === f.key ? '#fff' : '#475569',
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {(() => {
              const filteredTxns = sellerWalletEntries.filter((e) => {
                if (walletFilter === 'CREDIT') return e.direction === 'CREDIT' || e.direction === 'ESCROW';
                if (walletFilter === 'COD') return e.paymentMethod === 'COD';
                if (walletFilter === 'DEBIT') return e.direction === 'DEBIT' || e.direction === 'HISTORY' || e.paymentStatus === 'REFUNDED';
                return true;
              });

              if (filteredTxns.length === 0) {
                return (
                  <div style={{ textAlign: 'center', padding: '36px 20px', background: '#f8fafc', borderRadius: 14, border: '1px dashed #cbd5e1' }}>
                    <p style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 700, color: '#334155' }}>No Transactions Found</p>
                    <p style={{ margin: 0, fontSize: 12.5, color: '#64748b' }}>
                      Online order payments and COD orders appear here.
                    </p>
                  </div>
                );
              }

              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {filteredTxns.map((entry) => {
                    const isCredit = entry.direction === 'CREDIT';
                    const isDebit = entry.direction === 'DEBIT';
                    const isPendingCod = entry.direction === 'PENDING_COD';
                    const isEscrow = entry.direction === 'ESCROW';
                    const isHistoryRefund = entry.direction === 'HISTORY' || entry.paymentStatus === 'REFUNDED' || String(entry.order?.status || '').toUpperCase() === 'CANCELLED';
                    return (
                      <div key={entry.key} style={{ padding: '12px 14px', background: '#fff', borderRadius: 12, border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                        <div style={{ flex: 1, minWidth: 220 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: 10.5,
                                fontWeight: 800,
                                padding: '2px 8px',
                                borderRadius: 999,
                                background: isDebit || isHistoryRefund ? '#fef2f2' : isPendingCod ? '#fffbeb' : isEscrow ? '#eff6ff' : '#ecfdf5',
                                color: isDebit || isHistoryRefund ? '#dc2626' : isPendingCod ? '#b45309' : isEscrow ? '#1d4ed8' : '#047857',
                              }}
                            >
                              {entry.paymentStatus === 'REFUNDED' ? 'REFUNDED TO CUSTOMER · NO PAYOUT' : entry.badge}
                            </span>
                            <span style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a' }}>{entry.title}</span>
                          </div>
                          <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 4 }}>
                            {entry.order?.buyer_name ? `${entry.order.buyer_name} · ` : ''}
                            {entry.referenceId ? `Ref: ${entry.referenceId} · ` : ''}
                            {isHistoryRefund ? (
                              <span style={{ color: '#dc2626', fontWeight: 700 }}>
                                {entry.paymentStatus === 'REFUNDED'
                                  ? 'Refunded via Razorpay to customer (amount will not be credited to Seller) · '
                                  : 'Order cancelled (amount will not be credited to Seller) · '}
                              </span>
                            ) : (Number(entry.order?.commission_amount || 0) > 0 || Number(entry.order?.commission_percent || 0) > 0) && (
                              <span style={{ color: '#b45309', fontWeight: 700 }}>
                                Admin Commission ({Number(entry.order.commission_percent || 0)}%): -₹{Number(entry.order.commission_amount || 0).toFixed(2)} ·{' '}
                              </span>
                            )}
                            {entry.createdAt ? new Date(entry.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ fontSize: 16, fontWeight: 900, color: isDebit || isHistoryRefund ? '#dc2626' : isPendingCod ? '#b45309' : isEscrow ? '#1d4ed8' : '#059669' }}>
                            {isDebit || isHistoryRefund ? '-' : isCredit ? '+' : ''}₹{entry.amount.toFixed(2)}
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedWalletTxn(entry)}
                            style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#0f172a', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                          >
                            Details
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        )
      ) : (mode === 'returns' || (mode === 'orders' && ordersSubTab === 'returns')) ? (
        !isSellerSubscribed ? (
          renderPlanLockCard('Customer Returns')
        ) : (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 900, color: '#0f172a' }}>
                  Customer Returns &amp; Return Route Map ({sellerReturns.length})
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>
                  Confirm buyer return requests and track each returning parcel back to your store
                </p>
              </div>
              <button
                type="button"
                onClick={loadBankAndWallet}
                style={{ padding: '7px 13px', borderRadius: 8, border: '1px solid #ddd6fe', background: '#f5f3ff', color: '#6d28d9', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
              >
                Refresh Returns
              </button>
            </div>

            {sellerReturns.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 20px', background: '#f8fafc', borderRadius: 14, border: '1px dashed #cbd5e1' }}>
                <p style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 700, color: '#334155' }}>No Return Requests Yet</p>
                <p style={{ margin: 0, fontSize: 12.5, color: '#64748b' }}>When a buyer requests a 7-day return on a delivered order, it appears here with its live route map.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {sellerReturns.map((ret) => {
                  const ord = (sellerOrders || []).find((o) => String(o.id) === String(ret.order_id)) || {};
                  const retStatus = String(ret.return_status || ret.status || 'REQUESTED').toUpperCase();
                  const isBusy = returnActionLoadingId === ret.id;
                  const retSteps = [
                    { key: 'REQUESTED', label: 'Return Requested', desc: 'Buyer requested 7-day return' },
                    { key: 'APPROVED', label: 'Seller Confirmed', desc: 'Seller confirmed return request' },
                    { key: 'PICKUP_SCHEDULED', label: 'Pickup Scheduled', desc: 'Courier pickup arranged from buyer' },
                    { key: 'RETURN_SHIPPED', label: 'Return In Transit', desc: 'Parcel is on the way back to seller' },
                    { key: 'COMPLETED', label: 'Returned & Received', desc: 'Parcel received back by seller' },
                  ];
                  const statusIdxMap = {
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
                  const activeRetIdx = retStatus === 'REJECTED' ? -1 : (statusIdxMap[retStatus] ?? 0);
                  const historyList = Array.isArray(ret.history) && ret.history.length > 0
                    ? ret.history
                    : Array.isArray(ret.tracking_history)
                    ? ret.tracking_history
                    : [];

                  return (
                    <div key={ret.id} style={{ padding: 16, background: '#fff', borderRadius: 14, border: '1px solid #ddd6fe', display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span style={{ fontSize: 14.5, fontWeight: 900, color: '#5b21b6' }}>{ret.return_number || `RET-${ret.id}`}</span>
                          {(ord.order_code || ret.order_code) && (
                            <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>Order #{ord.order_code || ret.order_code}</span>
                          )}
                          <span style={{ fontSize: 11.5, color: '#64748b' }}>
                            {ret.created_at ? new Date(ret.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
                          </span>
                        </div>
                        <span style={{ fontSize: 11.5, fontWeight: 800, padding: '4px 10px', borderRadius: 999, background: '#f5f3ff', color: '#6d28d9', border: '1px solid #ddd6fe' }}>
                          {retStatus.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                        {ord.product_image && (
                          <img src={formatMediaUrl(ord.product_image)} alt={ord.product_name || 'Product'} style={{ width: 52, height: 52, borderRadius: 10, objectFit: 'cover', border: '1px solid #e2e8f0' }} />
                        )}
                        <div style={{ flex: 1, minWidth: 200 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a' }}>{ord.product_name || `Order #${ret.order_id}`}</div>
                          <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                            Reason: <strong>{String(ret.return_reason || '').replace(/_/g, ' ')}</strong>
                            {ret.description ? ` — ${ret.description}` : ''}
                          </div>
                          {(ord.buyer_name || ord.buyer_phone) && (
                            <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                              Buyer: {ord.buyer_name || 'Customer'} {ord.buyer_phone ? `(${ord.buyer_phone})` : ''}
                            </div>
                          )}
                        </div>
                      </div>

                      {(() => {
                        const proofItems = [];
                        (Array.isArray(ret.items) ? ret.items : []).forEach((it) => {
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
                          <div style={{ background: '#f8fafc', borderRadius: 10, padding: 10, border: '1px solid #e2e8f0' }}>
                            <div style={{ fontSize: 11.5, fontWeight: 800, color: '#334155', marginBottom: 6 }}>
                              Buyer Damage Proof (Photos &amp; Videos):
                            </div>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                              {proofItems.map((pm, pIdx) => {
                                const fullUrl = formatMediaUrl(pm.url);
                                const isVid = String(pm.media_type || '').toLowerCase() === 'video' || /\.(mp4|mov|m4v|webm)(\?|$)/i.test(pm.url || '');
                                return isVid ? (
                                  <video
                                    key={pIdx}
                                    src={fullUrl}
                                    controls
                                    playsInline
                                    preload="metadata"
                                    style={{ width: 150, height: 96, borderRadius: 8, background: '#0f172a', border: '1px solid #cbd5e1', objectFit: 'cover' }}
                                  />
                                ) : (
                                  <a key={pIdx} href={fullUrl} target="_blank" rel="noreferrer">
                                    <img
                                      src={fullUrl}
                                      alt={`Return proof ${pIdx + 1}`}
                                      style={{ width: 68, height: 68, borderRadius: 8, objectFit: 'cover', border: '1px solid #cbd5e1' }}
                                    />
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Seller Return Route Map */}
                      {retStatus !== 'REJECTED' && (
                        <div style={{ background: '#faf5ff', borderRadius: 12, padding: '12px 14px 12px 34px', border: '1px solid #ede9fe', position: 'relative', display: 'flex', flexDirection: 'column', gap: 14 }}>
                          {retSteps.map((rs, rIdx) => {
                            const passed = activeRetIdx >= rIdx;
                            const isCurr = activeRetIdx === rIdx;
                            return (
                              <div key={rs.key} style={{ position: 'relative', display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                                {rIdx < retSteps.length - 1 && (
                                  <div style={{ position: 'absolute', left: -17, top: 18, bottom: -16, width: 2, background: activeRetIdx > rIdx ? '#7c3aed' : '#e2e8f0' }} />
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
                                  <div style={{ fontSize: 12.5, fontWeight: 800, color: isCurr ? '#6d28d9' : passed ? '#0f172a' : '#94a3b8' }}>{rs.label}</div>
                                  <div style={{ fontSize: 11.5, color: '#64748b' }}>{rs.desc}</div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {historyList.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {historyList.map((h, i) => (
                            <div key={i} style={{ fontSize: 11.5, color: '#475569', background: '#f8fafc', padding: '5px 10px', borderRadius: 6, display: 'flex', justifyContent: 'space-between' }}>
                              <span>
                                <strong>{String(h.status || 'Update').replace(/_/g, ' ')}</strong>
                                {h.remarks || h.description || h.note ? ` — ${h.remarks || h.description || h.note}` : ''}
                              </span>
                              {(h.created_at || h.timestamp) && (
                                <span style={{ color: '#94a3b8' }}>
                                  {new Date(h.created_at || h.timestamp).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '8px 12px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, fontSize: 12 }}>
                        <span style={{ color: '#166534', fontWeight: 700 }}>
                          7-Day Customer Refund: ₹{Number(ret.refund_amount ?? ord.total_price ?? ord.total_amount ?? 0).toFixed(2)}
                        </span>
                        <span style={{ fontSize: 11, fontWeight: 800, color: '#15803d' }}>
                          {ret.refund_status ? `Refund ${String(ret.refund_status).replace(/_/g, ' ')}` : 'Eligible within 7 days'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const fresh = await fetchReturnTracking(ret.id, true);
                              if (fresh) setSellerReturns((prev) => prev.map((r) => (r.id === ret.id ? fresh : r)));
                            } catch (_) {}
                          }}
                          style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#334155', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                        >
                          Refresh Route
                        </button>
                        {(retStatus === 'REQUESTED' || retStatus === 'UNDER_REVIEW') && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSellerConfirmReturn(ret)}
                              style={{ padding: '7px 14px', borderRadius: 8, border: 'none', background: '#7c3aed', color: '#fff', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                            >
                              {isBusy ? 'Confirming...' : 'Confirm Return'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSellerRejectReturn(ret)}
                              style={{ padding: '7px 14px', borderRadius: 8, border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                            >
                              Reject Return
                            </button>
                          </>
                        )}
                        {retStatus === 'APPROVED' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSellerReturnStep(ret, 'PICKUP_SCHEDULED')}
                            style={{ padding: '7px 14px', borderRadius: 8, border: 'none', background: '#2563eb', color: '#fff', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                          >
                            Schedule Return Pickup
                          </button>
                        )}
                        {retStatus === 'PICKUP_SCHEDULED' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSellerReturnStep(ret, 'RETURN_SHIPPED')}
                            style={{ padding: '7px 14px', borderRadius: 8, border: 'none', background: '#059669', color: '#fff', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                          >
                            Mark Return In Transit
                          </button>
                        )}
                        {(retStatus === 'RETURN_SHIPPED' || retStatus === 'PICKUP_COMPLETED') && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSellerReceiveReturn(ret)}
                            style={{ padding: '7px 14px', borderRadius: 8, border: 'none', background: '#16a34a', color: '#fff', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                          >
                            Confirm Return Received
                          </button>
                        )}
                        {(() => {
                          const isOnlineRet = getPaymentMeta(ord).isOnline;
                          const isRefunded = String(ret.refund_status || '').toUpperCase() === 'SUCCESS' || String(ord?.payment_status || '').toUpperCase() === 'REFUNDED';
                          if (isRefunded) {
                            return (
                              <span style={{ fontSize: 11.5, fontWeight: 800, padding: '6px 12px', borderRadius: 8, background: '#dcfce7', color: '#15803d' }}>
                                ✓ Refunded via Razorpay {ret.razorpay_refund_id ? `(${ret.razorpay_refund_id})` : ''}
                              </span>
                            );
                          }
                          if (isOnlineRet) {
                            if (ret.admin_refund_requested) {
                              return (
                                <span style={{ fontSize: 11.5, fontWeight: 800, padding: '6px 12px', borderRadius: 8, background: '#dbeafe', color: '#1d4ed8' }}>
                                  ✓ Sent to Admin for Razorpay Refund
                                </span>
                              );
                            }
                            if (['RECEIVED', 'COMPLETED'].includes(retStatus)) {
                              return (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleSellerRefundCustomer(ret, ord)}
                                  style={{ padding: '7px 14px', borderRadius: 8, border: 'none', background: '#2563eb', color: '#fff', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                                >
                                  {isBusy ? 'Sending...' : `Request Admin Razorpay Refund (₹${Number(ret.refund_amount ?? ord.total_price ?? ord.total_amount ?? 0).toFixed(2)})`}
                                </button>
                              );
                            }
                            return null;
                          }
                          if (['APPROVED', 'PICKUP_SCHEDULED', 'PICKUP_COMPLETED', 'RETURN_SHIPPED', 'RECEIVED', 'COMPLETED'].includes(retStatus)) {
                            return (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSellerRefundCustomer(ret, ord)}
                                style={{ padding: '7px 14px', borderRadius: 8, border: 'none', background: '#059669', color: '#fff', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                              >
                                {isBusy ? 'Refunding...' : `Refund Customer (₹${Number(ret.refund_amount ?? ord.total_price ?? ord.total_amount ?? 0).toFixed(2)})`}
                              </button>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )
      ) : mode === 'orders' && ordersSubTab === 'buyer' ? (
        buyerOrders.length === 0 ? (
          <p style={{ fontSize: 13, color: '#64748b' }}>You have not placed any marketplace orders yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {buyerOrders.map((ord) => {
              const amt = Number(ord.total_price ?? ord.total_amount ?? ord.unit_price ?? ord.price ?? 0);
              return (
                <div key={ord.id || ord.order_code} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, padding: 14, background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>#{ord.order_code || ord.id} — {ord.product_name}</div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                      Qty: {ord.quantity || 1} · ₹{amt.toLocaleString('en-IN')} · Status: <strong>{ord.status || ord.delivery_status}</strong>
                    </div>
                  </div>
                  <button type="button" onClick={() => navigate(`/order/${ord.id || ord.order_code}`)} style={{ background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                    Track Order →
                  </button>
                </div>
              );
            })}
          </div>
        )
      ) : !isSellerSubscribed ? (
        renderPlanLockCard(mode === 'dispatched' ? 'Dispatched & In Transit' : 'Customer Orders')
      ) : (
        <div>
          {/* Header & Period Analytics Overview */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 19, fontWeight: 900, color: '#0f172a' }}>
                {mode === 'dispatched' ? `Dispatched & In Transit (${dispatchedOrders.length})` : `Customer Orders (${sellerOrders.length})`}
              </h2>
              <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>
                {mode === 'dispatched'
                  ? 'Live parcel tracking numbers, courier partners & delivery completion'
                  : 'Incoming buyer orders, Online vs COD breakdown & fulfillment status'}
              </p>
            </div>

            {mode === 'orders' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {[
                  { key: 'all', label: 'All Time' },
                  { key: 'this_month', label: 'This Month' },
                  { key: 'this_year', label: 'This Year' },
                ].map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setAnalyticsPeriod(p.key)}
                    style={{
                      padding: '5px 11px',
                      borderRadius: 999,
                      border: 'none',
                      background: analyticsPeriod === p.key ? '#1e40af' : '#f1f5f9',
                      color: analyticsPeriod === p.key ? '#fff' : '#475569',
                      fontSize: 11.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mobile SellerOrdersModal Exact 4 Analytics Cards */}
          {mode === 'orders' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12, marginBottom: 18 }}>
              <div style={{ background: '#f8fafc', border: '1px solid #bfdbfe', borderRadius: 12, padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: '#1e3a8a' }}>Total Sales History</span>
                  <HiCube size={16} color="#2563eb" />
                </div>
                <div style={{ fontSize: 20, fontWeight: 900, color: '#0f172a', margin: '4px 0' }}>
                  ₹{analytics.totalSales.toFixed(2)}
                </div>
                <div style={{ fontSize: 11, color: '#64748b' }}>
                  History: {analytics.totalOrders} total · Net Active: ₹{Number(analytics.activeSales ?? 0).toFixed(2)}
                  {analytics.cancelledO > 0 && (
                    <span style={{ color: '#dc2626', fontWeight: 700 }}>
                      {' '}· {analytics.cancelledO} cancelled (₹{analytics.cancelledAmt.toFixed(0)})
                    </span>
                  )}
                </div>
              </div>

              <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: '#166534' }}>Online Paid (Prepaid) History</span>
                  <HiShieldCheck size={16} color="#15803d" />
                </div>
                <div style={{ fontSize: 20, fontWeight: 900, color: '#15803d', margin: '4px 0' }}>
                  ₹{analytics.onlinePaid.toFixed(2)}
                </div>
                <div style={{ fontSize: 11, color: '#15803d', fontWeight: 700 }}>
                  {analytics.onlineCount} Online Order{analytics.onlineCount === 1 ? '' : 's'}
                  {analytics.onlineCancelledCount > 0 ? ` (${analytics.onlineCancelledCount} cancelled)` : ''}
                </div>
              </div>

              <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: '#92400e' }}>COD History / To Collect</span>
                  <HiCash size={16} color="#b45309" />
                </div>
                <div style={{ fontSize: 20, fontWeight: 900, color: '#b45309', margin: '4px 0' }}>
                  ₹{analytics.codPending.toFixed(2)}
                </div>
                <div style={{ fontSize: 11, color: '#b45309', fontWeight: 700 }}>
                  {analytics.codCount} COD Order{analytics.codCount === 1 ? '' : 's'}
                  {analytics.codCancelledCount > 0 ? ` (${analytics.codCancelledCount} cancelled)` : ''}
                </div>
              </div>

              <div style={{ background: '#faf5ff', border: '1px solid #e9d5ff', borderRadius: 12, padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: '#6b21a8' }}>Order Pipeline</span>
                  <HiOutlineTruck size={16} color="#7e22ce" />
                </div>
                <div style={{ fontSize: 20, fontWeight: 900, color: '#7e22ce', margin: '4px 0' }}>
                  {analytics.totalOrders} Orders
                </div>
                <div style={{ fontSize: 11, color: '#7e22ce' }}>
                  {analytics.newO} New · {analytics.contactedO} Confirmed · {analytics.shippedO} Shipped · {analytics.deliveredO} Delivered
                </div>
              </div>
            </div>
          )}

          {/* Filter Tabs + Search Row */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(mode === 'dispatched'
                ? [
                    { key: 'ALL', label: `All Dispatched (${dispatchedCounts.all})` },
                    { key: 'IN_TRANSIT', label: `In Transit (${dispatchedCounts.inTransit})` },
                    { key: 'DELIVERED', label: `Delivered (${dispatchedCounts.delivered})` },
                  ]
                : [
                    { key: 'ALL', label: `All (${analytics.totalOrders})` },
                    { key: 'NEW', label: `New (${analytics.newO})` },
                    { key: 'CONTACTED', label: `Confirmed (${analytics.contactedO})` },
                    { key: 'SHIPPED', label: `Shipped (${analytics.shippedO})` },
                    { key: 'DELIVERED', label: `Delivered (${analytics.deliveredO})` },
                    { key: 'CANCELLED', label: `Cancelled (${analytics.cancelledO})` },
                  ]
              ).map((tab) => {
                const active = statusFilter === tab.key;
                const isRed = tab.key === 'CANCELLED';
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 999,
                      border: active ? 'none' : `1px solid ${isRed ? '#fecaca' : '#e2e8f0'}`,
                      background: active ? (isRed ? '#dc2626' : '#2563eb') : '#ffffff',
                      color: active ? '#ffffff' : isRed ? '#dc2626' : '#475569',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {mode === 'orders' && (
                <select
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value)}
                  style={{ padding: '7px 10px', borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12, fontWeight: 700, color: '#334155' }}
                >
                  <option value="ALL">All Payments</option>
                  <option value="ONLINE">Online Paid ({analytics.onlineCount})</option>
                  <option value="COD">COD ({analytics.codCount})</option>
                </select>
              )}

              <div style={{ position: 'relative', minWidth: 210 }}>
                <HiSearch size={14} color="#94a3b8" style={{ position: 'absolute', left: 10, top: 10 }} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={mode === 'dispatched' ? 'Search AWB, buyer, code...' : 'Search buyer, phone, code...'}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px 7px 30px', borderRadius: 9, border: '1px solid #cbd5e1', fontSize: 12.5 }}
                />
              </div>
            </div>
          </div>

          {/* Order Cards List */}
          {filteredList.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', background: '#f8fafc', borderRadius: 14, border: '1px dashed #cbd5e1' }}>
              <p style={{ margin: '0 0 6px', fontSize: 14, fontWeight: 700, color: '#334155' }}>
                {mode === 'dispatched' ? 'No Dispatched Parcels Yet' : 'No Matching Orders'}
              </p>
              <p style={{ margin: 0, fontSize: 12.5, color: '#64748b' }}>
                {mode === 'dispatched'
                  ? 'When you dispatch an order with a courier partner and AWB tracking number, it appears here.'
                  : 'Incoming buyer orders for your listed products will appear here automatically.'}
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {filteredList.map((ord) => {
                const stBadge = getStatusBadge(ord.status || ord.delivery_status);
                const pMeta = getPaymentMeta(ord);
                const normStatus = String(ord.status || ord.delivery_status || 'PLACED').toUpperCase();
                const isCancelled = normStatus === 'CANCELLED';
                const isDelivered = normStatus === 'DELIVERED';
                const totalAmt = Number(ord.total_price ?? ord.total_amount ?? 0);

                return (
                  <div
                    key={ord.id}
                    style={{
                      padding: 16,
                      background: isCancelled ? '#fef2f2' : '#ffffff',
                      borderRadius: 14,
                      border: `1px solid ${isCancelled ? '#fecaca' : '#e2e8f0'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    {/* Header: Code, Date & Status */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: 14.5, fontWeight: 900, color: '#0f172a' }}>
                          #{ord.order_code || ord.id}
                        </span>
                        <span style={{ fontSize: 11.5, color: '#64748b' }}>
                          {ord.created_at ? new Date(ord.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
                        </span>
                      </div>
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 800,
                          padding: '4px 10px',
                          borderRadius: 999,
                          background: stBadge.bg,
                          color: stBadge.color,
                          border: `1px solid ${stBadge.border}`,
                        }}
                      >
                        {stBadge.label}
                      </span>
                    </div>

                    {/* Payment Badge Strip */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '8px 12px', borderRadius: 10, background: pMeta.bg, border: `1px solid ${pMeta.border}` }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, color: pMeta.color }}>
                        {pMeta.isOnline ? <HiShieldCheck size={16} /> : <HiCash size={16} />}
                        <span>{pMeta.label}</span>
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 700, color: pMeta.color }}>{pMeta.hint}</span>
                    </div>

                    {/* Product Thumbnail + Details + Buyer */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
                      <div
                        onClick={() => openProductDetails(ord)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProductDetails(ord); } }}
                        title="Click to view product details"
                        style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'space-between', padding: 10, background: '#f8fafc', borderRadius: 10, cursor: 'pointer', border: '1px solid #e2e8f0' }}
                      >
                        <div style={{ display: 'flex', gap: 12, alignItems: 'center', minWidth: 0 }}>
                          {ord.product_image ? (
                            <img
                              src={formatMediaUrl(ord.product_image)}
                              alt={ord.product_name}
                              style={{ width: 60, height: 60, borderRadius: 8, objectFit: 'cover', flexShrink: 0, background: '#e2e8f0' }}
                            />
                          ) : (
                            <div style={{ width: 60, height: 60, borderRadius: 8, flexShrink: 0, background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', fontSize: 10, fontWeight: 700 }}>
                              No Img
                            </div>
                          )}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 13.5, fontWeight: 800, color: '#0f172a' }}>{ord.product_name || 'Product'}</div>
                            <div style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                              {ord.selected_size ? `Size: ${ord.selected_size} · ` : ''}
                              Qty: {ord.quantity || 1}
                            </div>
                            <div style={{ fontSize: 14, fontWeight: 900, color: '#2563eb', marginTop: 2 }}>
                              ₹{totalAmt.toFixed(2)}
                            </div>
                            {(Number(ord.commission_amount || 0) > 0 || Number(ord.commission_percent || 0) > 0) && (
                              <div style={{ fontSize: 11, fontWeight: 700, color: '#b45309', marginTop: 3 }}>
                                Admin Commission ({Number(ord.commission_percent || 0)}%): -₹{Number(ord.commission_amount || 0).toFixed(2)} · Your Net: ₹{Math.max(0, totalAmt - Number(ord.commission_amount || 0)).toFixed(2)}
                              </div>
                            )}
                            {pMeta.isOnline && ord.payout_status_label && !isCancelled && (
                              <div style={{ fontSize: 11, fontWeight: 800, color: ord.payout_status === 'RELEASED_TO_SELLER' ? '#15803d' : '#1d4ed8', marginTop: 3 }}>
                                ⏳ {ord.payout_status_label}
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openProductDetails(ord);
                          }}
                          style={{ padding: '6px 12px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', color: '#0f172a', fontSize: 11.5, fontWeight: 800, cursor: 'pointer', flexShrink: 0 }}
                        >
                          Details
                        </button>
                      </div>

                      <div style={{ padding: 10, background: '#f8fafc', borderRadius: 10, fontSize: 12.5 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                          <strong style={{ color: '#0f172a' }}>{ord.buyer_name || 'Customer'}</strong>
                          {ord.buyer_phone && (
                            <a href={`tel:${ord.buyer_phone}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#2563eb', fontWeight: 700, textDecoration: 'none' }}>
                              <HiPhone size={13} />
                              {ord.buyer_phone}
                            </a>
                          )}
                        </div>
                        <div style={{ color: '#475569', lineHeight: 1.5 }}>
                          {[ord.buyer_address, ord.buyer_city, ord.buyer_district, ord.buyer_pincode ? `PIN: ${ord.buyer_pincode}` : '']
                            .filter(Boolean)
                            .join(', ')}
                        </div>
                      </div>
                    </div>

                    {/* Courier Tracking Strip if set */}
                    {(ord.courier_partner || ord.tracking_number) && (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '8px 12px', background: '#f5f3ff', border: '1px solid #ddd6fe', borderRadius: 10, fontSize: 12 }}>
                        <div>
                          <strong style={{ color: '#5b21b6' }}>{ord.courier_partner || 'Courier'}</strong>
                          {ord.tracking_number && (
                            <span style={{ marginLeft: 8, fontFamily: 'monospace', fontWeight: 800, color: '#0f172a' }}>
                              AWB: {ord.tracking_number}
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          {ord.tracking_number && (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(ord.tracking_number);
                                setNoticeMsg(`AWB #${ord.tracking_number} copied!`);
                              }}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px', borderRadius: 6, border: '1px solid #c4b5fd', background: '#fff', color: '#6d28d9', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}
                            >
                              <HiClipboardCopy size={13} /> Copy AWB
                            </button>
                          )}
                          {ord.tracking_url && (
                            <a
                              href={ord.tracking_url}
                              target="_blank"
                              rel="noreferrer"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#2563eb', fontWeight: 700, textDecoration: 'none' }}
                            >
                              Track Link <HiExternalLink size={13} />
                            </a>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Cancellation Note & Return to Seller (RTO) if Cancelled */}
                    {isCancelled && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                          <span style={{ fontSize: 12, color: '#991b1b', fontWeight: 600 }}>
                            Cancellation Reason: {ord.cancellation_reason || 'Cancelled by buyer'}
                          </span>
                          <span style={{ fontSize: 11, fontWeight: 800, color: '#047857', background: '#ecfdf5', border: '1px solid #a7f3d0', padding: '2px 8px', borderRadius: 6 }}>
                            ✓ Stock Restored
                          </span>
                        </div>
                        {pMeta.isOnline && ['PAID', 'REFUND_PENDING'].includes(String(ord.payment_status || '').toUpperCase()) && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '8px 12px', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, fontSize: 12 }}>
                            <span style={{ color: '#1e40af', fontWeight: 700 }}>
                              {ord.admin_refund_requested
                                ? `Cancellation notice sent to Admin for Razorpay refund (₹${totalAmt.toFixed(2)}).`
                                : `Customer paid ₹${totalAmt.toFixed(2)} online (held in Admin wallet). Send cancellation info to Admin to refund via Razorpay:`}
                            </span>
                            {ord.admin_refund_requested ? (
                              <span style={{ fontSize: 11, fontWeight: 800, padding: '5px 10px', borderRadius: 8, background: '#dbeafe', color: '#1d4ed8' }}>
                                ✓ Sent to Admin for Refund
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={refundingOrderId === ord.id}
                                onClick={() => setRefundConfirmOrder(ord)}
                                style={{ padding: '6px 12px', borderRadius: 8, border: 'none', background: '#2563eb', color: '#fff', fontSize: 11.5, fontWeight: 800, cursor: refundingOrderId === ord.id ? 'wait' : 'pointer' }}
                              >
                                {refundingOrderId === ord.id ? 'Sending...' : 'Send Cancel Info to Admin'}
                              </button>
                            )}
                          </div>
                        )}
                        {pMeta.isOnline && String(ord.payment_status || '').toUpperCase() === 'REFUNDED' && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '8px 12px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 10, fontSize: 12 }}>
                            <span style={{ color: '#047857', fontWeight: 800 }}>
                              ✓ Refunded ₹{totalAmt.toFixed(2)} via Razorpay to customer&apos;s original account
                              {ord.razorpay_refund_id ? ` (Refund ID: ${ord.razorpay_refund_id})` : ''}
                            </span>
                          </div>
                        )}
                        {(ord.courier_partner || ord.tracking_number) && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '8px 12px', background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 10, fontSize: 12 }}>
                            <span style={{ color: '#9a3412', fontWeight: 700 }}>
                              Return to Seller (RTO):{' '}
                              {returnedToSellerIds.includes(String(ord.id))
                                ? 'Returned & Received by Seller'
                                : 'Parcel Returning to Seller via Courier'}
                            </span>
                            {!returnedToSellerIds.includes(String(ord.id)) && (
                              <button
                                type="button"
                                onClick={() => confirmRtoReceived(ord.id)}
                                style={{ padding: '4px 10px', borderRadius: 6, border: 'none', background: '#ea580c', color: '#fff', fontSize: 11, fontWeight: 800, cursor: 'pointer' }}
                              >
                                Confirm Return Received
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Buyer Return Request & Return Route Map (for Delivered Orders) */}
                    {returnsByOrderId[String(ord.id)] && (() => {
                      const ret = returnsByOrderId[String(ord.id)];
                      const retStatus = String(ret.return_status || ret.status || 'REQUESTED').toUpperCase();
                      const retSteps = [
                        { key: 'REQUESTED', label: 'Requested' },
                        { key: 'APPROVED', label: 'Confirmed' },
                        { key: 'PICKUP_SCHEDULED', label: 'Pickup' },
                        { key: 'RETURN_SHIPPED', label: 'In Transit' },
                        { key: 'COMPLETED', label: 'Returned' },
                      ];
                      const statusIdxMap = {
                        REQUESTED: 0,
                        UNDER_REVIEW: 0,
                        APPROVED: 1,
                        PICKUP_SCHEDULED: 2,
                        PICKUP_COMPLETED: 3,
                        RETURN_SHIPPED: 3,
                        RECEIVED: 4,
                        COMPLETED: 4,
                      };
                      const activeRetIdx = statusIdxMap[retStatus] ?? 0;
                      const isBusy = returnActionLoadingId === ret.id;
                      return (
                        <div style={{ padding: 12, background: '#faf5ff', border: '1px solid #ddd6fe', borderRadius: 10 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                            <div>
                              <strong style={{ color: '#6d28d9', fontSize: 12.5 }}>
                                Return Requested ({ret.return_number})
                              </strong>
                              <span style={{ marginLeft: 8, fontSize: 11.5, color: '#475569', fontWeight: 700 }}>
                                Reason: {String(ret.return_reason || '').replace(/_/g, ' ')}
                              </span>
                            </div>
                            <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: '#ede9fe', color: '#5b21b6' }}>
                              {retStatus.replace(/_/g, ' ')}
                            </span>
                          </div>
                          {ret.description && (
                            <div style={{ fontSize: 12, color: '#475569', marginBottom: 8 }}>{ret.description}</div>
                          )}

                          {/* Seller Return Route Map */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                            {retSteps.map((rs, idx) => {
                              const passed = activeRetIdx >= idx;
                              return (
                                <React.Fragment key={rs.key}>
                                  <span
                                    style={{
                                      fontSize: 11,
                                      fontWeight: 800,
                                      padding: '3px 8px',
                                      borderRadius: 999,
                                      background: passed ? '#7c3aed' : '#fff',
                                      color: passed ? '#fff' : '#94a3b8',
                                      border: passed ? 'none' : '1px solid #cbd5e1',
                                    }}
                                  >
                                    {passed ? '✓ ' : ''}{rs.label}
                                  </span>
                                  {idx < retSteps.length - 1 && (
                                    <span style={{ color: activeRetIdx > idx ? '#7c3aed' : '#cbd5e1', fontWeight: 900 }}>→</span>
                                  )}
                                </React.Fragment>
                              );
                            })}
                          </div>

                          {/* Seller Return Action Buttons */}
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            {(retStatus === 'REQUESTED' || retStatus === 'UNDER_REVIEW') && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSellerConfirmReturn(ret)}
                                style={{ padding: '6px 12px', borderRadius: 8, border: 'none', background: '#7c3aed', color: '#fff', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                              >
                                {isBusy ? 'Confirming...' : 'Confirm Return'}
                              </button>
                            )}
                            {retStatus === 'APPROVED' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSellerReturnStep(ret, 'PICKUP_SCHEDULED')}
                                style={{ padding: '6px 12px', borderRadius: 8, border: 'none', background: '#2563eb', color: '#fff', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                              >
                                Schedule Return Pickup
                              </button>
                            )}
                            {retStatus === 'PICKUP_SCHEDULED' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSellerReturnStep(ret, 'RETURN_SHIPPED')}
                                style={{ padding: '6px 12px', borderRadius: 8, border: 'none', background: '#059669', color: '#fff', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                              >
                                Mark Return In Transit
                              </button>
                            )}
                            {(retStatus === 'RETURN_SHIPPED' || retStatus === 'PICKUP_COMPLETED') && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleSellerReturnStep(ret, 'COMPLETED')}
                                style={{ padding: '6px 12px', borderRadius: 8, border: 'none', background: '#16a34a', color: '#fff', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                              >
                                Confirm Return Received
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Action Buttons Strip */}
                    {!isCancelled && (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 }}>
                        <button
                          type="button"
                          onClick={() => openSellerOrderChat(ord)}
                          title="Customer Messages / Grievance Chat"
                          style={{ position: 'relative', padding: '7px 12px', borderRadius: 8, border: unreadMsgCounts[String(ord.id)] > 0 ? '1px solid #ef4444' : '1px solid #bfdbfe', background: unreadMsgCounts[String(ord.id)] > 0 ? '#fef2f2' : '#eff6ff', color: unreadMsgCounts[String(ord.id)] > 0 ? '#b91c1c' : '#1d4ed8', fontSize: 12, fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                        >
                          <HiChatAlt2 size={15} /> Messages
                          {unreadMsgCounts[String(ord.id)] > 0 && (
                            <span style={{ background: '#dc2626', color: '#fff', fontSize: 10.5, fontWeight: 900, padding: '1px 6px', borderRadius: 999 }}>
                              {unreadMsgCounts[String(ord.id)]}
                            </span>
                          )}
                        </button>
                        {normStatus === 'PLACED' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(ord.id, 'CONFIRMED')}
                            style={{ padding: '7px 13px', borderRadius: 8, border: 'none', background: '#2563eb', color: '#fff', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                          >
                            Confirm Order
                          </button>
                        )}
                        {!isDelivered && normStatus !== 'PLACED' && (
                          <button
                            type="button"
                            onClick={() => openDispatchModal(ord)}
                            style={{ padding: '7px 13px', borderRadius: 8, border: 'none', background: '#059669', color: '#fff', fontSize: 12, fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                          >
                            <HiOutlineTruck size={14} />
                            {ord.tracking_number ? 'Edit Courier / AWB' : 'Dispatch Order'}
                          </button>
                        )}
                        {(normStatus === 'SHIPPED' || normStatus === 'OUT_FOR_DELIVERY') && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(ord.id, 'DELIVERED')}
                            style={{ padding: '7px 13px', borderRadius: 8, border: 'none', background: '#16a34a', color: '#fff', fontSize: 12, fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                          >
                            <HiCheckCircle size={14} /> Mark Delivered
                          </button>
                        )}
                        {!getPaymentMeta(ord).isOnline && String(ord.payment_status || '').toUpperCase() !== 'PAID' && (
                          <button
                            type="button"
                            onClick={() => handleMarkCodPaid(ord)}
                            style={{ padding: '7px 13px', borderRadius: 8, border: '1px solid #fde68a', background: '#fffbeb', color: '#b45309', fontSize: 12, fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                          >
                            <HiCash size={14} /> Mark COD Paid
                          </button>
                        )}
                        {isDelivered && !returnsByOrderId[String(ord.id)] && (
                          <button
                            type="button"
                            onClick={() => handleSellerInitiateReturn(ord)}
                            style={{ padding: '7px 13px', borderRadius: 8, border: '1px solid #ddd6fe', background: '#f5f3ff', color: '#6d28d9', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}
                          >
                            Initiate Return
                          </button>
                        )}
                        {mode === 'dispatched' && (
                          <button
                            type="button"
                            onClick={() => openWhatsAppTracking(ord)}
                            style={{ padding: '7px 13px', borderRadius: 8, border: 'none', background: '#15803d', color: '#fff', fontSize: 12, fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                          >
                            <FaWhatsapp size={14} /> WhatsApp Tracking
                          </button>
                        )}
                        {!isDelivered && normStatus !== 'SHIPPED' && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelModalOrder(ord);
                              setCancelReasonId(CANCELLATION_REASONS[0].id);
                              setCancelReasonText(CANCELLATION_REASONS[0].text);
                            }}
                            style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontSize: 12, fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          >
                            <HiXCircle size={14} /> Cancel
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Courier Dispatch Modal */}
      {dispatchModalOrder && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 99999, background: 'rgba(15,23,42,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <form onSubmit={handleDispatchSubmit} style={{ background: '#fff', borderRadius: 16, padding: 24, maxWidth: 460, width: '100%' }}>
            <h3 style={{ margin: '0 0 14px', fontSize: 17, fontWeight: 900, color: '#0f172a' }}>
              Dispatch Order #{dispatchModalOrder.order_code || dispatchModalOrder.id}
            </h3>

            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Courier Partner *</label>
            <select
              value={dispatchForm.courier_partner}
              onChange={(e) => {
                const chosen = e.target.value;
                const matched = COURIER_PARTNERS.find((c) => c.name === chosen);
                setDispatchForm((prev) => ({
                  ...prev,
                  courier_partner: chosen,
                  tracking_url: matched?.defaultUrl || prev.tracking_url,
                }));
              }}
              style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', marginBottom: 10 }}
            >
              {COURIER_PARTNERS.map((c) => (
                <option key={c.name} value={c.name}>{c.name}</option>
              ))}
            </select>

            {dispatchForm.courier_partner === 'Others' && (
              <>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Custom Courier Partner Name *</label>
                <input
                  type="text"
                  required
                  placeholder="Enter courier partner name..."
                  value={dispatchForm.custom_courier}
                  onChange={(e) => setDispatchForm({ ...dispatchForm, custom_courier: e.target.value })}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', marginBottom: 10 }}
                />
              </>
            )}

            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Tracking Number / AWB *</label>
            <input
              type="text"
              required
              minLength={3}
              placeholder="e.g. EK123456789IN"
              value={dispatchForm.tracking_number}
              onChange={(e) => setDispatchForm({ ...dispatchForm, tracking_number: e.target.value })}
              style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', marginBottom: 10 }}
            />

            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Live Tracking URL (Optional)</label>
            <input
              type="url"
              placeholder="https://..."
              value={dispatchForm.tracking_url}
              onChange={(e) => setDispatchForm({ ...dispatchForm, tracking_url: e.target.value })}
              style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', marginBottom: 10 }}
            />

            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Note for Buyer (Optional)</label>
            <input
              type="text"
              placeholder="Dispatched via courier..."
              value={dispatchForm.note}
              onChange={(e) => setDispatchForm({ ...dispatchForm, note: e.target.value })}
              style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', marginBottom: 16 }}
            />

            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" onClick={() => setDispatchModalOrder(null)} style={{ flex: 1, padding: 10, borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                Cancel
              </button>
              <button type="submit" disabled={dispatching} style={{ flex: 1.4, padding: 10, borderRadius: 8, border: 'none', background: '#059669', color: '#fff', fontWeight: 800, cursor: 'pointer' }}>
                {dispatching ? 'Saving...' : 'Mark Dispatched →'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cancel Order Reason Modal */}
      {cancelModalOrder && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 99999, background: 'rgba(15,23,42,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <form onSubmit={handleCancelOrderSubmit} style={{ background: '#fff', borderRadius: 16, padding: 24, maxWidth: 460, width: '100%' }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 17, fontWeight: 900, color: '#dc2626' }}>
              Cancel Order #{cancelModalOrder.order_code || cancelModalOrder.id}
            </h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              {CANCELLATION_REASONS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setCancelReasonId(r.id);
                    setCancelReasonText(r.text);
                  }}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 8,
                    border: `1px solid ${cancelReasonId === r.id ? '#dc2626' : '#cbd5e1'}`,
                    background: cancelReasonId === r.id ? '#fef2f2' : '#fff',
                    color: cancelReasonId === r.id ? '#dc2626' : '#334155',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <textarea
              required
              rows={3}
              value={cancelReasonText}
              onChange={(e) => setCancelReasonText(e.target.value)}
              placeholder="Reason for cancelling order (restores product stock)..."
              style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, marginBottom: 14 }}
            />
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" onClick={() => setCancelModalOrder(null)} style={{ flex: 1, padding: 10, borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                Keep Order
              </button>
              <button type="submit" disabled={cancelling} style={{ flex: 1.4, padding: 10, borderRadius: 8, border: 'none', background: '#dc2626', color: '#fff', fontWeight: 800, cursor: 'pointer' }}>
                {cancelling ? 'Cancelling...' : 'Confirm Cancel & Restore Stock'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Order Grievance / Customer Chat Modal */}
      {orderChatModal && (
        <div
          onClick={() => setOrderChatModal(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: '#fff', borderRadius: 16, width: '100%', maxWidth: 480, height: 520, maxHeight: '88vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 50px rgba(0,0,0,0.25)', overflow: 'hidden' }}
          >
            <div style={{ padding: '14px 18px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 900, color: '#0f172a' }}>
                  Customer Order Messages
                </h3>
                <div style={{ fontSize: 11.5, color: '#64748b' }}>
                  #{orderChatModal.order?.order_code || orderChatModal.order?.id} · {orderChatModal.order?.buyer_name || 'Customer'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOrderChatModal(null)}
                style={{ border: 'none', background: 'transparent', fontSize: 18, fontWeight: 800, cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 10, background: '#f1f5f9' }}>
              {orderChatModal.loading ? (
                <div style={{ textAlign: 'center', color: '#64748b', fontSize: 13, marginTop: 24 }}>Loading messages...</div>
              ) : (orderChatModal.messages || []).length === 0 ? (
                <div style={{ textAlign: 'center', color: '#64748b', fontSize: 13, marginTop: 24 }}>
                  No customer messages for this order yet.
                </div>
              ) : (
                orderChatModal.messages.map((m) => {
                  const isSeller = String(m.sender_role || '').toUpperCase() === 'SELLER';
                  return (
                    <div key={m.id} style={{ alignSelf: isSeller ? 'flex-end' : 'flex-start', maxWidth: '82%' }}>
                      <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748b', marginBottom: 2, textAlign: isSeller ? 'right' : 'left' }}>
                        {isSeller ? 'You (Seller)' : (m.sender_name || 'Customer')}
                      </div>
                      <div
                        style={{
                          padding: '9px 12px',
                          borderRadius: 12,
                          background: isSeller ? '#059669' : '#fff',
                          color: isSeller ? '#fff' : '#0f172a',
                          border: isSeller ? 'none' : '1px solid #e2e8f0',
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
                      <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2, textAlign: isSeller ? 'right' : 'left' }}>
                        {m.created_at ? new Date(m.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {orderChatModal.error && (
              <div style={{ padding: '6px 16px', background: '#fef2f2', color: '#b91c1c', fontSize: 12, fontWeight: 600 }}>
                {orderChatModal.error}
              </div>
            )}

            {Array.isArray(orderChatModal.media) && orderChatModal.media.length > 0 && (
              <div style={{ padding: '8px 12px', borderTop: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {orderChatModal.media.map((att, idx) => (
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
                      onClick={() => setOrderChatModal((prev) => (prev ? { ...prev, media: prev.media.filter((_, i) => i !== idx) } : prev))}
                      style={{ position: 'absolute', top: -6, right: -6, width: 18, height: 18, borderRadius: 999, border: 'none', background: '#ef4444', color: '#fff', fontSize: 10, fontWeight: 900, cursor: 'pointer' }}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleSendSellerOrderChat} style={{ padding: 12, borderTop: '1px solid #e2e8f0', display: 'flex', gap: 8, alignItems: 'center', background: '#fff' }}>
              <label
                title="Attach photo or video"
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '9px 10px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#f8fafc', color: '#334155', cursor: orderChatModal.uploading ? 'wait' : 'pointer' }}
              >
                <HiPhotograph size={18} />
                <input
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  disabled={orderChatModal.uploading}
                  onChange={handleSellerChatMediaSelect}
                  style={{ display: 'none' }}
                />
              </label>
              <input
                type="text"
                value={orderChatModal.input}
                onChange={(e) => setOrderChatModal((prev) => (prev ? { ...prev, input: e.target.value } : prev))}
                placeholder={orderChatModal.uploading ? 'Uploading media...' : 'Reply to customer...'}
                style={{ flex: 1, padding: '9px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 13 }}
              />
              <button
                type="submit"
                disabled={orderChatModal.sending || orderChatModal.uploading || (!orderChatModal.input.trim() && !(orderChatModal.media || []).length)}
                style={{ padding: '9px 16px', borderRadius: 10, border: 'none', background: '#059669', color: '#fff', fontSize: 13, fontWeight: 800, cursor: 'pointer', opacity: orderChatModal.sending || orderChatModal.uploading || (!orderChatModal.input.trim() && !(orderChatModal.media || []).length) ? 0.6 : 1 }}
              >
                {orderChatModal.sending ? '...' : 'Reply'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Product Details Modal */}
      {productDetailModal && (() => {
        const { order: ord, product: prod, loading, activeImgIdx = 0 } = productDetailModal;
        const rawImages = Array.isArray(prod?.images) && prod.images.length > 0
          ? prod.images
          : ord?.product_image
          ? [ord.product_image]
          : [];
        const activeImg = rawImages[activeImgIdx] || rawImages[0];
        const unitPrice = Number(prod?.price ?? ord?.unit_price ?? (Number(ord?.total_price ?? ord?.total_amount ?? 0) / Math.max(1, Number(ord?.quantity || 1))));
        const mrpPrice = Number(prod?.mrp ?? prod?.original_price ?? 0);
        const sizes = Array.isArray(prod?.sizes) ? prod.sizes : [];
        const pid = prod?.id || ord?.product_id;

        return (
          <div
            onClick={() => setProductDetailModal(null)}
            style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ background: '#fff', borderRadius: 16, width: '100%', maxWidth: 540, maxHeight: '90vh', overflowY: 'auto', padding: 22, boxShadow: '0 20px 50px rgba(0,0,0,0.22)' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: '#0f172a' }}>
                  Product Details
                </h3>
                <button
                  type="button"
                  onClick={() => setProductDetailModal(null)}
                  style={{ border: 'none', background: 'transparent', fontSize: 18, fontWeight: 800, cursor: 'pointer', color: '#64748b' }}
                >
                  ✕
                </button>
              </div>

              <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', flexWrap: 'wrap', marginBottom: 14 }}>
                <div style={{ width: 120, flexShrink: 0 }}>
                  {activeImg ? (
                    <img
                      src={formatMediaUrl(activeImg)}
                      alt={prod?.name || ord?.product_name || 'Product'}
                      style={{ width: 120, height: 120, borderRadius: 12, objectFit: 'cover', background: '#f1f5f9', border: '1px solid #e2e8f0' }}
                    />
                  ) : (
                    <div style={{ width: 120, height: 120, borderRadius: 12, background: '#f1f5f9', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: 12, fontWeight: 700 }}>
                      No Image
                    </div>
                  )}
                  {rawImages.length > 1 && (
                    <div style={{ display: 'flex', gap: 4, marginTop: 6, flexWrap: 'wrap' }}>
                      {rawImages.slice(0, 4).map((imgUrl, i) => (
                        <img
                          key={i}
                          src={formatMediaUrl(imgUrl)}
                          alt=""
                          onClick={() => setProductDetailModal((prev) => (prev ? { ...prev, activeImgIdx: i } : prev))}
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: 6,
                            objectFit: 'cover',
                            cursor: 'pointer',
                            border: i === activeImgIdx ? '2px solid #2563eb' : '1px solid #cbd5e1',
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ fontSize: 16, fontWeight: 900, color: '#0f172a' }}>
                    {prod?.name || ord?.product_name || 'Product'}
                  </div>
                  {(prod?.category || prod?.brand) && (
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 3 }}>
                      {[prod?.category, prod?.brand].filter(Boolean).join(' · ')}
                    </div>
                  )}
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 8 }}>
                    <span style={{ fontSize: 18, fontWeight: 900, color: '#2563eb' }}>₹{unitPrice.toFixed(2)}</span>
                    {mrpPrice > unitPrice && (
                      <span style={{ fontSize: 12.5, color: '#94a3b8', textDecoration: 'line-through' }}>₹{mrpPrice.toFixed(2)}</span>
                    )}
                  </div>
                  {loading ? (
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 8 }}>Loading full product info...</div>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                      {prod?.stock_quantity !== undefined && prod?.stock_quantity !== null && (
                        <span style={{ fontSize: 11, fontWeight: 800, padding: '3px 8px', borderRadius: 999, background: Number(prod.stock_quantity) > 0 ? '#dcfce7' : '#fee2e2', color: Number(prod.stock_quantity) > 0 ? '#15803d' : '#b91c1c' }}>
                          Stock: {prod.stock_quantity}
                        </span>
                      )}
                      {prod?.sku && (
                        <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999, background: '#f1f5f9', color: '#475569' }}>
                          SKU: {prod.sku}
                        </span>
                      )}
                      {sizes.length > 0 && (
                        <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999, background: '#eff6ff', color: '#1d4ed8' }}>
                          Sizes: {sizes.join(', ')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {prod?.description && (
                <div style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: 12.5, color: '#334155', lineHeight: 1.55, marginBottom: 14 }}>
                  <strong style={{ display: 'block', marginBottom: 4, color: '#0f172a' }}>Description</strong>
                  {prod.description}
                </div>
              )}

              {Array.isArray(prod?.highlights) && prod.highlights.length > 0 && (
                <div style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: 14 }}>
                  <strong style={{ display: 'block', marginBottom: 8, fontSize: 13, color: '#0f172a' }}>Product Highlights</strong>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px 16px' }}>
                    {prod.highlights.map((hl, idx) => (
                      <div key={idx}>
                        {hl?.label && (
                          <div style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>{hl.label}</div>
                        )}
                        {hl?.value && (
                          <div style={{ fontSize: 12.5, color: '#0f172a', fontWeight: 700 }}>{hl.value}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {Array.isArray(prod?.additional_details) && prod.additional_details.length > 0 && (
                <div style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: 14 }}>
                  <strong style={{ display: 'block', marginBottom: 8, fontSize: 13, color: '#0f172a' }}>Additional Details</strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {prod.additional_details.map((det, idx) => (
                      <div
                        key={idx}
                        style={{ display: 'grid', gridTemplateColumns: 'minmax(110px, 40%) 1fr', gap: 10, alignItems: 'baseline', fontSize: 12.5 }}
                      >
                        <span style={{ fontWeight: 700, color: '#475569' }}>{det?.label}</span>
                        <span style={{ fontWeight: 500, color: '#0f172a' }}>{det?.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ padding: 12, borderRadius: 10, background: '#f0fdf4', border: '1px solid #bbf7d0', fontSize: 12.5, color: '#065f46', display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 16 }}>
                <div><strong>Order:</strong> #{ord?.order_code || ord?.id}</div>
                <div><strong>Ordered Qty:</strong> {ord?.quantity || 1}{ord?.selected_size ? ` · Size: ${ord.selected_size}` : ''}</div>
                <div><strong>Order Total:</strong> ₹{Number(ord?.total_price ?? ord?.total_amount ?? 0).toFixed(2)}</div>
                {(Number(ord?.commission_amount || 0) > 0 || Number(ord?.commission_percent || 0) > 0) && (
                  <>
                    <div><strong>Admin Commission ({Number(ord?.commission_percent || 0)}%):</strong> -₹{Number(ord?.commission_amount || 0).toFixed(2)}</div>
                    <div><strong>Your Net Payout:</strong> ₹{Math.max(0, Number(ord?.total_price ?? ord?.total_amount ?? 0) - Number(ord?.commission_amount || 0)).toFixed(2)}</div>
                  </>
                )}
                <div><strong>Payment:</strong> {getPaymentMeta(ord).label}</div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
                {pid && typeof navigate === 'function' && (
                  <button
                    type="button"
                    onClick={() => {
                      setProductDetailModal(null);
                      navigate(`/product/${pid}`);
                    }}
                    style={{ padding: '9px 14px', borderRadius: 10, border: 'none', background: '#2563eb', color: '#fff', fontSize: 12.5, fontWeight: 800, cursor: 'pointer' }}
                  >
                    Open Product Page
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setProductDetailModal(null)}
                  style={{ padding: '9px 16px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#fff', color: '#334155', fontSize: 12.5, fontWeight: 800, cursor: 'pointer' }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Transaction Details Modal */}
      {selectedWalletTxn && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ background: '#fff', borderRadius: 16, width: '100%', maxWidth: 460, padding: 22, boxShadow: '0 20px 50px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: '#0f172a' }}>Transaction Details</h3>
              <button type="button" onClick={() => setSelectedWalletTxn(null)} style={{ border: 'none', background: 'transparent', fontSize: 18, fontWeight: 800, cursor: 'pointer', color: '#64748b' }}>✕</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
              <div style={{ padding: 12, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 700, color: '#475569' }}>Amount</span>
                <strong style={{ fontSize: 18, color: selectedWalletTxn.direction === 'DEBIT' ? '#dc2626' : '#059669' }}>
                  ₹{Number(selectedWalletTxn.amount || 0).toFixed(2)}
                </strong>
              </div>
              <div><strong>Type:</strong> {selectedWalletTxn.badge}</div>
              <div><strong>Payment Method:</strong> {selectedWalletTxn.paymentMethod} ({selectedWalletTxn.paymentStatus})</div>
              {selectedWalletTxn.referenceId && <div><strong>Reference:</strong> {selectedWalletTxn.referenceId}</div>}
              {selectedWalletTxn.createdAt && (
                <div><strong>Date:</strong> {new Date(selectedWalletTxn.createdAt).toLocaleString('en-IN')}</div>
              )}
              {selectedWalletTxn.order && (
                <div style={{ padding: 12, borderRadius: 10, background: '#f0fdf4', border: '1px solid #bbf7d0', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div><strong>Order:</strong> #{selectedWalletTxn.order.order_code || selectedWalletTxn.order.id}</div>
                  <div><strong>Product:</strong> {selectedWalletTxn.order.product_name} (Qty: {selectedWalletTxn.order.quantity || 1})</div>
                  {(Number(selectedWalletTxn.order.commission_amount || 0) > 0 || Number(selectedWalletTxn.order.commission_percent || 0) > 0) && (
                    <div>
                      <strong>Admin Commission ({Number(selectedWalletTxn.order.commission_percent || 0)}%):</strong> -₹{Number(selectedWalletTxn.order.commission_amount || 0).toFixed(2)} (Net: ₹{Math.max(0, Number(selectedWalletTxn.order.total_price ?? selectedWalletTxn.order.total_amount ?? 0) - Number(selectedWalletTxn.order.commission_amount || 0)).toFixed(2)})
                    </div>
                  )}
                  <div><strong>Customer:</strong> {selectedWalletTxn.order.buyer_name || 'Customer'} {selectedWalletTxn.order.buyer_phone ? `(${selectedWalletTxn.order.buyer_phone})` : ''}</div>
                  {selectedWalletTxn.order.buyer_address && (
                    <div><strong>Address:</strong> {[selectedWalletTxn.order.buyer_address, selectedWalletTxn.order.buyer_city, selectedWalletTxn.order.buyer_district].filter(Boolean).join(', ')}</div>
                  )}
                </div>
              )}
              {selectedWalletTxn.direction === 'PENDING_COD' && selectedWalletTxn.order && (
                <button
                  type="button"
                  onClick={async () => {
                    await handleMarkCodPaid(selectedWalletTxn.order);
                    setSelectedWalletTxn(null);
                  }}
                  style={{ marginTop: 4, padding: 10, borderRadius: 8, border: 'none', background: '#b45309', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
                >
                  Mark COD Paid &amp; Credit Wallet
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Connect Bank Account & Wallet Withdrawal Modal */}
      {showBankModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.55)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ background: '#fff', borderRadius: 16, width: '100%', maxWidth: 460, padding: 22, boxShadow: '0 20px 50px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: '#0f172a' }}>
                Seller Bank &amp; Wallet Withdrawals
              </h3>
              <button
                type="button"
                onClick={() => setShowBankModal(false)}
                style={{ border: 'none', background: 'transparent', fontSize: 18, fontWeight: 800, cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <button
                type="button"
                onClick={() => { setBankModalTab('bank'); setBankModalMsg({ type: '', text: '' }); }}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: 'none',
                  background: bankModalTab === 'bank' ? '#1e40af' : '#f1f5f9',
                  color: bankModalTab === 'bank' ? '#fff' : '#334155',
                  fontSize: 12.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                {bankDetails ? 'Connected Bank ✓' : 'Connect Bank Account'}
              </button>
              <button
                type="button"
                onClick={() => { setBankModalTab('withdraw'); setBankModalMsg({ type: '', text: '' }); }}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: 'none',
                  background: bankModalTab === 'withdraw' ? '#059669' : '#f1f5f9',
                  color: bankModalTab === 'withdraw' ? '#fff' : '#334155',
                  fontSize: 12.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Withdraw to Bank
              </button>
            </div>

            {bankModalMsg.text && (
              <div
                style={{
                  padding: '9px 12px',
                  borderRadius: 8,
                  marginBottom: 12,
                  fontSize: 12.5,
                  fontWeight: 700,
                  background: bankModalMsg.type === 'success' ? '#ecfdf5' : '#fef2f2',
                  color: bankModalMsg.type === 'success' ? '#047857' : '#dc2626',
                  border: `1px solid ${bankModalMsg.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
                }}
              >
                {bankModalMsg.text}
              </div>
            )}

            {bankModalTab === 'bank' ? (
              <form onSubmit={handleSaveBankDetails}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Account Holder Name</label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={bankForm.account_holder_name}
                      onChange={(e) => setBankForm({ ...bankForm, account_holder_name: e.target.value })}
                      placeholder="Full name as on bank passbook"
                      style={{ width: '100%', boxSizing: 'border-box', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Bank Name</label>
                    <input
                      type="text"
                      required
                      value={bankForm.bank_name}
                      onChange={(e) => setBankForm({ ...bankForm, bank_name: e.target.value })}
                      placeholder="e.g. State Bank of India, Federal Bank"
                      style={{ width: '100%', boxSizing: 'border-box', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Account Number</label>
                    <input
                      type="text"
                      required
                      minLength={9}
                      maxLength={18}
                      value={bankForm.account_number}
                      onChange={(e) => setBankForm({ ...bankForm, account_number: e.target.value })}
                      placeholder="9-18 digit account number"
                      style={{ width: '100%', boxSizing: 'border-box', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>IFSC Code</label>
                      <input
                        type="text"
                        required
                        minLength={11}
                        maxLength={11}
                        value={bankForm.ifsc_code}
                        onChange={(e) => setBankForm({ ...bankForm, ifsc_code: e.target.value.toUpperCase() })}
                        placeholder="SBIN0001234"
                        style={{ width: '100%', boxSizing: 'border-box', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13, textTransform: 'uppercase' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>UPI ID (Optional)</label>
                      <input
                        type="text"
                        value={bankForm.upi_id}
                        onChange={(e) => setBankForm({ ...bankForm, upi_id: e.target.value })}
                        placeholder="name@upi"
                        style={{ width: '100%', boxSizing: 'border-box', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={savingBank}
                    style={{ marginTop: 6, padding: 11, borderRadius: 8, border: 'none', background: '#1e40af', color: '#fff', fontWeight: 800, fontSize: 13, cursor: 'pointer' }}
                  >
                    {savingBank ? 'Saving...' : 'Save & Connect Bank Account'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleWithdrawSubmit}>
                <div style={{ padding: 12, borderRadius: 10, background: '#f0fdf4', border: '1px solid #bbf7d0', marginBottom: 12 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#166534' }}>Available Wallet Balance</div>
                  <div style={{ fontSize: 22, fontWeight: 900, color: '#047857' }}>
                    ₹{Number(walletSummary?.balance ?? 0).toFixed(2)}
                  </div>
                </div>
                {bankDetails ? (
                  <div style={{ padding: 10, borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: 12, marginBottom: 12 }}>
                    <strong>{bankDetails.bank_name}</strong> · {bankDetails.account_holder_name}
                    <div style={{ color: '#64748b', marginTop: 2 }}>
                      A/C: {bankDetails.account_number} · IFSC: {bankDetails.ifsc_code}
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: 10, borderRadius: 8, background: '#fff7ed', border: '1px solid #fed7aa', fontSize: 12, color: '#9a3412', marginBottom: 12 }}>
                    No bank account connected yet. Switch to "Connect Bank Account" tab first.
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Withdraw Amount (₹)</label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      required
                      value={withdrawAmount}
                      onChange={(e) => setWithdrawAmount(e.target.value)}
                      placeholder="Enter amount (min ₹1)"
                      style={{ width: '100%', boxSizing: 'border-box', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 4 }}>Payout Mode</label>
                    <select
                      value={payoutMode}
                      onChange={(e) => setPayoutMode(e.target.value)}
                      style={{ width: '100%', boxSizing: 'border-box', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 13 }}
                    >
                      <option value="IMPS">IMPS (Instant)</option>
                      <option value="NEFT">NEFT</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={withdrawing || !bankDetails}
                    style={{ marginTop: 6, padding: 11, borderRadius: 8, border: 'none', background: '#059669', color: '#fff', fontWeight: 800, fontSize: 13, cursor: 'pointer', opacity: !bankDetails ? 0.6 : 1 }}
                  >
                    {withdrawing ? 'Submitting...' : 'Withdraw to Bank Account'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* COD Commission Confirmation Modal */}
      {codConfirmModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              padding: 22,
              width: '100%',
              maxWidth: 420,
              boxShadow: '0 20px 50px rgba(0,0,0,0.2)',
            }}
          >
            <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 900, color: '#0f172a' }}>
              Confirm COD Commission Payment
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
              {codConfirmModal.mode === 'all' ? (
                <>
                  Pay all eligible COD commissions (return window completed) totaling{' '}
                  <strong style={{ color: '#0f172a' }}>
                    ₹{Number(codConfirmModal.eligibleTotal ?? codCommData.pending_total ?? 0).toFixed(2)}
                  </strong>{' '}
                  ({codConfirmModal.eligibleCount ?? codCommData.pending_count ?? 0} orders) to Admin via Razorpay?
                </>
              ) : (
                <>
                  Pay COD commission of{' '}
                  <strong style={{ color: '#0f172a' }}>
                    ₹{Number(codConfirmModal.item?.commission_amount || 0).toFixed(2)}
                  </strong>{' '}
                  for order{' '}
                  <strong>#{codConfirmModal.item?.order_code}</strong> (
                  {codConfirmModal.item?.product_name || 'Product'}) to Admin via Razorpay?
                </>
              )}
            </p>
            <div style={{ padding: '10px 12px', borderRadius: 10, background: '#fffbeb', border: '1px solid #fde68a', fontSize: 12, color: '#92400e', marginBottom: 16 }}>
              Razorpay Checkout will open to pay Admin&apos;s E-Commerce Product Commissions account directly. Admin can verify the Razorpay payment ID.
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                disabled={payingAllCod || Boolean(payingCodOrderId)}
                onClick={() => setCodConfirmModal(null)}
                style={{
                  padding: '9px 16px',
                  borderRadius: 10,
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  color: '#334155',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={payingAllCod || Boolean(payingCodOrderId)}
                onClick={async () => {
                  const current = codConfirmModal;
                  setCodConfirmModal(null);
                  if (current.mode === 'all') {
                    await handlePayAllCodCommissions();
                  } else if (current.item) {
                    await handlePaySingleCodCommission(current.item);
                  }
                }}
                style={{
                  padding: '9px 16px',
                  borderRadius: 10,
                  border: 'none',
                  background: '#059669',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Confirm &amp; Open Razorpay ₹
                {codConfirmModal.mode === 'all'
                  ? Number(codConfirmModal.eligibleTotal ?? codCommData.pending_total ?? 0).toFixed(2)
                  : Number(codConfirmModal.item?.commission_amount || 0).toFixed(2)}
              </button>
            </div>
          </div>
        </div>
      )}

      {refundConfirmOrder && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: 16,
          }}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              padding: 22,
              width: '100%',
              maxWidth: 420,
              boxShadow: '0 20px 50px rgba(0,0,0,0.2)',
            }}
          >
            <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 900, color: '#0f172a' }}>
              Send Cancellation Info to Admin
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
              Notify Admin to refund{' '}
              <strong style={{ color: '#0f172a' }}>
                ₹{Number(refundConfirmOrder.total_price ?? refundConfirmOrder.total_amount ?? 0).toFixed(2)}
              </strong>{' '}
              for cancelled order <strong>#{refundConfirmOrder.order_code}</strong> back to the customer&apos;s original Razorpay payment account?
            </p>
            <div style={{ padding: '10px 12px', borderRadius: 10, background: '#eff6ff', border: '1px solid #bfdbfe', fontSize: 12, color: '#1e40af', marginBottom: 16 }}>
              Online payments are held in Admin&apos;s wallet until delivery &amp; return period complete. Admin will process the Razorpay refund to the customer&apos;s original account.
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                disabled={Boolean(refundingOrderId)}
                onClick={() => setRefundConfirmOrder(null)}
                style={{ padding: '9px 16px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#fff', color: '#334155', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(refundingOrderId)}
                onClick={async () => {
                  const target = refundConfirmOrder;
                  setRefundConfirmOrder(null);
                  await handleRefundCancelledOnlineOrder(target);
                }}
                style={{ padding: '9px 16px', borderRadius: 10, border: 'none', background: '#2563eb', color: '#fff', fontSize: 13, fontWeight: 800, cursor: 'pointer' }}
              >
                Send to Admin
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
