import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { AuthAccountModal } from '../AuthAccountModal';

const CONFETTI_COLORS = ['#5B4BE7', '#FBC94A', '#34D399', '#FB7185', '#60A5FA', '#A78BFA'];

/**
 * Lightweight, celebration-grade confetti micro-animation that bursts once
 * when the user completes onboarding. Pointer-events-none so it never blocks taps.
 */
export const OnboardingConfettiBurst: React.FC = () => {
  const pieces = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => {
        const angle = (i / 28) * Math.PI * 2 + (i % 3) * 0.12;
        const distance = 90 + (i % 5) * 34;
        return {
          id: i,
          x: Math.cos(angle) * distance,
          y: Math.sin(angle) * distance - 36,
          rotate: (i % 2 === 0 ? 1 : -1) * (180 + (i % 4) * 90),
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          width: i % 3 === 0 ? 10 : 7,
          height: i % 2 === 0 ? 6 : 10,
          delay: (i % 7) * 0.025,
        };
      }),
    []
  );

  return (
    <div
      data-testid="onboarding-confetti"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center overflow-hidden"
    >
      <div className="relative w-1 h-1 -translate-y-24">
        {pieces.map((p) => (
          <motion.span
            key={p.id}
            initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
            animate={{
              x: p.x,
              y: p.y + 110,
              scale: [0, 1.15, 0.9],
              opacity: [1, 1, 0],
              rotate: p.rotate,
            }}
            transition={{
              duration: 1.35,
              delay: p.delay,
              ease: [0.16, 1, 0.3, 1],
            }}
            style={{
              backgroundColor: p.color,
              width: p.width,
              height: p.height,
            }}
            className="absolute top-0 left-0 rounded-[2px]"
          />
        ))}
      </div>
    </div>
  );
};

interface SaveProgressModalProps {
  open: boolean;
  signingIn?: boolean;
  authError?: string | null;
  hasEmailAuth: boolean;
  onClose: () => void;
  onSaveWithGoogle: () => Promise<void>;
  onSaveWithFacebook?: () => Promise<void>;
  onSaveWithEmail: (credentials: {
    displayName?: string;
    email: string;
    password: string;
    mode: 'signup' | 'signin';
  }) => Promise<void>;
  onForgotPassword?: (email: string) => Promise<void>;
  onContinueWithoutAccount: () => void;
}

/**
 * Post-onboarding Save Progress pop-up modal.
 * Shows the full Create Account / Sign In form (Email + Password + Google + Facebook)
 * ONLY after the user finishes onboarding and taps Save & Open My Timeline.
 */
export const OnboardingSaveProgressModal: React.FC<SaveProgressModalProps> = ({
  open,
  signingIn = false,
  authError = null,
  onClose,
  onSaveWithGoogle,
  onSaveWithFacebook,
  onSaveWithEmail,
  onForgotPassword,
  onContinueWithoutAccount,
}) => (
  <AuthAccountModal
    open={open}
    onClose={onClose}
    signingIn={signingIn}
    authError={authError}
    defaultMode="signup"
    title="Claim your Founding Pass"
    subtitle="Free Founding Access — First 50 testers keep Pro unlocked for life in exchange for honest feedback."
    badgeText="Prioritize Beta · Founding Cohort (50 Spots)"
    onGoogleAuth={onSaveWithGoogle}
    onFacebookAuth={onSaveWithFacebook}
    onEmailAuth={onSaveWithEmail}
    onForgotPassword={onForgotPassword}
    onContinueWithoutAccount={onContinueWithoutAccount}
  />
);
