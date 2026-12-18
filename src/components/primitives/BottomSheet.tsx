import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, useMotionValue, useTransform } from 'motion/react';
import { X } from 'lucide-react';
import { useIsDesktopMode, usePhonePortalContainer } from '../MobilePhoneFrame';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  badgeText?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  badgeText,
  footer,
  children,
  maxWidthClass = 'lg:max-w-[540px]',
}) => {
  const portalContainer = usePhonePortalContainer();
  const isDesktopMode = useIsDesktopMode();
  const dragControls = useDragControls();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  const pointerDownOnBackdropRef = useRef(false);
  const dragY = useMotionValue<number>(0);
  const dragBackdropOpacity = useTransform(dragY, (raw: number | string) => {
    const v = typeof raw === 'number' ? raw : Number.parseFloat(String(raw));
    if (!Number.isFinite(v) || v <= 0) return 1;
    const clamped = Math.min(1, v / 260);
    return Number((1 - clamped * 0.75).toFixed(3));
  });

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (open) {
      dragY.set(0);
      pointerDownOnBackdropRef.current = false;
    }
  }, [open, dragY]);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const rafId = window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const activeEl = document.activeElement;
      if (activeEl && panel.contains(activeEl)) return;
      const autoFocusTarget = panel.querySelector<HTMLElement>(
        '[autofocus], [data-autofocus="true"]'
      );
      if (autoFocusTarget) {
        autoFocusTarget.focus({ preventScroll: true });
        return;
      }
      panel.focus({ preventScroll: true });
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      if (
        previouslyFocused &&
        previouslyFocused.isConnected &&
        typeof previouslyFocused.focus === 'function'
      ) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [open]);

  const sheetNode = (
    <AnimatePresence>
      {open && (
        <motion.div
          key="bottom-sheet-shell"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] } }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className={`${
            portalContainer ? 'absolute' : 'fixed'
          } inset-0 z-[90] pointer-events-auto flex items-end justify-center ${
            isDesktopMode ? 'lg:items-center lg:p-6' : ''
          }`}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          {/* Dedicated backdrop layer so drag opacity never conflicts with enter/exit fade */}
          <motion.div
            aria-hidden="true"
            style={{ opacity: dragBackdropOpacity }}
            onPointerDown={(e) => {
              pointerDownOnBackdropRef.current = e.target === e.currentTarget;
            }}
            onClick={(e) => {
              if (pointerDownOnBackdropRef.current && e.target === e.currentTarget) {
                pointerDownOnBackdropRef.current = false;
                onCloseRef.current();
              }
            }}
            className="absolute inset-0 bg-[#141628]/58"
          />

          <motion.div
            ref={panelRef}
            tabIndex={-1}
            style={{ y: dragY }}
            initial={{ y: 220, scale: 0.97, opacity: 0.85 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{
              y: 180,
              scale: 0.97,
              opacity: 0,
              transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] },
            }}
            transition={{ type: 'spring', stiffness: 400, damping: 34, mass: 0.85 }}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragSnapToOrigin
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.06, bottom: 0.55 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 85 || info.velocity.y > 420) {
                onCloseRef.current();
              }
            }}
            className={`relative z-10 w-full max-h-[91%] flex flex-col bg-white rounded-t-[30px] border-t border-[#E8E6F5] shadow-[0_-18px_48px_-12px_rgba(20,22,40,0.28)] overflow-hidden outline-none ${
              isDesktopMode
                ? `${maxWidthClass} lg:rounded-[28px] lg:border lg:max-h-[86vh]`
                : ''
            }`}
          >
            {/* Tactile Pull-Down Handle & Header */}
            <div
              onPointerDown={(e) => {
                if (e.button === 0 || e.pointerType !== 'mouse') {
                  dragControls.start(e);
                }
              }}
              className="touch-none select-none shrink-0"
            >
              <div
                className={`pt-3 pb-1 flex justify-center cursor-grab active:cursor-grabbing ${
                  isDesktopMode ? 'lg:hidden' : ''
                }`}
              >
                <div className="w-12 h-1.5 rounded-full bg-[#CFCBE6]" />
              </div>

              <div className="flex items-center justify-between gap-2.5 px-5 py-3 border-b border-[#F0EFFA]">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="text-[17px] font-extrabold tracking-tight text-[#1A1B2E] truncate">
                      {title}
                    </h2>
                    {badgeText && (
                      <span className="text-[11px] font-bold text-[#5B4BE7] shrink-0">
                        · {badgeText}
                      </span>
                    )}
                  </div>
                  {subtitle && (
                    <p className="text-xs font-medium text-[#6A6C89] mt-0.5 leading-snug line-clamp-2">
                      {subtitle}
                    </p>
                  )}
                </div>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.88 }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => onCloseRef.current()}
                  aria-label={`Close ${title}`}
                  className="min-w-[42px] min-h-[42px] -mr-1.5 flex items-center justify-center rounded-full text-[#52546E] hover:bg-[#F3F1FC] hover:text-[#1A1B2E] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" strokeWidth={2.3} />
                </motion.button>
              </div>
            </div>

            <div className="overflow-y-auto overscroll-contain px-5 py-3.5 pb-6 flex-1 min-h-0">
              {children}
            </div>

            {footer && (
              <div className="shrink-0 bg-white border-t border-[#F0EFFA] px-5 pt-3 pb-4 pb-safe shadow-[0_-6px_18px_-10px_rgba(26,27,46,0.12)]">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  const targetContainer =
    portalContainer ?? (typeof document !== 'undefined' ? document.body : null);
  if (targetContainer) {
    return createPortal(sheetNode, targetContainer);
  }
  return sheetNode;
};
