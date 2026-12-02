import { apiFetch } from './apiClient';

/**
 * Fetch paginated admin activity & API request logs.
 */
export async function fetchAdminActivityLogs({
  action = '',
  entityType = '',
  userId = '',
  skip = 0,
  limit = 50,
} = {}) {
  const params = new URLSearchParams();
  params.set('skip', String(Math.max(0, Number(skip) || 0)));
  params.set('limit', String(Math.min(100, Math.max(1, Number(limit) || 50))));
  if (action && action.trim()) params.set('action', action.trim());
  if (entityType && entityType.trim()) params.set('entity_type', entityType.trim());
  if (userId !== '' && userId !== null && userId !== undefined) {
    const parsed = Number(userId);
    if (!Number.isNaN(parsed) && parsed > 0) params.set('user_id', String(parsed));
  }

  const response = await apiFetch(`/api/v1/admin/activity-logs?${params.toString()}`);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || err.message || 'Failed to fetch activity logs');
  }
  const json = await response.json();
  return {
    items: Array.isArray(json?.data) ? json.data : [],
    pagination: json?.pagination || {
      total_items: Array.isArray(json?.data) ? json.data.length : 0,
      page: 1,
      page_size: limit,
      total_pages: 1,
    },
  };
}

/**
 * Fetch distinct activity log action types for filter dropdowns.
 */
export async function fetchActivityLogActions() {
  const response = await apiFetch('/api/v1/admin/activity-logs/actions');
  if (!response.ok) {
    return [];
  }
  const json = await response.json().catch(() => ({}));
  return Array.isArray(json?.data) ? json.data : [];
}
