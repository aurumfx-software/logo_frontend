import { apiFetch } from './apiClient';

/**
 * Fetch company platform wallet balance, 2% platform fee revenue, and ledger transactions
 */
export async function fetchCompanyWalletOverview() {
  let response = await apiFetch('/api/v1/wallet/company/overview');
  if (!response || !response.ok) {
    response = await apiFetch('/api/v1/wallet/company');
  }
  if (!response || !response.ok) {
    response = await apiFetch('/api/v1/wallet/platform');
  }
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || errorData.message || 'Failed to fetch company wallet overview');
  }
  const json = await response.json();
  return json?.data || json;
}

/**
 * Admin: adjust user/merchant wallet balance (credit/debit)
 */
export async function adminAdjustWallet(payload) {
  const response = await apiFetch('/api/v1/wallet/admin/adjust', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const resData = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(resData.detail || resData.message || 'Failed to adjust wallet');
  }
  return resData;
}

/**
 * Fetch a user's wallet balance by user_id (admin only - uses admin adjust endpoint probe)
 */
export async function fetchUserWalletBalance(userId) {
  const response = await apiFetch(`/api/v1/admin/users/${userId}/wallet`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch wallet');
  }
  return data?.data || data;
}

/**
 * Requirement 7A: Admin Wallet Summary
 * GET /api/v1/wallet/admin/summary
 */
export async function fetchAdminWalletSummary() {
  const response = await apiFetch('/api/v1/wallet/admin/summary');
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch wallet summary');
  }
  return data?.data || data;
}

/**
 * Requirement 7B: Admin All Wallet Transactions (Recommended for Admin UI)
 * GET /api/v1/admin/transactions?page=1&page_size=20&transaction_type=...
 */
export async function fetchAdminAllTransactions(page = 1, pageSize = 20, transactionType = '') {
  const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
  if (transactionType && transactionType.toUpperCase() !== 'ALL') {
    params.append('transaction_type', transactionType);
  }
  const response = await apiFetch(`/api/v1/admin/transactions?${params.toString()}`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch admin transactions');
  }
  return data;
}

/**
 * Company Platform Commission Ledger
 * GET /api/v1/wallet/admin/transactions/platform-ledger?page=1&page_size=20
 */
export async function fetchPlatformLedgerTransactions(page = 1, pageSize = 20) {
  let response = await apiFetch(`/api/v1/wallet/admin/platform-ledger?page=${page}&page_size=${pageSize}`);
  if (!response || !response.ok) {
    response = await apiFetch(`/api/v1/wallet/admin/transactions/platform-ledger?page=${page}&page_size=${pageSize}`);
  }
  if (!response || !response.ok) {
    response = await apiFetch(`/api/v1/wallet/platform?page=${page}&page_size=${pageSize}`);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch platform ledger transactions');
  }
  // Normalization: if fallback /platform was used, map transactions to data
  if (Array.isArray(data?.transactions) && !data?.data) {
    return {
      success: true,
      data: data.transactions,
      total: data.total ?? data.transactions.length,
      page: data.page ?? page,
      page_size: data.page_size ?? pageSize,
    };
  }
  return data;
}

/**
 * E-Commerce Product Sales Commission Ledger
 * GET /api/v1/wallet/admin/product-commissions?page=1&page_size=20
 */
export async function fetchAdminProductCommissions(page = 1, pageSize = 20) {
  const response = await apiFetch(`/api/v1/wallet/admin/product-commissions?page=${page}&page_size=${pageSize}`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch product commission ledger');
  }
  return data;
}

/**
 * Admin: COD order commissions receivable from sellers
 * GET /api/v1/wallet/admin/cod-commissions?status=ALL
 */
export async function fetchAdminCodCommissions(status = 'ALL') {
  const response = await apiFetch(`/api/v1/wallet/admin/cod-commissions?status=${encodeURIComponent(status)}`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch COD commissions');
  }
  return data;
}

export async function verifyAdminCodCommission(orderId) {
  const response = await apiFetch(`/api/v1/admin/cod-commissions/${orderId}/verify`, {
    method: 'POST',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to verify COD commission');
  }
  return data;
}

export async function fetchAdminCancelledOnlineRefunds() {
  const response = await apiFetch('/api/v1/admin/cancelled-online-refunds');
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch cancelled online refunds');
  }
  return data;
}

export async function adminRefundCancelledOrderRazorpay(orderId) {
  const response = await apiFetch(`/api/v1/ecommerce/orders/${orderId}/refund-razorpay`, {
    method: 'POST',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to refund order via Razorpay');
  }
  return data;
}

export async function fetchAdminOnlineEscrow() {
  const response = await apiFetch('/api/v1/admin/online-escrow');
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch online escrow');
  }
  return data;
}

