import { apiFetch, getAccessToken } from './apiClient';
import { getCustomerHeaders, getCustomerToken, fetchCustomerProfile } from './customerApi';
import { getMerchantToken } from './merchantApi';

function _getSubscriberHeaders(audience = 'USER') {
  const mToken = getMerchantToken();
  const cToken = getCustomerToken();
  const fallbackToken = getAccessToken();
  const adminToken = typeof window !== 'undefined' ? localStorage.getItem('logo_admin_token') || '' : '';
  const tok =
    audience === 'MERCHANT'
      ? mToken || fallbackToken || adminToken || cToken
      : cToken || mToken || fallbackToken || adminToken;
  return tok
    ? { 'Content-Type': 'application/json', Authorization: tok.startsWith('Bearer ') ? tok : `Bearer ${tok}` }
    : { 'Content-Type': 'application/json' };
}

/**
 * Fetch all subscription packages (Optionally filter by USER or MERCHANT, or activeOnly)
 */
export async function fetchAdminSubscriptionPackages({ audience, activeOnly = false } = {}) {
  const query = new URLSearchParams();
  if (audience) query.append('audience', audience);
  if (activeOnly !== undefined) query.append('active_only', String(activeOnly));

  const url = `/api/v1/subscriptions/packages${query.toString() ? `?${query.toString()}` : ''}`;
  const response = await apiFetch(url);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch subscription packages');
  }
  return data.data || data.packages || data || [];
}

/**
 * Admin: Fetch subscription access checkbox options (`USER` and `MERCHANT`)
 */
