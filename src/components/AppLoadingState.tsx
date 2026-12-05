import React from 'react';
import { AlertTriangle, LogOut, RefreshCw, Smartphone } from 'lucide-react';
import { BrandMark } from './BrandMark';

interface AppLoadingStateProps {
  mode: 'auth' | 'workspace' | 'error';
  errorMessage?: string | null;
  onRetry?: () => void;
  onContinueLocally?: () => void;
  onSignOut?: () => void;
}

/**
 * Branded loading & resilient recovery shell for initial auth hydration and workspace fetching.
 * Prevents users from ever getting trapped on a blank text string or infinite pulsing skeleton.
 */
export const AppLoadingState: React.FC<AppLoadingStateProps> = ({
  mode,
  errorMessage,
  onRetry,
  onContinueLocally,
  onSignOut,
}) => {
  if (mode === 'error') {
    return (
      <div className="flex-1 bg-[#F7F6FF] flex items-center justify-center p-6">
        <div
          role="alert"
          className="w-full max-w-sm rounded-[26px] bg-white border border-[#E8E6F5] p-6 shadow-sm space-y-4 text-center"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#FFF4D6] border border-[#F3D88B] text-[#B86E14] mx-auto flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-lg font-extrabold text-[#1A1B2E]">
              Could not load your schedule
            </h1>
            <p className="text-xs text-[#52546E] leading-relaxed">
              {errorMessage ||
                'Your connection timed out or the server is waking up. Try again in a moment.'}
            </p>
          </div>

          <div className="space-y-2 pt-1">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="w-full min-h-[44px] rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] text-[#1A1B2E] border-b-2 border-[#D49D1F] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Try again</span>
              </button>
            )}

            {onContinueLocally && (
              <button
                type="button"
                onClick={onContinueLocally}
                className="w-full min-h-[42px] rounded-2xl bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Preview on this device</span>
              </button>
            )}

            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="w-full min-h-[38px] rounded-xl text-[#6A6C89] hover:text-[#1A1B2E] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex-1 bg-[#F7F6FF] flex items-center justify-center p-6"
      role="status"
      aria-live="polite"
    >
      <div className="w-full max-w-xs rounded-[26px] bg-white border border-[#E8E6F5] p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-3">
          <BrandMark size={34} />
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-[#1A1B2E]">Prioritize</div>
            <div className="text-xs font-semibold text-[#6A6C89]">
              {mode === 'auth' ? 'Checking your session...' : 'Loading your daily timeline...'}
            </div>
          </div>
        </div>

        <div className="relative h-1.5 w-full rounded-full bg-[#ECE9FF] overflow-hidden">
          <span className="absolute inset-y-0 left-0 w-24 rounded-full bg-linear-to-r from-[#5B4BE7] via-[#FBC94A] to-[#5B4BE7] animate-beam-shimmer" />
        </div>

        {mode === 'workspace' && (
          <div className="space-y-2.5 pt-1" aria-hidden="true">
            <div className="h-16 w-full rounded-2xl bg-[#F4F2FF] animate-pulse" />
            <div className="h-11 w-full rounded-2xl bg-[#FAF9FF] animate-pulse" />
            <div className="h-11 w-full rounded-2xl bg-[#FAF9FF] animate-pulse" />
          </div>
        )}
      </div>
    </div>
  );
};
