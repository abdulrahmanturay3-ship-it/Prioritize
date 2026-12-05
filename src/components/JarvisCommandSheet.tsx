import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  Globe,
  Loader2,
  Mic,
  MicOff,
  Plus,
  Send,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { JarvisProposedAction } from '../domain/jarvisEngine';
import { parseLocalJarvisCommand } from '../domain/jarvisEngine';
import type { SearchGroundingSource } from '../domain/types';
import { BottomSheet } from './primitives/BottomSheet';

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

interface JarvisCommandSheetProps {
  open: boolean;
  onClose: () => void;
  firstName: string;
  todayKey: string;
  isAuthenticated: boolean;
  isOnline: boolean;
  initialPrompt?: string | null;
  initialMode?: 'plan' | 'search';
  onClearInitialPrompt?: () => void;
  onSendServerCommand: (
    message: string,
    history: Array<{ role: 'user' | 'assistant'; text: string }>
  ) => Promise<{
    reply: string;
    actions: JarvisProposedAction[];
    sources?: SearchGroundingSource[];
  }>;
  onSendSearchPlan: (query: string) => Promise<{
    reply: string;
    sources: SearchGroundingSource[];
    suggestedSteps: string[];
  }>;
  onApplyAction: (action: JarvisProposedAction) => Promise<void>;
  onOpenLiveVoice: () => void;
  onSignInGoogle: () => Promise<void>;
}

const PLAN_STARTERS = [
  { label: 'Schedule a 2h focus block', text: 'Schedule Build my app today 2h' },
  { label: 'Add a daily workout at 7am', text: 'Workout every day at 7am for 45m' },
  { label: 'I am behind schedule', text: 'I am behind by 30m, fix my day' },
];