export async function fetchAdminReturnRazorpayRefunds() {
  const response = await apiFetch('/api/v1/admin/return-razorpay-refunds');
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch return Razorpay refunds');
  }
  return data;
}

export async function adminRefundReturnRazorpay(returnId) {
  const response = await apiFetch(`/api/v1/returns/${returnId}/refund-razorpay`, {
    method: 'POST',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to refund return via Razorpay');
  }
  return data;
}

export async function fetchAdminEarnedCommissions() {
  const response = await apiFetch('/api/v1/admin/earned-commissions');
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch earned commissions');
  }
  return data;
}

export async function adminReleaseOnlineEscrowPayout(orderId) {
  const response = await apiFetch(`/api/v1/admin/online-escrow/${orderId}/release-payout`, {
    method: 'POST',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to release seller payout');
  }
  return data;
}

/**
 * Admin Wallet Transactions (Full list and platform cash from wallet route)
 * GET /api/v1/wallet/admin/transactions?page=1&page_size=20&cash_page=1&cash_page_size=20
 */
export async function fetchAdminWalletTransactions({
  page = 1,
  pageSize = 20,
  cashPage = 1,
  cashPageSize = 20,
  transactionType = '',
} = {}) {
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
    cash_page: String(cashPage),
    cash_page_size: String(cashPageSize),
  });
  if (transactionType && transactionType.toUpperCase() !== 'ALL') {
    params.append('transaction_type', transactionType);
  }
  const response = await apiFetch(`/api/v1/wallet/admin/transactions?${params.toString()}`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch wallet transactions');
  }
  return data;
}

/**
 * Admin: Get single transaction details with ledger lines
 * GET /api/v1/wallet/admin/transactions/{transaction_id}
 */
export async function fetchAdminTransactionDetail(transactionId) {
  const response = await apiFetch(`/api/v1/wallet/admin/transactions/${transactionId}`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch transaction details');
  }
  return data?.data || data;
}

/**
 * Requirement 7C: Admin Send Funds
 * POST /api/v1/wallet/admin/send
 */
export async function adminSendFunds(payload) {
  const response = await apiFetch('/api/v1/wallet/admin/send', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to send funds');
  }
  return data;
}

/**
 * Admin: List withdrawal requests (e.g. status=PENDING, COMPLETED, ALL)
 * GET /api/v1/wallet/admin/withdrawals
 */
export async function fetchAdminWithdrawals({ status = 'PENDING', page = 1, pageSize = 20 } = {}) {
  const params = new URLSearchParams();
  if (status && status !== 'ALL') params.append('status', status);
  if (page) params.append('page', page);
  if (pageSize) params.append('page_size', pageSize);
  const response = await apiFetch(`/api/v1/wallet/admin/withdrawals?${params.toString()}`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to fetch withdrawals');
  }
  return data;
}

/**
 * Admin: Approve and send withdrawal to bank via RazorpayX
 * POST /api/v1/wallet/admin/withdrawals/{transaction_group_id}/send
 */
export async function sendAdminWithdrawal(transactionGroupId) {
  const response = await apiFetch(`/api/v1/wallet/admin/withdrawals/${encodeURIComponent(transactionGroupId)}/send`, {
    method: 'POST',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to send payout to bank');
  }
  return data;
}

/**
 * Admin: Reject withdrawal request and refund money back to user wallet
 * POST /api/v1/wallet/admin/withdrawals/{transaction_group_id}/reject
 */
export async function rejectAdminWithdrawal(transactionGroupId, reason = '') {
  const response = await apiFetch(`/api/v1/wallet/admin/withdrawals/${encodeURIComponent(transactionGroupId)}/reject`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || data.message || 'Failed to reject withdrawal request');
  }
  return data;
}

/**
 * Admin: Fetch paginated Razorpay transactions (subscriptions & wallet top-ups)
 * GET /api/v1/admin/razorpay/transactions
 */
export async function fetchAdminRazorpayTransactions({
  page = 1,
  pageSize = 20,
  search = '',
  paymentType = '',
  status = '',
  createdFrom = '',
  createdTo = '',
} = {}) {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('page_size', String(pageSize));
  if (search && search.trim()) params.set('search', search.trim());
  if (paymentType && paymentType !== 'ALL') params.set('payment_type', paymentType);
  if (status && status !== 'ALL') params.set('status', status);
  if (createdFrom) params.set('created_from', createdFrom);
  if (createdTo) params.set('created_to', createdTo);

  const response = await apiFetch(`/api/v1/admin/razorpay/transactions?${params.toString()}`);
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(json.detail || json.message || 'Failed to load Razorpay transactions');
  }
  const items = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
  const meta = json?.meta || {
    page,
    page_size: pageSize,
    total_items: items.length,
    total_pages: 1,
  };
  return { items, meta };
}



