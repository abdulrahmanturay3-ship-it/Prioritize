import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { LiveVoiceClient, type LiveVoiceStatus } from '../lib/liveVoiceClient';
import { BottomSheet } from './primitives/BottomSheet';

interface TranscriptTurn {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
}

interface LiveVoiceModalProps {
  open: boolean;
  onClose: () => void;
  firstName: string;
  todayKey: string;
  isAuthenticated: boolean;
  isOnline: boolean;
  getAuthToken: () => Promise<string>;
  onSignInGoogle: () => Promise<void>;
  onWorkspaceUpdated: (summary: string) => void;
}

export const LiveVoiceModal: React.FC<LiveVoiceModalProps> = ({
  open,
  onClose,
  firstName,
  todayKey,
  isAuthenticated,
  isOnline,
  getAuthToken,
  onSignInGoogle,
  onWorkspaceUpdated,
}) => {
  const clientRef = useRef<LiveVoiceClient | null>(null);
  const [status, setStatus] = useState<LiveVoiceStatus>('idle');
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, status]);

  useEffect(() => {
    if (!open && clientRef.current) {
      clientRef.current.disconnect();
      clientRef.current = null;
      setStatus('idle');
      setSpeaking(false);
      setMuted(false);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      clientRef.current?.disconnect();
      clientRef.current = null;
    };
  }, []);

  const appendOrMergeTurn = (role: 'user' | 'assistant', chunk: string) => {
    const clean = chunk;
    if (!clean) return;
    setTurns((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        return [...prev.slice(0, -1), { ...last, text: `${last.text}${clean}` }];
      }
      return [...prev, { id: `${role}-${Date.now()}-${Math.random()}`, role, text: clean }];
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
          // Next incoming transcript will open a fresh bubble when role switches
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

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        handleEndLive();
        onClose();
      }}
      title="Prioritize Live Voice"
      subtitle="Talk hands-free to review your day, plan priorities, or add tasks directly to your timeline."
      badgeText={status === 'live' ? 'Live' : 'Voice'}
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
                Sign in with Google so Prioritize Live can read your day and save voice tasks
                straight to your private schedule.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onSignInGoogle()}
              className="w-full min-h-[46px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-sm font-extrabold transition cursor-pointer"
            >
              Sign in with Google
            </button>
          </div>
        ) : (
          <>
            {/* Interactive Voice Presence Orb */}
            <div className="rounded-[24px] bg-gradient-to-br from-[#4332C8] via-[#5B4BE7] to-[#7C5FF6] text-white p-5 flex flex-col items-center text-center gap-3.5 shadow-md shadow-[#5B4BE7]/20">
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
                <div className="relative w-18 h-18 rounded-full bg-white/18 border-2 border-white/35 flex items-center justify-center">
                  {status === 'connecting' ? (
                    <Loader2 className="w-7 h-7 animate-spin text-white" />
                  ) : speaking ? (
                    <Volume2 className="w-7 h-7 text-[#FBC94A]" />
                  ) : muted ? (
                    <MicOff className="w-7 h-7 text-white/75" />
                  ) : (
                    <Mic className="w-7 h-7 text-white" />
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-sm font-extrabold">
                  {status === 'connecting'
                    ? 'Connecting to Prioritize Live...'
                    : status === 'live'
                      ? speaking
                        ? 'Prioritize is speaking...'
                        : muted
                          ? 'Microphone muted'
                          : `Listening to ${firstName}...`
                      : 'Ready for a live voice conversation'}
                </div>
                <p className="text-xs text-white/85 max-w-xs leading-relaxed">
                  {status === 'live'
                    ? 'Say "Book a 45-minute workout at 3 PM" or "I eat breakfast at 10:30 AM every day" to schedule hands-free.'
                    : 'Tap Start Voice Session to talk through your day, book timed tasks, or set daily routines hands-free.'}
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
