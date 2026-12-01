import React from 'react';
import { computeDaysRemaining } from '../../api/subscriptionApi';

/**
 * Visual horizontal duration scale showing Used Days + Used Credit (₹)
 * vs Remaining (Unused) Days + Remaining Credit Balance (₹).
 */
export default function SubscriptionDurationBar({ sub, pkg, compact = false }) {
  if (!sub) return null;

  const remainingDays = computeDaysRemaining(sub);
  if (remainingDays === null || remainingDays === undefined) return null;

  const startRaw = sub.started_at || sub.created_at;
  const expRaw = sub.expires_at;
  let spanDays = 0;
  if (startRaw && expRaw) {
    const startMs = new Date(startRaw).getTime();
    const expMs = new Date(expRaw).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(expMs) && expMs > startMs) {
      spanDays = Math.max(1, Math.round((expMs - startMs) / 86400000));
    }
  }

  const baseDuration = Number(sub.duration_days || pkg?.duration_days || spanDays || 30);
  const totalDays = Math.max(1, spanDays || baseDuration, remainingDays);
  const usedDays = Math.max(0, totalDays - remainingDays);
  const usedPct = Math.min(100, Math.max(0, Math.round((usedDays / totalDays) * 100)));
  const remainingPct = Math.max(0, 100 - usedPct);

  const planPrice = Number(sub.amount_paid ?? sub.price ?? pkg?.price ?? pkg?.amount ?? 0);
  const hasPrice = Number.isFinite(planPrice) && planPrice > 0;
  const usedAmount = hasPrice ? Math.round(((usedDays / totalDays) * planPrice) * 100) / 100 : 0;
  const remainingAmount = hasPrice ? Math.max(0, Math.round((planPrice - usedAmount) * 100) / 100) : 0;

  return (
    <div
      style={{
        marginTop: compact ? 6 : 8,
        padding: compact ? '6px 8px' : '8px 10px',
        borderRadius: 10,
        background: '#f8fafc',
        border: '1px solid #e2e8f0',
      }}
      title={`Used: ${usedDays}d${hasPrice ? ` (₹${usedAmount.toLocaleString('en-IN')})` : ''} • Remaining: ${remainingDays}d${hasPrice ? ` (₹${remainingAmount.toLocaleString('en-IN')})` : ''} • Total: ${totalDays}d`}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          fontSize: compact ? 10.5 : 11,
          fontWeight: 700,
          marginBottom: 5,
          flexWrap: 'wrap',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#d97706' }}>
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: '#f59e0b',
              display: 'inline-block',
            }}
          />
          Used: {usedDays}d{hasPrice ? ` (₹${usedAmount.toLocaleString('en-IN')})` : ''}
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#059669' }}>
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: '#10b981',
              display: 'inline-block',
            }}
          />
          Left: {remainingDays}d / {totalDays}d{hasPrice ? ` (₹${remainingAmount.toLocaleString('en-IN')})` : ''}
        </span>
      </div>
      <div
        style={{
          width: '100%',
          height: compact ? 6 : 8,
          borderRadius: 999,
          overflow: 'hidden',
          display: 'flex',
          background: '#e2e8f0',
        }}
      >
        {usedPct > 0 && (
          <div
            style={{
              width: `${usedPct}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #f59e0b 0%, #ea580c 100%)',
              transition: 'width 0.35s ease',
            }}
          />
        )}
        {remainingPct > 0 && (
          <div
            style={{
              width: `${remainingPct}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #10b981 0%, #059669 100%)',
              transition: 'width 0.35s ease',
            }}
          />
        )}
      </div>
    </div>
  );
}