const SEARCH_STARTERS = [
  { label: 'Google Play launch checklist', text: 'Latest Google Play Store app publishing checklist and requirements' },
  { label: 'Half marathon 8-week plan', text: 'Best 8-week beginner half marathon weekly training plan' },
  { label: 'Focus science tips', text: 'Evidence-based time blocking and deep focus strategies' },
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
  initialMode = 'plan',
  onClearInitialPrompt,
  onSendServerCommand,
  onSendSearchPlan,
  onApplyAction,
  onOpenLiveVoice,
  onSignInGoogle,
}) => {
  const [mode, setMode] = useState<'plan' | 'search'>(initialMode);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [applyingKey, setApplyingKey] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<JarvisMessage[]>([
    {
      id: 'welcome',
      role: 'jarvis',
      text: `Hey ${firstName}. Ask me to schedule tasks, search the live web to build an up-to-date action plan, or switch to Live Voice for a hands-free conversation.`,
    },
  ]);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
    }
  }, [open, initialMode]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  useEffect(() => {
    if (open && initialPrompt) {
      setInput(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [open, initialPrompt, onClearInitialPrompt]);

  useEffect(() => {
    return () => {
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

  const handleSubmitText = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || busy) return;

    const userMsg: JarvisMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextHistory = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({
        role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
        text: m.text,
      }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setError(null);
    setBusy(true);

    try {
      if (mode === 'search') {
        if (!isAuthenticated) {
          setError('Sign in with Google to run live Google Search research and save tasks to your cloud workspace.');
          return;
        }
        const res = await onSendSearchPlan(trimmed);
        setMessages((prev) => [
          ...prev,
          {
            id: `s-${Date.now()}`,
            role: 'jarvis',
            text: res.reply,
            sources: res.sources,
            suggestedSteps: res.suggestedSteps,
            addedSteps: [],
          },
        ]);
      } else if (isAuthenticated && isOnline) {
        const res = await onSendServerCommand(trimmed, nextHistory);
        setMessages((prev) => [
          ...prev,
          {
            id: `j-${Date.now()}`,
            role: 'jarvis',
            text: res.reply,
            actions: res.actions,
            sources: res.sources,
            appliedIndices: [],
          },
        ]);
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

  const activeStarters = mode === 'search' ? SEARCH_STARTERS : PLAN_STARTERS;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={mode === 'search' ? 'Web Research & Planner' : 'Jarvis Assistant'}
      badgeText={mode === 'search' ? 'Google Search' : isAuthenticated ? 'Live AI' : 'Quick Mode'}
      footer={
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
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                listening
                  ? 'Listening...'
                  : mode === 'search'
                    ? 'Research any topic with Google Search to create tasks...'
                    : 'Ask Jarvis to schedule, search, or replan today...'
              }
              aria-label={mode === 'search' ? 'Search web and plan' : 'Ask Jarvis'}
              className="flex-1 min-w-0 rounded-2xl bg-[#F7F6FF] border border-[#DFDAFF] focus:border-[#5B4BE7] px-3.5 py-2.5 text-sm font-semibold text-[#1A1B2E] placeholder:text-[#8E90AA] outline-none"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Send"
              className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-45 text-white flex items-center justify-center shrink-0 transition cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </form>
      }
    >
      <div className="space-y-3">
        {/* Mode Switcher + 1-Tap Live Voice Launch */}
        <div className="flex items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Assistant mode"
            className="inline-flex items-center rounded-xl bg-[#F2F0FC] p-1 border border-[#E4DFF8]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'plan'}
              onClick={() => setMode('plan')}
              className={`min-h-[32px] px-3 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
                mode === 'plan'
                  ? 'bg-white text-[#4332C8] shadow-2xs'
                  : 'text-[#6A6C89] hover:text-[#1A1B2E]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Plan</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'search'}
              onClick={() => setMode('search')}
              className={`min-h-[32px] px-3 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
                mode === 'search'
                  ? 'bg-white text-[#4332C8] shadow-2xs'
                  : 'text-[#6A6C89] hover:text-[#1A1B2E]'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Web Search</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenLiveVoice();
            }}
            className="min-h-[36px] px-3 rounded-xl bg-[#FBC94A] hover:bg-[#F5BE32] text-[#1A1B2E] text-xs font-extrabold inline-flex items-center gap-1.5 border-b-2 border-[#D49D1F] shrink-0 transition cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Live Voice</span>
          </button>
        </div>

        {!isAuthenticated && (
          <div className="rounded-2xl bg-[#F5F3FF] border border-[#E1DCFF] px-3.5 py-2.5 flex items-center justify-between gap-2.5">
            <div className="text-[11px] font-semibold text-[#4332C8] leading-snug">
              Sign in with Google for live Google Search planning, Gemini AI, and cloud sync.
            </div>
            <button
              type="button"
              onClick={() => void onSignInGoogle()}
              className="min-h-[32px] px-3 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        )}

        {/* Quick 1-Tap Starters */}
        <div className="flex flex-wrap gap-1.5">
          {activeStarters.map((chip) => (
            <button
              key={chip.label}
              type="button"
              disabled={busy}
              onClick={() => void handleSubmitText(chip.text)}
              className="min-h-[34px] px-3 py-1.5 rounded-xl bg-[#F7F6FF] hover:bg-[#ECE9FF] border border-[#E4DFF8] text-[11px] font-bold text-[#4332C8] transition cursor-pointer"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-[#FDECEC] border border-[#F5C6C6] px-3.5 py-2.5 text-xs font-semibold text-[#C63636]"
          >
            {error}
          </div>
        )}

        {/* Conversation Thread + Actionable Preview Cards + Grounded Sources */}
        <div className="space-y-2.5 pt-1">
          {messages.map((msg) => (
            <div
              key={msg.id}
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
                  <div className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#5B4BE7] mb-1">
                    {msg.sources && msg.sources.length > 0 ? (
                      <Globe className="w-3 h-3" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    <span>{msg.sources && msg.sources.length > 0 ? 'Grounded with Google Search' : 'Jarvis'}</span>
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
                        <button
                          type="button"
                          disabled={isAdded || isAdding || !isOnline}
                          onClick={() => void handleAddSuggestedStep(msg.id, idx, stepText)}
                          className={`min-h-[32px] px-3 rounded-xl text-[11px] font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1 transition cursor-pointer ${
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
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 1-Tap Jarvis Function Call Action Cards */}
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

                        <button
                          type="button"
                          disabled={isApplied || isApplying || !isOnline}
                          onClick={() => void handleApplyCard(msg.id, idx, action)}
                          className={`min-h-[36px] px-3.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1 transition cursor-pointer ${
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
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
          <div ref={scrollEndRef} />
        </div>
      </div>
    </BottomSheet>
  );
};
