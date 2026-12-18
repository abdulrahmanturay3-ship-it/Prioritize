import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  BarChart3,
  Check,
  ExternalLink,
  Flame,
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  Plus,
  Repeat,
  Send,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { JarvisProposedAction } from '../domain/jarvisEngine';
import { parseLocalJarvisCommand } from '../domain/jarvisEngine';
import {
  buildCharlieSmartStarters,
  sanitizeCharlieHistory,
  type CharlieScheduleContext,
} from '../domain/charlieBehavior';
import type { SearchGroundingSource } from '../domain/types';
import { BottomSheet } from './primitives/BottomSheet';
import { CharlieBlue, type CharlieMood } from './CharlieBlue';
import { EASE_PREMIUM, SPRING_SNAPPY, triggerHaptic } from '../lib/microInteractions';

interface JarvisMessage {
  id: string;
  role: 'user' | 'jarvis';
  text: string;
  actions?: JarvisProposedAction[];
  sources?: SearchGroundingSource[];
  suggestedSteps?: string[];
  appliedIndices?: number[];
  addedSteps?: number[];
}

export type CharlieHubTab = 'talk' | 'habits' | 'routines' | 'insights';

interface JarvisCommandSheetProps {
  open: boolean;
  onClose: () => void;
  firstName: string;
  todayKey: string;
  isAuthenticated: boolean;
  isOnline: boolean;
  initialPrompt?: string | null;
  scheduleContext?: CharlieScheduleContext | null;
  onClearInitialPrompt?: () => void;
  onSendServerCommand: (
    message: string,
    history: Array<{ role: 'user' | 'assistant'; text: string }>
  ) => Promise<{
    reply: string;
    actions: JarvisProposedAction[];
    sources?: SearchGroundingSource[];
  }>;
  onApplyAction: (action: JarvisProposedAction) => Promise<void>;
  onOpenLiveVoice: () => void;
  onSignInGoogle: () => Promise<void>;
  onOpenAuthModal?: () => void;
  activeTab?: CharlieHubTab;
  onChangeTab?: (tab: CharlieHubTab) => void;
  habitsTabContent?: React.ReactNode;
  routinesTabContent?: React.ReactNode;
  insightsTabContent?: React.ReactNode;
}

const AMBIENT_THINKING_STAGES = [
  'Scanning your open slots...',
  'Balancing around your anchors...',
  'Shaping a calm plan...',
];

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

