import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CharlieBlue, type CharlieMood } from '../CharlieBlue';
import { EASE_PREMIUM } from '../../lib/microInteractions';

interface CharlieTypingBubbleProps {
  mood: CharlieMood;
  message: string;
  speakerLabel?: string;
  testId?: string;
}

/**
 * GenSpark-inspired interactive Charlie Blue message bubble.
 * Shows a brief 3-dot thinking cadence when Charlie's prompt updates,
 * then smoothly reveals the tailored reply without ever blocking inputs.
 */
export const CharlieTypingBubble: React.FC<CharlieTypingBubbleProps> = ({
  mood,
  message,
  speakerLabel = 'Charlie Blue',
  testId,
}) => {
  const prefersReduced = useReducedMotion();
  const [typing, setTyping] = useState(false);
  const [displayedMessage, setDisplayedMessage] = useState(message);

  useEffect(() => {
    if (prefersReduced) {
      setTyping(false);
      setDisplayedMessage(message);
      return;
    }
    setTyping(true);
    const timer = window.setTimeout(() => {
      setDisplayedMessage(message);
      setTyping(false);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [message, prefersReduced]);

  return (
    <div className="flex items-start gap-3">
      <div className="shrink-0 mt-0.5">
        <CharlieBlue
          size={46}
          mood={typing ? 'thinking' : mood}
          interactive={false}
          ariaLabel="Charlie Blue personal guide"
        />
      </div>

      <div
        data-testid={testId}
        className="flex-1 min-w-0 rounded-2xl rounded-tl-md bg-[#F6F4FF] dark:bg-[#191C36] border border-[#E5E0FA] dark:border-[#2E3259] px-3.5 py-2.5"
      >
        <div className="text-[11px] font-extrabold text-[#5B4BE7] dark:text-[#B5ACFF] mb-0.5">
          {speakerLabel}
        </div>
        <AnimatePresence mode="wait" initial={false}>
          {typing ? (
            <motion.div
              key="dots"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
              className="flex items-center gap-1.5 py-1.5"
              aria-label="Charlie Blue is replying"
            >
              {[0, 1, 2].map((idx) => (
                <motion.span
                  key={idx}
                  animate={{ y: [0, -3, 0], opacity: [0.4, 1, 0.4] }}
                  transition={{
                    duration: 0.55,
                    repeat: Infinity,
                    delay: idx * 0.11,
                    ease: 'easeInOut',
                  }}
                  className="w-1.5 h-1.5 rounded-full bg-[#5B4BE7] dark:bg-[#B5ACFF]"
                />
              ))}
            </motion.div>
          ) : (
            <motion.p
              key={displayedMessage}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE_PREMIUM }}
              className="text-[13px] sm:text-[13.5px] font-bold text-[#1A1B2E] dark:text-[#F4F5FF] leading-snug"
            >
              {displayedMessage}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
