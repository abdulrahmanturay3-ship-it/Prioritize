import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Repeat,
  Send,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { LiveVoiceClient, type LiveVoiceStatus } from '../lib/liveVoiceClient';
import { apiRequest } from '../lib/api';
import { getPersonaVoiceExamples } from '../domain/personaTemplates';
import type { UserPersona } from '../domain/types';
import { BottomSheet } from './primitives/BottomSheet';
import { CharlieBlue } from './CharlieBlue';

interface TranscriptTurn {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
}

interface PlannedDayItem {
  title: string;
  startTimeLabel: string;
  durationMinutes: number;
  kind: 'routine' | 'task';
  category: string;
}

interface LiveVoiceModalProps {
  open: boolean;
  onClose: () => void;
  firstName: string;
  todayKey: string;
  persona?: UserPersona;
  careerRole?: string;
  isAuthenticated: boolean;
  isOnline: boolean;
  getAuthToken: () => Promise<string>;
  onSignInGoogle: () => Promise<void>;
  onOpenAuthModal?: () => void;
  onWorkspaceUpdated: (summary: string) => void;
}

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

export const LiveVoiceModal: React.FC<LiveVoiceModalProps> = ({
  open,
  onClose,
  firstName,
  todayKey,
  persona,
  careerRole,
  isAuthenticated,
  isOnline,
  getAuthToken,
  onSignInGoogle,
  onOpenAuthModal,
  onWorkspaceUpdated,
}) => {
  const voiceExamples = React.useMemo(
    () => getPersonaVoiceExamples(persona, careerRole),
    [persona, careerRole]
  );
  const clientRef = useRef<LiveVoiceClient | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const [status, setStatus] = useState<LiveVoiceStatus>('idle');
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);

  // Speak-to-Day-Plan structured Gemini Flash builder state
  const [dayIdea, setDayIdea] = useState('');
  const [dictatingIdea, setDictatingIdea] = useState(false);
  const [buildingDay, setBuildingDay] = useState(false);
  const [plannedSummary, setPlannedSummary] = useState<string | null>(null);
  const [plannedItems, setPlannedItems] = useState<PlannedDayItem[]>([]);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
          .webkitSpeechRecognition
    );

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, status, plannedItems]);

  useEffect(() => {
    if (!open) {
      if (clientRef.current) {
        clientRef.current.disconnect();
        clientRef.current = null;
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop cleanup errors
      }
      setStatus('idle');
      setSpeaking(false);
      setMuted(false);
      setDictatingIdea(false);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      clientRef.current?.disconnect();
      clientRef.current = null;
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  const appendOrMergeTurn = (role: 'user' | 'assistant', chunk: string) => {
    if (!chunk) return;
    setTurns((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        return [...prev.slice(0, -1), { ...last, text: `${last.text}${chunk}` }];
      }
      return [...prev, { id: `${role}-${Date.now()}-${Math.random()}`, role, text: chunk }];
    });
  };

  const handleStartLive = async () => {
    if (!isAuthenticated || !isOnline) return;
    setError(null);
    setTurns([]);

    try {
      const token = await getAuthToken();
      clientRef.current?.disconnect();

      const client = new LiveVoiceClient({
        onStatusChange: (next) => setStatus(next),
        onInputTranscript: (text) => appendOrMergeTurn('user', text),
        onOutputTranscript: (text) => appendOrMergeTurn('assistant', text),
        onTurnComplete: () => {
          // Next incoming transcript starts a fresh bubble when role switches
        },
        onWorkspaceUpdated: (summary) => {
          setTurns((prev) => [
            ...prev,
            { id: `sys-${Date.now()}`, role: 'system', text: summary },
          ]);
          onWorkspaceUpdated(summary);
        },
        onError: (msg) => setError(msg),
        onSpeakingChange: (isSpeaking) => setSpeaking(isSpeaking),
      });

      clientRef.current = client;
      await client.connect(token, todayKey, { tokenProvider: getAuthToken });
    } catch (err) {
      setStatus('error');
      setError((err as Error).message || 'Could not start live voice session.');
    }
  };

  const handleEndLive = () => {
    clientRef.current?.disconnect();
    clientRef.current = null;
    setStatus('idle');
    setSpeaking(false);
    setMuted(false);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    clientRef.current?.setMuted(next);
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = textInput.trim();
    if (!clean || status !== 'live' || !clientRef.current) return;
    setTurns((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: clean }]);
    clientRef.current.sendText(clean);
    setTextInput('');
  };

  const handleToggleDictateIdea = () => {
    if (dictatingIdea) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setDictatingIdea(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setError('Voice dictation is not supported in this browser. Type your rough day idea below.');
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
          setDayIdea((prev) => (prev ? `${prev} ${transcript.trim()}` : transcript.trim()));
        }
      };
      rec.onerror = () => setDictatingIdea(false);
      rec.onend = () => setDictatingIdea(false);
      recognitionRef.current = rec;
      setError(null);
      setDictatingIdea(true);
      rec.start();
    } catch {
      setDictatingIdea(false);
      setError('Could not access the microphone. Allow mic permission or type your day idea below.');
    }
  };

  const handleBuildStructuredDay = async (overrideIdea?: string) => {
    const clean = (overrideIdea ?? dayIdea).trim();
    if (!clean || buildingDay || !isAuthenticated || !isOnline) return;
    setError(null);
    setBuildingDay(true);
    setPlannedSummary(null);
    setPlannedItems([]);

    try {
      const token = await getAuthToken();
      const result = await apiRequest<{
        summary: string;
        createdCount: number;
        items: PlannedDayItem[];
      }>('/api/ai/voice-day-plan', {
        method: 'POST',
        token,
        body: { spokenIdea: clean, todayKey },
      });

      setPlannedSummary(result.summary);
      setPlannedItems(result.items ?? []);
      setDayIdea('');
      onWorkspaceUpdated(
        result.createdCount > 0
          ? `Planned ${result.createdCount} blocks from morning to evening`
          : result.summary
      );
    } catch (err) {
      setError(
        (err as Error).message || 'Could not structure your day right now. Please try again.'
      );
    } finally {
      setBuildingDay(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        handleEndLive();
        onClose();
      }}
      title="Live Voice Session"
      subtitle="Talk hands-free or speak a rough idea of your day — AI structures your tasks and daily discipline from morning to evening."
      badgeText={status === 'live' ? 'Live' : 'Voice AI'}
      footer={
        status === 'live' ? (
          <form onSubmit={handleSendText} className="flex items-center gap-2">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Or type a quick note while talking..."
              aria-label="Send text to live voice assistant"
              className="flex-1 min-w-0 rounded-2xl bg-[#F7F6FF] border border-[#DFDAFF] focus:border-[#5B4BE7] px-3.5 py-2.5 text-sm font-semibold text-[#1A1B2E] placeholder:text-[#8E90AA] outline-none"
            />
            <button
              type="submit"
              disabled={!textInput.trim()}
              aria-label="Send message"
              className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-45 text-white flex items-center justify-center shrink-0 transition cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {!isAuthenticated ? (
          <div className="rounded-2xl bg-[#F6F4FF] border border-[#E2DCFB] p-4 space-y-3 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#ECE9FF] text-[#5B4BE7] flex items-center justify-center mx-auto">
              <Mic className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <div className="text-sm font-extrabold text-[#1A1B2E]">
                Sign in to use Live Voice Planning
              </div>
              <p className="text-xs text-[#52546E] leading-relaxed">
                Sign in with your account so Charlie Blue Live can listen to your day idea and save
                your morning-to-evening schedule straight to your private timeline.
              </p>
            </div>
            <button
              type="button"
              onClick={() => (onOpenAuthModal ? onOpenAuthModal() : void onSignInGoogle())}
              className="w-full min-h-[46px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-sm font-extrabold transition cursor-pointer"
            >
              Create Account or Sign In
            </button>
          </div>
        ) : (
          <>
            {/* 1. Real-Time Two-Way Live Voice Session */}
            <div className="rounded-[24px] bg-linear-to-br from-[#4332C8] via-[#5B4BE7] to-[#7C5FF6] text-white p-5 flex flex-col items-center text-center gap-3.5 shadow-md shadow-[#5B4BE7]/20">
              <div className="relative flex items-center justify-center">
                {status === 'live' && (
                  <motion.span
                    aria-hidden="true"
                    animate={{
                      scale: speaking ? [1, 1.32, 1] : muted ? 1 : [1, 1.15, 1],
                      opacity: speaking ? [0.45, 0.15, 0.45] : 0.25,
                    }}
                    transition={{
                      duration: speaking ? 1.1 : 2.1,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="absolute w-24 h-24 rounded-full bg-[#FBC94A]"
                  />
                )}
                <div className="relative flex items-center justify-center">
                  <CharlieBlue
                    size={76}
                    mood={
                      status === 'connecting'
                        ? 'thinking'
                        : status === 'live'
                          ? speaking
                            ? 'celebrating'
                            : muted
                              ? 'sleepy'
                              : 'listening'
                          : 'greeting'
                    }
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-sm font-extrabold">
                  {status === 'connecting'
                    ? 'Connecting to Charlie Blue Live...'
                    : status === 'live'
                      ? speaking
                        ? 'Charlie Blue is speaking...'
                        : muted
                          ? 'Microphone muted'
                          : `Charlie Blue is listening to ${firstName}...`
                      : 'Talk Live with Charlie Blue'}
                </div>
                <p className="text-xs text-white/85 max-w-xs leading-relaxed">
                  {status === 'live'
                    ? voiceExamples.liveHint
                    : 'Tap Start Voice Session to talk through your goals, priorities, and daily rhythm hands-free.'}
                </p>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                {status !== 'live' && status !== 'connecting' ? (
                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={() => void handleStartLive()}
                    className="min-h-[44px] px-5 rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] disabled:opacity-50 text-[#1A1B2E] text-xs font-extrabold inline-flex items-center gap-2 border-b-[3px] border-[#D49D1F] transition cursor-pointer"
                  >
                    <Mic className="w-4 h-4" />
                    <span>Start Voice Session</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleToggleMute}
                      className={`min-h-[42px] px-4 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition cursor-pointer ${
                        muted
                          ? 'bg-white text-[#4332C8] border-white'
                          : 'bg-white/15 hover:bg-white/25 text-white border-white/30'
                      }`}
                    >
                      {muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                      <span>{muted ? 'Unmute' : 'Mute'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleEndLive}
                      className="min-h-[42px] px-4 rounded-xl bg-[#C63636] hover:bg-[#AF2D2D] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <PhoneOff className="w-3.5 h-3.5" />
                      <span>End</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* 2. Speak or Type Rough Day Idea -> Auto-Build Morning-to-Evening Schedule */}
            {status !== 'live' && (
              <div className="rounded-[22px] bg-[#F8F7FF] border border-[#E5E1FA] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[#1A1B2E] flex items-center gap-1.5">
                      <Wand2 className="w-3.5 h-3.5 text-[#5B4BE7]" />
                      <span>Auto-Build Full Day from Voice or Rough Idea</span>
                    </div>
                    <p className="text-[11px] text-[#5E607A] mt-0.5 leading-snug">
                      Speak or type what you want to achieve today (craft, workouts, discipline, meals) and AI books your whole day.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {voiceExamples.quickIdeas.map((idea) => (
                    <button
                      key={idea.label}
                      type="button"
                      disabled={buildingDay}
                      onClick={() => setDayIdea(idea.prompt)}
                      className="min-h-[30px] px-2.5 py-1 rounded-xl bg-white hover:bg-[#ECE9FF] border border-[#E2DDF8] text-[11px] font-bold text-[#4332C8] transition cursor-pointer"
                    >
                      {idea.label}
                    </button>
                  ))}
                </div>

                <textarea
                  value={dayIdea}
                  onChange={(e) => setDayIdea(e.target.value)}
                  rows={3}
                  placeholder={voiceExamples.placeholder}
                  aria-label="Describe your rough day idea"
                  className="w-full rounded-2xl bg-white border border-[#DFDAFF] focus:border-[#5B4BE7] px-3.5 py-2.5 text-xs font-semibold text-[#1A1B2E] placeholder:text-[#8E90AA] outline-none resize-none"
                />

                <div className="flex items-center gap-2">
                  {speechSupported && (
                    <button
                      type="button"
                      disabled={buildingDay}
                      onClick={handleToggleDictateIdea}
                      className={`min-h-[42px] px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                        dictatingIdea
                          ? 'bg-[#C63636] text-white animate-pulse'
                          : 'bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8]'
                      }`}
                    >
                      {dictatingIdea ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                      <span>{dictatingIdea ? 'Stop' : 'Speak Idea'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={buildingDay || !dayIdea.trim() || !isOnline}
                    onClick={() => void handleBuildStructuredDay()}
                    className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    {buildingDay ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Planning your day...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Build &amp; Schedule My Day</span>
                      </>
                    )}
                  </button>
                </div>

                {plannedSummary && (
                  <div className="rounded-2xl bg-white border border-[#D8EEDB] p-3 space-y-2">
                    <div className="flex items-start gap-2 text-xs font-bold text-[#1E7A4F]">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{plannedSummary}</span>
                    </div>
                    {plannedItems.length > 0 && (
                      <div className="divide-y divide-[#F2F0FA] pt-1">
                        {plannedItems.map((item, idx) => (
                          <div
                            key={`${item.title}-${idx}`}
                            className="py-1.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              {item.kind === 'routine' ? (
                                <Repeat className="w-3 h-3 text-[#5B4BE7] shrink-0" />
                              ) : (
                                <Clock className="w-3 h-3 text-[#5B4BE7] shrink-0" />
                              )}
                              <span className="font-bold text-[#1A1B2E] truncate">
                                {item.title}
                              </span>
                            </div>
                            <span className="text-[11px] font-semibold text-[#6A6C89] tabular-nums shrink-0">
                              {item.startTimeLabel} · {item.durationMinutes}m
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-2xl bg-[#FDECEC] border border-[#F5C6C6] px-3.5 py-2.5 text-xs font-semibold text-[#C63636]"
              >
                {error}
              </div>
            )}

            {/* Live Transcript Thread */}
            {turns.length > 0 && (
              <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                {turns.map((turn) =>
                  turn.role === 'system' ? (
                    <div
                      key={turn.id}
                      className="rounded-xl bg-[#E6F6EE] border border-[#BFE6D1] px-3 py-2 text-xs font-bold text-[#1E7A4F] inline-flex items-center gap-2 w-full"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{turn.text}</span>
                    </div>
                  ) : (
                    <div
                      key={turn.id}
                      className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                          turn.role === 'user'
                            ? 'bg-[#5B4BE7] text-white font-semibold rounded-br-sm'
                            : 'bg-[#F7F6FF] border border-[#E6E2FA] text-[#1A1B2E] font-medium rounded-bl-sm'
                        }`}
                      >
                        {turn.role === 'assistant' && (
                          <div className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#5B4BE7] mb-0.5">
                            <Sparkles className="w-3 h-3" />
                            <span>Prioritize Live</span>
                          </div>
                        )}
                        <p>{turn.text}</p>
                      </div>
                    </div>
                  )
                )}
                <div ref={scrollRef} />
              </div>
            )}
          </>
        )}
      </div>
    </BottomSheet>
  );
};