export const JarvisCommandSheet: React.FC<JarvisCommandSheetProps> = ({
  open,
  onClose,
  firstName,
  todayKey,
  isAuthenticated,
  isOnline,
  initialPrompt = null,
  scheduleContext = null,
  onClearInitialPrompt,
  onSendServerCommand,
  onApplyAction,
  onOpenLiveVoice,
  onSignInGoogle,
  onOpenAuthModal,
  activeTab = 'talk',
  onChangeTab,
  habitsTabContent,
  routinesTabContent,
  insightsTabContent,
}) => {
  const hasHubTabs = Boolean(habitsTabContent || routinesTabContent || insightsTabContent);
  const currentTab: CharlieHubTab = hasHubTabs ? activeTab : 'talk';
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [thinkingStageIdx, setThinkingStageIdx] = useState(0);
  const [applyingKey, setApplyingKey] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [isTypingInput, setIsTypingInput] = useState(false);
  const [justApplied, setJustApplied] = useState(false);
  const [headerPetting, setHeaderPetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedCommand, setLastFailedCommand] = useState<string | null>(null);
  const [messages, setMessages] = useState<JarvisMessage[]>([
    {
      id: 'welcome',
      role: 'jarvis',
      text: `Hey ${firstName}! I'm Charlie Blue. Tell me what you want to schedule, adjust, or plan today, or jump into Live Voice to talk through your full day hands-free.`,
    },
  ]);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const typingIdleTimerRef = useRef<number | null>(null);
  const celebrateTimerRef = useRef<number | null>(null);
  const petTimerRef = useRef<number | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  useEffect(() => {
    if (open && initialPrompt) {
      setInput(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [open, initialPrompt, onClearInitialPrompt]);

  // Cycle subtle ambient thinking stages while Charlie is shaping a plan
  useEffect(() => {
    if (!busy) {
      setThinkingStageIdx(0);
      return;
    }
    const id = window.setInterval(() => {
      setThinkingStageIdx((prev) => (prev + 1) % AMBIENT_THINKING_STAGES.length);
    }, 1450);
    return () => window.clearInterval(id);
  }, [busy]);

  useEffect(() => {
    return () => {
      if (typingIdleTimerRef.current) window.clearTimeout(typingIdleTimerRef.current);
      if (celebrateTimerRef.current) window.clearTimeout(celebrateTimerRef.current);
      if (petTimerRef.current) window.clearTimeout(petTimerRef.current);
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup stop errors
      }
    };
  }, []);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
          .webkitSpeechRecognition
    );

  const toggleVoice = () => {
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setError('Dictation is not supported in this browser. Type your request below or start Live Voice.');
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript ?? '';
        if (transcript.trim()) {
          setInput((prev) => (prev ? `${prev} ${transcript.trim()}` : transcript.trim()));
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setError(null);
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setError('Could not start the microphone. Check browser permissions or type below.');
    }
  };

  const triggerHeaderCelebration = () => {
    setJustApplied(true);
    if (celebrateTimerRef.current) window.clearTimeout(celebrateTimerRef.current);
    celebrateTimerRef.current = window.setTimeout(() => setJustApplied(false), 2200);
  };

  const handleSubmitText = async (rawText: string, options?: { isRetry?: boolean }) => {
    const trimmed = rawText.trim();
    if (!trimmed || busy) return;

    const nextHistory = sanitizeCharlieHistory(messages, 8);

    if (!options?.isRetry) {
      const userMsg: JarvisMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: trimmed,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setIsTypingInput(false);
    }

    setError(null);
    setLastFailedCommand(null);
    setBusy(true);

    try {
      if (isAuthenticated && isOnline) {
        const res = await onSendServerCommand(trimmed, nextHistory);
        const safeReply =
          typeof res?.reply === 'string' && res.reply.trim()
            ? res.reply.trim()
            : Array.isArray(res?.actions) && res.actions.length > 0
              ? `I prepared ${res.actions.length === 1 ? 'this update' : `${res.actions.length} updates`} for your day. Tap Apply Now when you are ready.`
              : null;

        if (!safeReply) {
          setError('Charlie Blue sent an empty response. Please try asking again.');
          setLastFailedCommand(trimmed);
        } else {
          setMessages((prev) => [
            ...prev,
            {
              id: `j-${Date.now()}`,
              role: 'jarvis',
              text: safeReply,
              actions: Array.isArray(res.actions) ? res.actions : [],
              sources: Array.isArray(res.sources) ? res.sources : undefined,
              appliedIndices: [],
            },
          ]);
        }
      } else {
        const local = parseLocalJarvisCommand(trimmed, todayKey);
        setMessages((prev) => [
          ...prev,
          {
            id: `j-${Date.now()}`,
            role: 'jarvis',
            text: local.reply,
            actions: local.actions,
            appliedIndices: [],
          },
        ]);
      }
    } catch (err) {
      setError((err as Error).message || 'Could not complete that request right now.');
      setLastFailedCommand(trimmed);
    } finally {
      setBusy(false);
    }
  };

  const handleApplyCard = async (messageId: string, actionIdx: number, action: JarvisProposedAction) => {
    const key = `${messageId}:${actionIdx}`;
    setApplyingKey(key);
    setError(null);
    try {
      await onApplyAction(action);
      triggerHaptic('success');
      triggerHeaderCelebration();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, appliedIndices: [...(m.appliedIndices ?? []), actionIdx] }
            : m
        )
      );
    } catch (err) {
      setError((err as Error).message || 'Could not apply that change.');
    } finally {
      setApplyingKey(null);
    }
  };

  const handleAddSuggestedStep = async (messageId: string, stepIdx: number, title: string) => {
    const key = `step:${messageId}:${stepIdx}`;
    setApplyingKey(key);
    setError(null);
    try {
      await onApplyAction({
        type: 'CREATE_TASK',
        summary: `Add "${title}"`,
        payload: {
          title: title.slice(0, 140),
          estimateMinutes: 30,
          priority: 'MEDIUM',
          dateKey: todayKey,
          scheduleNow: true,
        },
      });
      triggerHaptic('success');
      triggerHeaderCelebration();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId ? { ...m, addedSteps: [...(m.addedSteps ?? []), stepIdx] } : m
        )
      );
    } catch (err) {
      setError((err as Error).message || 'Could not add that task.');
    } finally {
      setApplyingKey(null);
    }
  };

  const activeStarters = useMemo(
    () => buildCharlieSmartStarters(scheduleContext),
    [scheduleContext]
  );

  // Live reactive Charlie Blue mood inside the chat header
  const headerMood: CharlieMood = busy
    ? 'thinking'
    : listening
      ? 'listening'
      : headerPetting
        ? 'affectionate'
        : justApplied
          ? 'celebrating'
          : error
            ? 'empathy'
            : isTypingInput
              ? 'inspecting'
              : scheduleContext &&
                  scheduleContext.totalTodayCount >= 2 &&
                  scheduleContext.completedTodayCount >= scheduleContext.totalTodayCount
                ? 'proud'
                : 'greeting';

  const headerSubtitle = busy
    ? AMBIENT_THINKING_STAGES[thinkingStageIdx]
    : listening
      ? 'Listening...'
      : headerPetting
        ? 'Hehe, ready!'
        : justApplied
          ? 'Timeline updated!'
          : error
            ? 'Hit a snag — see below'
            : isTypingInput
              ? 'Reading along...'
              : scheduleContext && scheduleContext.overdueCount > 0
                ? `${scheduleContext.overdueCount} to rebalance · ready`
                : scheduleContext && scheduleContext.inboxCount > 0
                  ? `${scheduleContext.inboxCount} inbox ready`
                  : scheduleContext &&
                      scheduleContext.totalTodayCount >= 2 &&
                      scheduleContext.completedTodayCount >= scheduleContext.totalTodayCount
                    ? 'All done today!'
                    : 'Watching your day';

  const hubTabs: Array<{ id: CharlieHubTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'talk', label: 'Talk', icon: MessageCircle },
    { id: 'habits', label: 'Habits', icon: Flame },
    { id: 'routines', label: 'Routines', icon: Repeat },
    { id: 'insights', label: 'Insights', icon: BarChart3 },
  ];

  const tabOrder: readonly CharlieHubTab[] = ['talk', 'habits', 'routines', 'insights'];
  const [visitedTabs, setVisitedTabs] = useState<Set<CharlieHubTab>>(() => new Set([currentTab]));
  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(currentTab)) return prev;
      const next = new Set(prev);
      next.add(currentTab);
      return next;
    });
  }, [currentTab]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Charlie Blue"
      badgeText={isAuthenticated ? 'Live AI' : 'Quick Mode'}
      maxWidthClass="lg:max-w-[680px]"
      footer={
        currentTab === 'talk' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmitText(input);
            }}
            className="space-y-2"
          >
            <div className="flex items-center gap-2">
              {speechSupported && (
                <button
                  type="button"
                  onClick={toggleVoice}
                  aria-label={listening ? 'Stop voice listening' : 'Dictate command'}
                  className={`min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center shrink-0 transition cursor-pointer ${
                    listening
                      ? 'bg-[#C63636] text-white animate-pulse'
                      : 'bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8]'
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              )}
              <input
                type="text"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setIsTypingInput(e.target.value.trim().length > 0);
                  if (typingIdleTimerRef.current) window.clearTimeout(typingIdleTimerRef.current);
                  typingIdleTimerRef.current = window.setTimeout(() => {
                    setIsTypingInput(false);
                  }, 2000);
                }}
                onBlur={() => setIsTypingInput(false)}
                placeholder={
                  listening
                    ? 'Charlie Blue is listening...'
                    : 'Ask Charlie Blue to schedule, organize, or replan your day...'
                }
                aria-label="Ask Charlie Blue"
                className="flex-1 min-w-0 rounded-2xl bg-[#F7F6FF] border border-[#DFDAFF] focus:border-[#5B4BE7] px-3.5 py-2.5 text-sm font-semibold text-[#1A1B2E] placeholder:text-[#8E90AA] outline-none"
              />
              <motion.button
                type="submit"
                disabled={busy || !input.trim()}
                whileTap={{ scale: 0.94 }}
                aria-label="Send"
                className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-45 text-white flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </motion.button>
            </div>
          </form>
        ) : undefined
      }
    >
      <div className="space-y-3">
        {hasHubTabs && onChangeTab && (
          <div
            data-testid="charlie-hub-tabs"
            role="tablist"
            aria-label="Charlie Blue Hub"
            className="relative grid grid-cols-4 gap-1 rounded-2xl bg-[#F3F1FC] dark:bg-[#1E213C] p-1 border border-[#E5E0FA] dark:border-[#2E3258]"
          >
            {/* Deterministic sliding active pill immune to BottomSheet drag transforms */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-1"
            >
              <motion.div
                animate={{ x: `${Math.max(0, tabOrder.indexOf(currentTab)) * 100}%` }}
                transition={SPRING_SNAPPY}
                className="h-full w-1/4 pr-0.5 pl-0.5"
              >
                <div className="h-full w-full rounded-xl bg-[#5B4BE7] shadow-xs" />
              </motion.div>
            </div>
            {hubTabs.map((tab) => {
              const Icon = tab.icon;
              const isSelected = currentTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-testid={`charlie-tab-${tab.id}`}
                  onClick={() => {
                    triggerHaptic('tap');
                    onChangeTab(tab.id);
                  }}
                  className={`relative z-10 min-h-[38px] px-1 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'text-white'
                      : 'text-[#52546E] dark:text-[#A4A8C7] hover:text-[#1A1B2E] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="space-y-3">
          {habitsTabContent && (visitedTabs.has('habits') || currentTab === 'habits') && (
            <div
              data-testid="charlie-panel-habits"
              className={currentTab === 'habits' ? 'space-y-3' : 'hidden'}
            >
              {habitsTabContent}
            </div>
          )}
          {routinesTabContent && (visitedTabs.has('routines') || currentTab === 'routines') && (
            <div
              data-testid="charlie-panel-routines"
              className={currentTab === 'routines' ? 'space-y-3' : 'hidden'}
            >
              {routinesTabContent}
            </div>
          )}
          {insightsTabContent && (visitedTabs.has('insights') || currentTab === 'insights') && (
            <div
              data-testid="charlie-panel-insights"
              className={currentTab === 'insights' ? 'space-y-3' : 'hidden'}
            >
              {insightsTabContent}
            </div>
          )}
          <div className={currentTab === 'talk' || !hasHubTabs ? 'space-y-3' : 'hidden'}>
        {/* Interactive Charlie Blue + 1-Tap Live Voice Launch Bar */}
        <div
          data-testid="charlie-chat-header"
          className="flex items-center justify-between gap-2 rounded-2xl bg-[#F5F7FF] border border-[#DCE6FF] px-3 py-2"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CharlieBlue
              size={44}
              mood={headerMood}
              lookAt={isTypingInput ? 'down' : undefined}
              onPet={() => {
                setHeaderPetting(true);
                if (petTimerRef.current) window.clearTimeout(petTimerRef.current);
                petTimerRef.current = window.setTimeout(() => setHeaderPetting(false), 2000);
              }}
              ariaLabel="Charlie Blue in chat (tap or hold to pet)"
              className="shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-[#1E3A8A] truncate">Charlie Blue</div>
              <div className="text-[11px] font-semibold text-[#52546E] truncate">
                {headerSubtitle}
              </div>
            </div>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              onClose();
              onOpenLiveVoice();
            }}
            className="min-h-[36px] px-3 rounded-xl bg-[#FBC94A] hover:bg-[#F5BE32] text-[#1A1B2E] text-xs font-extrabold inline-flex items-center gap-1.5 border-b-2 border-[#D49D1F] shrink-0 transition cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Live Voice</span>
          </motion.button>
        </div>

        {!isAuthenticated && (
          <div className="rounded-2xl bg-[#F5F3FF] border border-[#E1DCFF] px-3.5 py-2.5 flex items-center justify-between gap-2.5">
            <div className="text-[11px] font-semibold text-[#4332C8] leading-snug">
              Sign in or create an account for Charlie Blue AI planning, Live Voice, and cloud sync.
            </div>
            <button
              type="button"
              onClick={() => {
                if (onOpenAuthModal) {
                  onOpenAuthModal();
                } else {
                  void onSignInGoogle();
                }
              }}
              className="min-h-[32px] px-3 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        )}

        {/* Smart Schedule-Aware 1-Tap Starters */}
        <div data-testid="charlie-smart-starters" className="flex flex-wrap gap-1.5">
          {activeStarters.map((chip) => (
            <motion.button
              key={chip.label}
              type="button"
              disabled={busy}
              whileTap={{ scale: 0.95 }}
              onClick={() => {
                triggerHaptic('tap');
                void handleSubmitText(chip.text);
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F7F6FF] hover:bg-[#ECE9FF] border border-[#E4DFF8] text-[11px] font-bold text-[#4332C8] transition cursor-pointer"
            >
              {chip.label}
            </motion.button>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-[#FDECEC] border border-[#F5C6C6] px-3.5 py-2.5 text-xs font-semibold text-[#A62828] flex items-center justify-between gap-2.5"
          >
            <span className="leading-snug flex-1 min-w-0">{error}</span>
            <div className="flex items-center gap-2 shrink-0">
              {lastFailedCommand && !busy && (
                <button
                  type="button"
                  onClick={() => void handleSubmitText(lastFailedCommand, { isRetry: true })}
                  className="min-h-[30px] px-2.5 rounded-xl bg-[#A62828] hover:bg-[#8A1F1F] text-white text-[11px] font-extrabold cursor-pointer transition"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setLastFailedCommand(null);
                }}
                className="text-[11px] font-extrabold text-[#A62828] hover:underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Conversation Thread + Actionable Preview Cards + Grounded Sources */}
        <div className="space-y-2.5 pt-1">
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.2, ease: EASE_PREMIUM }}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                  msg.role === 'user'
                    ? 'bg-[#5B4BE7] text-white font-semibold rounded-br-sm'
                    : 'bg-[#F7F6FF] border border-[#E8E4FA] text-[#1A1B2E] font-medium rounded-bl-sm'
                }`}
              >
                {msg.role === 'jarvis' && (
                  <div className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#2563EB] mb-1">
                    <Sparkles className="w-3 h-3" />
                    <span>Charlie Blue</span>
                  </div>
                )}
                <p>{msg.text}</p>

                {/* Grounding Citations */}
                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-[#E4DFF8] space-y-1.5">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#6A6C89]">
                      Sources
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.sources.map((src) => (
                        <a
                          key={src.uri}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#DFDAFA] hover:border-[#5B4BE7] text-[11px] font-bold text-[#4332C8] transition max-w-full"
                        >
                          <span className="truncate max-w-[180px]">{src.title}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Actionable Suggested Steps from Web Research */}
              {msg.suggestedSteps && msg.suggestedSteps.length > 0 && (
                <div className="w-full max-w-[94%] mt-2 space-y-1.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#6A6C89] px-1">
                    Add steps to today&apos;s plan
                  </div>
                  {msg.suggestedSteps.map((stepText, idx) => {
                    const isAdded = msg.addedSteps?.includes(idx) ?? false;
                    const key = `step:${msg.id}:${idx}`;
                    const isAdding = applyingKey === key;
                    return (
                      <div
                        key={key}
                        className="rounded-2xl bg-white border border-[#DFDAFA] px-3 py-2.5 flex items-center justify-between gap-2.5"
                      >
                        <span className="text-xs font-bold text-[#1A1B2E] leading-snug">
                          {stepText}
                        </span>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.95 }}
                          disabled={isAdded || isAdding || !isOnline}
                          onClick={() => void handleAddSuggestedStep(msg.id, idx, stepText)}
                          className={`min-h-[34px] px-3 rounded-xl text-[11px] font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1 transition cursor-pointer ${
                            isAdded
                              ? 'bg-[#E6F6EE] text-[#1E7A4F]'
                              : 'bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8]'
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <Check className="w-3 h-3" strokeWidth={2.6} />
                              <span>Added</span>
                            </>
                          ) : isAdding ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <>
                              <Plus className="w-3 h-3" />
                              <span>Add Task</span>
                            </>
                          )}
                        </motion.button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 1-Tap Charlie Blue Function Call Action Cards */}
              {msg.actions && msg.actions.length > 0 && (
                <div className="w-full max-w-[94%] mt-2 space-y-2">
                  {msg.actions.map((action, idx) => {
                    const isApplied = msg.appliedIndices?.includes(idx) ?? false;
                    const key = `${msg.id}:${idx}`;
                    const isApplying = applyingKey === key;
                    return (
                      <div
                        key={key}
                        className="rounded-2xl bg-white border-2 border-[#DCD6FF] p-3 flex items-center justify-between gap-2.5 shadow-2xs"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <span className="w-7 h-7 rounded-xl bg-[#ECE9FF] text-[#4332C8] flex items-center justify-center shrink-0 mt-0.5">
                            <Wand2 className="w-3.5 h-3.5" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#5B4BE7]">
                              {action.type.replace(/_/g, ' ')}
                            </div>
                            <div className="text-xs font-extrabold text-[#1A1B2E] leading-snug">
                              {action.summary}
                            </div>
                          </div>
                        </div>

                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.94 }}
                          disabled={isApplied || isApplying || !isOnline}
                          onClick={() => void handleApplyCard(msg.id, idx, action)}
                          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1 transition cursor-pointer ${
                            isApplied
                              ? 'bg-[#E6F6EE] text-[#1E7A4F]'
                              : 'bg-[#FBC94A] hover:bg-[#F5BE32] text-[#1A1B2E] border-b-2 border-[#D49D1F]'
                          }`}
                        >
                          {isApplied ? (
                            <>
                              <Check className="w-3.5 h-3.5" strokeWidth={2.6} />
                              <span>Applied</span>
                            </>
                          ) : isApplying ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Applying...</span>
                            </>
                          ) : (
                            <span>Apply Now</span>
                          )}
                        </motion.button>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          ))}

          {/* Live Staged Ambient Thinking Bubble while Charlie shapes a plan */}
          {busy && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: EASE_PREMIUM }}
              className="flex items-start"
            >
              <div className="rounded-2xl rounded-bl-sm bg-[#F7F6FF] border border-[#E8E4FA] px-3.5 py-2.5 inline-flex items-center gap-2.5 text-xs font-semibold text-[#4332C8]">
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <motion.span
                    className="w-1.5 h-1.5 rounded-full bg-[#5B4BE7]"
                    animate={{ y: [0, -3, 0], opacity: [0.4, 1, 0.4] }}
                    transition={{ repeat: Infinity, duration: 0.9, ease: 'easeInOut' }}
                  />
                  <motion.span
                    className="w-1.5 h-1.5 rounded-full bg-[#818CF8]"
                    animate={{ y: [0, -3, 0], opacity: [0.4, 1, 0.4] }}
                    transition={{ repeat: Infinity, duration: 0.9, delay: 0.18, ease: 'easeInOut' }}
                  />
                  <motion.span
                    className="w-1.5 h-1.5 rounded-full bg-[#FBC94A]"
                    animate={{ y: [0, -3, 0], opacity: [0.4, 1, 0.4] }}
                    transition={{ repeat: Infinity, duration: 0.9, delay: 0.36, ease: 'easeInOut' }}
                  />
                </span>
                <span>{AMBIENT_THINKING_STAGES[thinkingStageIdx]}</span>
              </div>
            </motion.div>
          )}

          <div ref={scrollEndRef} />
        </div>
          </div>
        </div>
      </div>
    </BottomSheet>
  );
};
