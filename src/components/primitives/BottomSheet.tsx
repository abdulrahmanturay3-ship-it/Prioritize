import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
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

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const rafId = window.requestAnimationFrame(() => {
      if (panelRef.current && !panelRef.current.contains(document.activeElement)) {
        panelRef.current.focus();
      }
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [open, onClose]);

  const sheetNode = (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className={`${
            portalContainer ? 'absolute' : 'fixed'
          } inset-0 z-[90] pointer-events-auto flex items-end justify-center ${
            isDesktopMode ? 'lg:items-center lg:p-6' : ''
          } bg-[#1A1B2E]/48 backdrop-blur-[2px]`}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            initial={{ y: 40, opacity: 0.9 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 36, mass: 0.9 }}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.35 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 500) {
                onClose();
              }
            }}
            className={`w-full max-h-[90%] flex flex-col bg-white rounded-t-[28px] border-t border-[#E8E6F5] shadow-2xl overflow-hidden outline-none ${
              isDesktopMode
                ? `${maxWidthClass} lg:rounded-[28px] lg:border lg:max-h-[86vh]`
                : ''
            }`}
          >
            {/* Tactile Pull-Down Handle & Header */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="touch-none select-none shrink-0"
            >
              <div
                className={`pt-2.5 pb-1 flex justify-center cursor-grab active:cursor-grabbing ${
                  isDesktopMode ? 'lg:hidden' : ''
                }`}
              >
                <div className="w-11 h-1.5 rounded-full bg-[#D7D4EC]" />
              </div>

              <div className="flex items-center justify-between gap-2.5 px-5 py-3 border-b border-[#F0EFFA]">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="text-base font-extrabold text-[#1A1B2E] truncate">{title}</h2>
                    {badgeText && (
                      <span className="text-[11px] font-bold text-[#5B4BE7] bg-[#ECE9FF] px-2.5 py-0.5 rounded-full shrink-0">
                        {badgeText}
                      </span>
                    )}
                  </div>
                  {subtitle && (
                    <p className="text-xs text-[#6A6C89] mt-0.5 leading-snug line-clamp-2">
                      {subtitle}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onClose}
                  aria-label={`Close ${title}`}
                  className="min-w-[40px] min-h-[40px] -mr-1.5 flex items-center justify-center rounded-full text-[#52546E] hover:bg-[#F7F6FF] hover:text-[#1A1B2E] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" strokeWidth={2} />
                </button>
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