export async function fetchAdminSubscriptionAccessOptions() {
  const response = await apiFetch('/api/v1/subscriptions/admin/access-options', {
    method: 'GET',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch access options');
  }
  return data.data || data || { USER: [], MERCHANT: [] };
}

/**
 * Admin: Fetch a single package by ID
 */
export async function fetchSubscriptionPackageById(packageId) {
  const response = await apiFetch(`/api/v1/subscriptions/packages/${packageId}`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch package details');
  }
  return data.data || data;
}

/**
 * Admin: Create a new subscription package
 */
export async function createAdminSubscriptionPackage(packageData) {
  const response = await apiFetch('/api/v1/subscriptions/admin/packages', {
    method: 'POST',
    body: JSON.stringify(packageData),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to create subscription package');
  }
  return data.data || data;
}

/**
 * Admin: Update an existing subscription package
 */
export async function updateAdminSubscriptionPackage(packageId, updateData) {
  const response = await apiFetch(`/api/v1/subscriptions/admin/packages/${packageId}`, {
    method: 'PATCH',
    body: JSON.stringify(updateData),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to update subscription package');
  }
  return data.data || data;
}

/**
 * Admin: Duplicate an existing subscription package
 */
export async function duplicateAdminSubscriptionPackage(packageId) {
  const response = await apiFetch(`/api/v1/subscriptions/admin/packages/${packageId}/duplicate`, {
    method: 'POST',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to duplicate subscription package');
  }
  return data.data || data;
}

/**
 * Admin: Deactivate / Delete a subscription package
 */
export async function deleteAdminSubscriptionPackage(packageId, { permanent = false } = {}) {
  if (!permanent) {
    return updateAdminSubscriptionPackage(packageId, { is_active: false });
  }
  const response = await apiFetch(
    `/api/v1/subscriptions/admin/packages/${packageId}?permanent=true`,
    { method: 'DELETE' }
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to permanently delete package');
  }
  return data;
}

/**
 * Admin: Fetch all merchant & customer subscribers with plan & timestamp details
 */
export async function fetchAdminSubscribers({ audience = '', status = '', search = '' } = {}) {
  const query = new URLSearchParams();
  if (audience && audience !== 'ALL') query.append('audience', audience);
  if (status && status !== 'ALL') query.append('status', status);
  if (search && search.trim()) query.append('search', search.trim());

  const qs = query.toString() ? `?${query.toString()}` : '';
  const response = await apiFetch(`/api/v1/subscriptions/admin/subscribers${qs}`, {
    method: 'GET',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to load subscribers');
  }
  return {
    items: data.data || [],
    summary: data.summary || {
      total: 0,
      active_merchants: 0,
      active_customers: 0,
      stopped_or_expired: 0,
      total_revenue: 0,
    },
  };
}

/**
 * Admin: Stop an active user/merchant subscription immediately
 */
export async function stopAdminSubscription(subscriptionId, reason = '') {
  const response = await apiFetch(`/api/v1/subscriptions/admin/subscriptions/${subscriptionId}/stop`, {
    method: 'POST',
    body: JSON.stringify({ reason: reason || undefined }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to stop subscription');
  }
  return data.data || data;
}

/**
 * Admin: Un-stop / reactivate a stopped user/merchant subscription
 */
export async function unstopAdminSubscription(subscriptionId) {
  const response = await apiFetch(`/api/v1/subscriptions/admin/subscriptions/${subscriptionId}/unstop`, {
    method: 'POST',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to un-stop subscription');
  }
  return data.data || data;
}

/**
 * Admin: Manually assign a subscription to a user or merchant shop
 */
export async function assignAdminSubscription(payload) {
  const response = await apiFetch('/api/v1/subscriptions/admin/assign', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to assign subscription');
  }
  return data.data || data;
}

/**
 * Customer/Merchant: Fetch current user's active subscriptions
 */
export async function fetchMyActiveSubscriptions(audience = 'USER', merchantProfileId = null) {
  const headers = _getSubscriberHeaders(audience);
  if (!headers.Authorization && !getCustomerToken() && !getMerchantToken()) {
    return null;
  }
  const qs = merchantProfileId ? `?merchant_profile_id=${encodeURIComponent(merchantProfileId)}` : '';
  const [response, myListRes] = await Promise.all([
    apiFetch(`/api/v1/subscriptions/me/active${qs}`, {
      method: 'GET',
      headers,
    }),
    apiFetch('/api/v1/subscriptions/me', {
      method: 'GET',
      headers,
    }).catch(() => null),
  ]);
  if (!response.ok) return null;
  const data = await response.json().catch(() => null);
  const summary = data?.data || data;
  if (!summary || typeof summary !== 'object') return summary;

  let pendingSubs = [];
  if (myListRes && myListRes.ok) {
    const listJson = await myListRes.json().catch(() => null);
    const list = Array.isArray(listJson?.data)
      ? listJson.data
      : Array.isArray(listJson)
        ? listJson
        : [];
    pendingSubs = list.filter((s) => {
      if (String(s?.status || '').toUpperCase() !== 'PENDING') return false;
      if (audience === 'MERCHANT' && merchantProfileId && s.merchant_profile_id) {
        return Number(s.merchant_profile_id) === Number(merchantProfileId);
      }
      return true;
    });
  }
  return {
    ...summary,
    pending_subscriptions: pendingSubs,
  };
}

export function computeDaysRemaining(sub) {
  if (!sub) return null;
  if (sub.days_remaining !== undefined && sub.days_remaining !== null && Number.isFinite(Number(sub.days_remaining))) {
    return Math.max(0, Number(sub.days_remaining));
  }
  if (!sub.expires_at) return null;
  const expMs = new Date(sub.expires_at).getTime();
  if (!Number.isFinite(expMs)) return null;
  const diff = expMs - Date.now();
  if (diff <= 0) return 0;
  return Math.ceil(diff / 86400000);
}

/**
 * Filter active paid subscriptions for a given audience (excludes registration fee & free tier).
 */
export function getActivePaidSubscriptions(activeSubData, audience = 'USER', fallbackSubs = []) {
  const isMerchant = String(audience || 'USER').toUpperCase() === 'MERCHANT';
  const rawList = isMerchant
    ? Array.isArray(activeSubData?.merchant_subscriptions) && activeSubData.merchant_subscriptions.length > 0
      ? activeSubData.merchant_subscriptions
      : Array.isArray(fallbackSubs)
        ? fallbackSubs
        : []
    : Array.isArray(activeSubData?.user_subscriptions) && activeSubData.user_subscriptions.length > 0
      ? activeSubData.user_subscriptions
      : Array.isArray(activeSubData?.subscriptions)
        ? activeSubData.subscriptions
        : Array.isArray(fallbackSubs)
          ? fallbackSubs
          : [];

  return rawList.filter((s) => {
    const code = String(s.package_code || s.code || '').toUpperCase();
    const st = String(s.status || 'ACTIVE').toUpperCase();
    if (isMerchant && code === 'MERCHANT_REGISTER_1000') return false;
    if (!isMerchant && code === 'USER_FREE') return false;
    if (st !== 'ACTIVE' && st !== 'PAID') return false;
    if (s.expires_at && new Date(s.expires_at).getTime() < Date.now()) return false;
    return true;
  });
}

/**
 * Determine single-plan-at-a-time action state for a package card.
 */
export function getPlanActionState(pkg, activeSubs = [], allPackages = []) {
  const activeList = Array.isArray(activeSubs) ? activeSubs : [];
  const pkgList = Array.isArray(allPackages) ? allPackages : [];

  const isSubscribed = activeList.some(
    (s) =>
      (pkg?.id && String(s.package_id || s.package?.id || '') === String(pkg.id)) ||
      (pkg?.code && String(s.package_code || '').toUpperCase() === String(pkg.code).toUpperCase())
  );

  const maxActivePrice = activeList.reduce((mx, s) => {
    const matched = pkgList.find(
      (p) =>
        String(p.id) === String(s.package_id || s.package?.id) ||
        (s.package_code && String(p.code || '').toUpperCase() === String(s.package_code).toUpperCase())
    );
    const val = Number(matched?.price ?? matched?.amount ?? s.price ?? s.amount_paid ?? 0);
    return val > mx ? val : mx;
  }, 0);

  const hasActivePlan = activeList.length > 0;
  const pkgPrice = Number(pkg?.price ?? pkg?.amount ?? 0);
  const canUpgrade = hasActivePlan && !isSubscribed && pkgPrice > maxActivePrice;
  const isBlockedByActivePlan = hasActivePlan && !isSubscribed && pkgPrice <= maxActivePrice;

  return {
    isSubscribed,
    hasActivePlan,
    maxActivePrice,
    pkgPrice,
    canUpgrade,
    isBlockedByActivePlan,
  };
}

/**
 * Customer/Merchant: Subscribe to package
 */
export async function fetchSubscriptionUpgradeQuote(packageId, merchantProfileId = null, audience = 'USER') {
  const query = new URLSearchParams({ package_id: String(packageId) });
  if (merchantProfileId) query.append('merchant_profile_id', String(merchantProfileId));
  const response = await apiFetch(`/api/v1/subscriptions/upgrade-quote?${query.toString()}`, {
    method: 'GET',
    headers: _getSubscriberHeaders(audience),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to calculate upgrade quote');
  }
  return data.data || data;
}

export async function subscribeToPackage({
  package_id,
  merchant_profile_id = null,
  payment_reference = null,
  audience = 'USER',
  renew = false,
  upgrade = false,
  cash_in_hand = false,
  request_approval = true,
}) {
  const body = {
    package_id: Number(package_id),
    renew: Boolean(renew),
    upgrade: Boolean(upgrade),
    request_approval: Boolean(request_approval),
  };
  if (merchant_profile_id) body.merchant_profile_id = Number(merchant_profile_id);
  if (payment_reference) body.payment_reference = String(payment_reference);

  const response = await apiFetch('/api/v1/subscriptions/subscribe', {
    method: 'POST',
    headers: _getSubscriberHeaders(audience),
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(
      typeof data.detail === 'string'
        ? data.detail
        : data.message || 'Failed to activate subscription'
    );
    err.status = response.status;
    throw err;
  }
  if (audience !== 'MERCHANT' && getCustomerToken()) {
    await fetchCustomerProfile().catch(() => null);
  }
  return data?.data || data;
}

export async function approveAdminSubscription(subscriptionId) {
  const response = await apiFetch(`/api/v1/subscriptions/admin/${subscriptionId}/approve`, {
    method: 'POST',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to approve subscription request');
  }
  return data?.data || data;
}

export async function rejectAdminSubscription(subscriptionId) {
  const response = await apiFetch(`/api/v1/subscriptions/admin/${subscriptionId}/reject`, {
    method: 'POST',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to reject subscription request');
  }
  return data?.data || data;
}

/**
 * Customer/Merchant: Cancel an active subscription
 */
export async function cancelMySubscription(subscriptionId, audience = 'USER') {
  const response = await apiFetch(`/api/v1/subscriptions/${subscriptionId}/cancel`, {
    method: 'POST',
    headers: _getSubscriberHeaders(audience),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to cancel subscription');
  }
  if (audience !== 'MERCHANT' && getCustomerToken()) {
    await fetchCustomerProfile().catch(() => null);
  }
  return data?.data || data;
}

/**
 * Check if user (Customer or Merchant) has unlocked ₹500 Seller Plan to create products
 */
export function hasActiveSellerSubscription(customerUser, activeSubData = null) {
  if (
    Boolean(activeSubData?.merchant_grants?.merchant_product_section) ||
    Boolean(activeSubData?.merchant_grants?.merchant_ecommerce_storefront) ||
    Boolean(activeSubData?.access?.customer_ecommerce_storefront) ||
    Boolean(activeSubData?.grants?.customer_ecommerce_storefront)
  ) {
    return true;
  }
  if (!customerUser) return false;
  if (
    Boolean(customerUser.can_sell_products) ||
    Boolean(customerUser.is_subscriber) ||
    customerUser.subscription_plan === '500_SELLER' ||
    Boolean(activeSubData?.can_sell_products) ||
    Boolean(activeSubData?.is_subscriber) ||
    activeSubData?.subscription_plan === '500_SELLER'
  ) {
    return true;
  }
  const userSubs = activeSubData?.user_subscriptions || activeSubData?.subscriptions || [];
  if (Array.isArray(userSubs) && userSubs.length > 0) {
    return userSubs.some((s) => {
      const st = String(s.status || 'ACTIVE').toUpperCase();
      const pkgCode = String(s.package_code || '').toUpperCase();
      return (st === 'ACTIVE' || st === 'PAID') && pkgCode !== 'USER_FREE';
    });
  }
  return false;
}

export function hasCustomerEcommerceAccess(activeSubData = null) {
  return Boolean(
    activeSubData?.access?.customer_ecommerce_storefront ||
      activeSubData?.grants?.customer_ecommerce_storefront
  );
}

export function hasMerchantEcommerceAccess(activeSubData = null, merchantProfile = null) {
  return Boolean(
    activeSubData?.merchant_grants?.merchant_ecommerce_storefront ||
      merchantProfile?.merchant_grants?.merchant_ecommerce_storefront ||
      activeSubData?.access?.merchant_ecommerce_storefront
  );
}

/**
 * Launch Razorpay checkout for ₹500 Seller Subscription (exact match to mobile razorpayService.js)
 */
export async function startCustomerRazorpaySubscription({
  packageItem,
  packageObj,
  customerUser,
  audience = 'USER',
  merchantProfileId = null,
  renew = false,
  upgrade = false,
  requestApproval = true,
  onSuccess,
  onError,
  onDismiss,
}) {
  const pkg = packageItem || packageObj;
  if (!customerUser) {
    throw new Error('Please sign in first to purchase a subscription plan.');
  }
  if (!pkg) {
    throw new Error('Subscription package details missing.');
  }
  const pkgPrice = Number(pkg.price ?? pkg.amount ?? 500);
  const headers = _getSubscriberHeaders(audience);

  let targetPackageId = pkg.id;
  if (!targetPackageId || String(targetPackageId).startsWith('default')) {
    const serverPkgs = await fetchAdminSubscriptionPackages({ audience, activeOnly: true }).catch(() => []);
    const matched = Array.isArray(serverPkgs)
      ? serverPkgs.find((p) => Number(p.price ?? p.amount) === pkgPrice || p.code === pkg.code) || serverPkgs[0]
      : null;
    if (matched?.id) {
      targetPackageId = matched.id;
    } else {
      throw new Error('No active subscription package found on server.');
    }
  }

  // Enforce single active package at a time for non-renew, non-upgrade purchases
  if (!renew && !upgrade) {
    const currentActive = await fetchMyActiveSubscriptions(audience, merchantProfileId).catch(() => null);
    const activePaidSubs = getActivePaidSubscriptions(currentActive, audience);
    if (activePaidSubs.length > 0) {
      throw new Error(
        'Multiple active packages are not allowed at a time. Please upgrade to a higher plan or renew/cancel your current active plan.'
      );
    }
  }

  if (upgrade && !renew) {
    try {
      const quote = await fetchSubscriptionUpgradeQuote(targetPackageId, merchantProfileId, audience);
      if (quote && Number(quote.amount_due) <= 0) {
        const subRes = await subscribeToPackage({
          package_id: targetPackageId,
          merchant_profile_id: merchantProfileId,
          audience,
          upgrade: true,
          payment_reference: 'UPGRADE-CREDIT',
        });
        if (onSuccess) await onSuccess(subRes);
        return subRes;
      }
    } catch (quoteErr) {
      if (onError) onError(quoteErr);
      throw quoteErr;
    }
  }

  if (pkgPrice <= 0 && !upgrade) {
    const subRes = await subscribeToPackage({
      package_id: targetPackageId,
      merchant_profile_id: merchantProfileId,
      audience,
    });
    if (onSuccess) await onSuccess(subRes);
    return subRes;
  }

  if (!window.Razorpay) {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = resolve;
      script.onerror = () => reject(new Error('Failed to load Razorpay checkout SDK'));
      document.body.appendChild(script);
    });
  }

  let orderRes = await apiFetch('/api/v1/subscriptions/razorpay/order', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      package_id: targetPackageId,
      package_code: pkg.code || undefined,
      merchant_profile_id: merchantProfileId ? Number(merchantProfileId) : undefined,
      renew: Boolean(renew),
      upgrade: Boolean(upgrade),
    }),
  });
  if (orderRes.status === 404) {
    orderRes = await apiFetch('/api/v1/wallet/topup/razorpay/order', {
      method: 'POST',
      headers,
      body: JSON.stringify({ amount: pkgPrice, purpose: 'SUBSCRIPTION' }),
    });
  }
  const orderData = await orderRes.json().catch(() => ({}));
  if (!orderRes.ok) {
    throw new Error(
      typeof orderData.detail === 'string'
        ? orderData.detail
        : orderData.message || 'Failed to initialize Razorpay subscription order'
    );
  }

  const completeVerifiedSubscription = async (rzpPayload) => {
    const verifyRes = await apiFetch('/api/v1/subscriptions/razorpay/verify', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        package_id: orderData.package_id || targetPackageId,
        package_code: orderData.package_code || pkg.code || undefined,
        merchant_profile_id: orderData.merchant_profile_id || (merchantProfileId ? Number(merchantProfileId) : undefined),
        renew: Boolean(renew),
        upgrade: Boolean(upgrade),
        request_approval: Boolean(requestApproval),
        request_approval: true,
        razorpay_order_id: rzpPayload.razorpay_order_id,
        razorpay_payment_id: rzpPayload.razorpay_payment_id,
        razorpay_signature: rzpPayload.razorpay_signature,
      }),
    });
    if (verifyRes.ok) {
      const vJson = await verifyRes.json().catch(() => ({}));
      if (audience !== 'MERCHANT' && getCustomerToken()) {
        await fetchCustomerProfile().catch(() => null);
      }
      return vJson?.data || vJson;
    }
    if (verifyRes.status === 404) {
      return subscribeToPackage({
        package_id: targetPackageId,
        merchant_profile_id: merchantProfileId,
        payment_reference: rzpPayload.razorpay_payment_id || rzpPayload.razorpay_order_id,
        audience,
        renew: Boolean(renew),
        upgrade: Boolean(upgrade),
        request_approval: Boolean(requestApproval),
      });
    }
    const vErr = await verifyRes.json().catch(() => ({}));
    throw new Error(
      typeof vErr.detail === 'string' ? vErr.detail : vErr.message || 'Razorpay payment verification failed'
    );
  };

  // Dev simulated mode (does NOT touch personal user wallet)
  if (orderData.razorpay_order_id && orderData.razorpay_order_id.startsWith('order_dev_')) {
    const subRes = await completeVerifiedSubscription({
      razorpay_order_id: orderData.razorpay_order_id,
      razorpay_payment_id: `pay_dev_sub_${Date.now()}`,
      razorpay_signature: 'dev_signature_ok',
    });
    if (onSuccess) await onSuccess(subRes);
    return subRes;
  }

  return new Promise((resolve, reject) => {
    const options = {
      key: orderData.razorpay_key_id,
      amount: orderData.amount_paise || Math.round(pkgPrice * 100),
      currency: orderData.currency || 'INR',
      name: 'Logo Kerala Marketplace',
      description: orderData.upgrade_credit
        ? `${pkg?.name || 'Plan'} — credit ₹${Number(orderData.upgrade_credit).toLocaleString('en-IN')} applied`
        : `${pkg?.name || 'Seller Plan'} (₹${Number(orderData.amount ?? pkgPrice).toLocaleString('en-IN')})`,
      order_id: orderData.razorpay_order_id,
      prefill: {
        name: customerUser?.name || '',
        email: customerUser?.email || '',
        contact: customerUser?.phone || customerUser?.phone_number || '',
      },
      theme: { color: '#2563eb' },
      handler: async (response) => {
        try {
          const subRes = await completeVerifiedSubscription({
            razorpay_order_id: response.razorpay_order_id || orderData.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature || 'verified_sdk_sig',
          });
          if (onSuccess) await onSuccess(subRes);
          resolve(subRes);
        } catch (err) {
          if (onError) onError(err);
          reject(err);
        }
      },
      modal: {
        ondismiss: () => {
          if (onDismiss) onDismiss();
          resolve({ cancelled: true });
        },
      },
    };
    const rzp = new window.Razorpay(options);
    rzp.open();
  });
}
