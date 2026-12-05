import React from 'react';
import { WifiOff } from 'lucide-react';
import { formatTimeShort } from '../../domain/scheduler';

interface OfflineBannerProps {
  isOnline: boolean;
  lastSyncedAt: number;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({ isOnline, lastSyncedAt }) => {
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full bg-[#1A1B2E] text-white px-4 py-2.5 border-b border-white/10"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-bold text-[#FBC94A]">
          <WifiOff className="w-4 h-4 shrink-0" strokeWidth={2} />
          <span>You&apos;re offline (Read-only)</span>
        </div>
        <p className="text-white/85">
          Viewing last synced plan from{' '}
          <span className="font-semibold tabular-nums">{formatTimeShort(lastSyncedAt)}</span>.
          Edits pause safely until connection returns.
        </p>
      </div>
    </div>
  );
};
