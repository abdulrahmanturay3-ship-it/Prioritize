import React, { useRef } from 'react';
import { motion, useMotionValue, useTransform, type PanInfo } from 'motion/react';
import { Check, Play } from 'lucide-react';
import { evaluateSwipeIntent, triggerHaptic } from '../../lib/microInteractions';
import { playSfx } from '../../lib/appSfx';

export interface SwipeableTimelineSlotProps {
  disabled?: boolean;
  canComplete: boolean;
  canFocus: boolean;
  roundedClass?: string;
  onSwipeComplete: () => void;
  onSwipeFocus: () => void;
  children: (wasDragging: () => boolean) => React.ReactNode;
}

/**
 * Tactile horizontal swipe wrapper for timeline items:
 * swipe right to complete (emerald reveal), swipe left to start focus (gold reveal).
 */
export const SwipeableTimelineSlot: React.FC<SwipeableTimelineSlotProps> = ({
  disabled = false,
  canComplete,
  canFocus,
  roundedClass = 'rounded-2xl',
  onSwipeComplete,
  onSwipeFocus,
  children,
}) => {
  const x = useMotionValue<number>(0);
  const rightBgOpacity = useTransform(x, (raw: number | string) => {
    const v = typeof raw === 'number' ? raw : Number.parseFloat(String(raw));
    if (!Number.isFinite(v) || v <= 12) return 0;
    return Math.min(1, (v - 12) / 56);
  });
  const leftBgOpacity = useTransform(x, (raw: number | string) => {
    const v = typeof raw === 'number' ? raw : Number.parseFloat(String(raw));
    if (!Number.isFinite(v) || v >= -12) return 0;
    return Math.min(1, (-12 - v) / 56);
  });
  const draggedUntilRef = useRef(0);

  if (disabled) {
    return <div className="flex-1 min-w-0">{children(() => false)}</div>;
  }

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (Math.abs(info.offset.x) > 10) {
      draggedUntilRef.current = Date.now() + 260;
    }
    const intent = evaluateSwipeIntent(info.offset.x, info.velocity.x, {
      canComplete,
      canFocus,
    });
    if (intent === 'COMPLETE') {
      triggerHaptic('success');
      playSfx('swipe');
      onSwipeComplete();
    } else if (intent === 'FOCUS') {
      triggerHaptic('swipe');
      playSfx('swipe');
      onSwipeFocus();
    }
  };

  return (
    <div className={`relative flex-1 min-w-0 overflow-hidden ${roundedClass}`}>
      {/* Right-swipe emerald Done reveal */}
      {canComplete && (
        <motion.div
          aria-hidden="true"
          style={{ opacity: rightBgOpacity }}
          className={`pointer-events-none absolute inset-0 ${roundedClass} bg-[#E6F6EE] border border-[#BFE6D2] px-4 flex items-center justify-start gap-1.5 text-[#1E7A4F]`}
        >
          <span className="w-6 h-6 rounded-full bg-[#1E7A4F] text-white flex items-center justify-center">
            <Check className="w-3.5 h-3.5" strokeWidth={3} />
          </span>
          <span className="text-xs font-extrabold">Done</span>
        </motion.div>
      )}

      {/* Left-swipe golden Focus reveal */}
      {canFocus && (
        <motion.div
          aria-hidden="true"
          style={{ opacity: leftBgOpacity }}
          className={`pointer-events-none absolute inset-0 ${roundedClass} bg-[#FFF5D9] border border-[#F3D88B] px-4 flex items-center justify-end gap-1.5 text-[#9E5B08]`}
        >
          <span className="text-xs font-extrabold">Focus</span>
          <span className="w-6 h-6 rounded-full bg-[#FBC94A] text-[#1A1B2E] flex items-center justify-center">
            <Play className="w-3 h-3 fill-current ml-0.5" />
          </span>
        </motion.div>
      )}

      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: canFocus ? -102 : 0, right: canComplete ? 102 : 0 }}
        dragElastic={0.16}
        dragSnapToOrigin
        style={{ x, touchAction: 'pan-y' }}
        onDragEnd={handleDragEnd}
        className="relative z-10 min-w-0"
      >
        {children(() => Date.now() < draggedUntilRef.current)}
      </motion.div>
    </div>
  );
};
