import { loadSfxEnabled, saveSfxEnabled } from '../domain/sfxFeedback';

export type AppSfxKind =
  | 'tap'
  | 'click'
  | 'swipe'
  | 'delete'
  | 'complete'
  | 'completeLate'
  | 'create'
  | 'undo'
  | 'charliePurr'
  | 'charlieDrag'
  | 'charlieConfused'
  | 'charlieAngry'
  | 'charlieShock'
  | 'charlieHurry'
  | 'charlieHappy';

let sfxEnabledCache: boolean | null = null;
let sharedCtx: AudioContext | null = null;
let unlockBound = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    if (!sharedCtx) {
      sharedCtx = new AudioCtx();
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

/**
 * Unlocks Web Audio on the first user gesture so subsequent task creates,
 * completions, swipes, deletes, and Charlie reactions always produce sound
 * immediately on Chrome, Safari, iOS, and Android.
 */
function ensureGlobalAudioUnlock(): void {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

if (typeof window !== 'undefined') {
  ensureGlobalAudioUnlock();
}

export function isSfxEnabled(): boolean {
  if (sfxEnabledCache === null) {
    sfxEnabledCache = loadSfxEnabled();
  }
  return sfxEnabledCache;
}

export function setSfxEnabled(next: boolean): void {
  sfxEnabledCache = next;
  saveSfxEnabled(next);
}

function scheduleTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    freqEnd?: number;
    startOffset: number;
    duration: number;
    gain: number;
    type?: OscillatorType;
  }
): void {
  const now = ctx.currentTime + opts.startOffset;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.freq, now);
  if (opts.freqEnd && opts.freqEnd !== opts.freq) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(40, opts.freqEnd),
      now + Math.max(0.02, opts.duration)
    );
  }

  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(opts.gain, now + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + opts.duration + 0.025);
}

function scheduleFilteredNoiseSwipe(ctx: AudioContext): void {
  const duration = 0.13;
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(680, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(1900, ctx.currentTime + duration);
  filter.Q.value = 1.6;

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, ctx.currentTime);
  amp.gain.linearRampToValueAtTime(0.11, ctx.currentTime + 0.025);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

  source.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);
  source.start(ctx.currentTime);
  source.stop(ctx.currentTime + duration + 0.02);
}

function renderSfxNow(ctx: AudioContext, kind: AppSfxKind): void {
  switch (kind) {
    case 'click': {
      // Crisp tactile click for the (+) Add button & primary triggers
      scheduleTone(ctx, {
        freq: 920,
        freqEnd: 520,
        startOffset: 0,
        duration: 0.042,
        gain: 0.14,
        type: 'triangle',
      });
      scheduleTone(ctx, {
        freq: 1480,
        startOffset: 0.004,
        duration: 0.025,
        gain: 0.08,
        type: 'sine',
      });
      break;
    }

    case 'tap': {
      scheduleTone(ctx, {
        freq: 580,
        freqEnd: 740,
        startOffset: 0,
        duration: 0.055,
        gain: 0.1,
        type: 'triangle',
      });
      break;
    }

    case 'swipe': {
      // Silky air-swipe + subtle glide note
      scheduleFilteredNoiseSwipe(ctx);
      scheduleTone(ctx, {
        freq: 420,
        freqEnd: 760,
        startOffset: 0,
        duration: 0.1,
        gain: 0.065,
        type: 'sine',
      });
      break;
    }

    case 'create': {
      // Uplifting double-pop confirmation when creating a task/event/reminder
      scheduleTone(ctx, {
        freq: 523.25,
        freqEnd: 659.25,
        startOffset: 0,
        duration: 0.095,
        gain: 0.14,
        type: 'triangle',
      });
      scheduleTone(ctx, {
        freq: 783.99,
        startOffset: 0.075,
        duration: 0.16,
        gain: 0.14,
        type: 'sine',
      });
      break;
    }

    case 'delete': {
      // Crisp descending soft-pop sound when deleting an item
      scheduleTone(ctx, {
        freq: 460,
        freqEnd: 210,
        startOffset: 0,
        duration: 0.11,
        gain: 0.14,
        type: 'triangle',
      });
      scheduleTone(ctx, {
        freq: 260,
        freqEnd: 130,
        startOffset: 0.07,
        duration: 0.13,
        gain: 0.11,
        type: 'sine',
      });
      break;
    }

    case 'complete': {
      // Crystal-clear celebratory bell-ping chime (C6 + harmonic sparkle)
      scheduleTone(ctx, { freq: 659.25, startOffset: 0, duration: 0.12, gain: 0.14, type: 'triangle' });
      scheduleTone(ctx, { freq: 987.77, startOffset: 0.065, duration: 0.16, gain: 0.15, type: 'sine' });
      scheduleTone(ctx, { freq: 1318.5, startOffset: 0.12, duration: 0.36, gain: 0.17, type: 'sine' });
      scheduleTone(ctx, { freq: 2637.0, startOffset: 0.12, duration: 0.22, gain: 0.055, type: 'sine' });
      break;
    }

    case 'completeLate': {
      // Warm encouraging gentle ping (G4 -> B4 -> D5 -> G5)
      scheduleTone(ctx, { freq: 493.88, startOffset: 0, duration: 0.14, gain: 0.13, type: 'sine' });
      scheduleTone(ctx, { freq: 587.33, startOffset: 0.085, duration: 0.16, gain: 0.14, type: 'triangle' });
      scheduleTone(ctx, { freq: 783.99, startOffset: 0.17, duration: 0.32, gain: 0.15, type: 'sine' });
      break;
    }

    case 'undo': {
      scheduleTone(ctx, {
        freq: 560,
        freqEnd: 340,
        startOffset: 0,
        duration: 0.12,
        gain: 0.12,
        type: 'sine',
      });
      break;
    }

    case 'charlieHappy': {
      scheduleTone(ctx, { freq: 660, freqEnd: 940, startOffset: 0, duration: 0.09, gain: 0.12, type: 'sine' });
      scheduleTone(ctx, { freq: 940, freqEnd: 1180, startOffset: 0.075, duration: 0.12, gain: 0.11, type: 'sine' });
      break;
    }

    case 'charliePurr': {
      scheduleTone(ctx, { freq: 340, freqEnd: 430, startOffset: 0, duration: 0.14, gain: 0.11, type: 'sine' });
      scheduleTone(ctx, { freq: 450, freqEnd: 560, startOffset: 0.12, duration: 0.16, gain: 0.11, type: 'triangle' });
      break;
    }

    case 'charlieDrag': {
      scheduleTone(ctx, { freq: 480, freqEnd: 720, startOffset: 0, duration: 0.1, gain: 0.1, type: 'sine' });
      break;
    }

    case 'charlieConfused': {
      scheduleTone(ctx, { freq: 440, freqEnd: 380, startOffset: 0, duration: 0.085, gain: 0.11, type: 'sine' });
      scheduleTone(ctx, { freq: 400, freqEnd: 650, startOffset: 0.085, duration: 0.15, gain: 0.12, type: 'triangle' });
      break;
    }

    case 'charlieShock': {
      scheduleTone(ctx, { freq: 520, freqEnd: 1120, startOffset: 0, duration: 0.13, gain: 0.13, type: 'triangle' });
      break;
    }

    case 'charlieHurry': {
      scheduleTone(ctx, { freq: 780, startOffset: 0, duration: 0.07, gain: 0.11, type: 'triangle' });
      scheduleTone(ctx, { freq: 980, startOffset: 0.09, duration: 0.09, gain: 0.12, type: 'triangle' });
      break;
    }

    case 'charlieAngry': {
      scheduleTone(ctx, { freq: 250, freqEnd: 175, startOffset: 0, duration: 0.11, gain: 0.12, type: 'sawtooth' });
      scheduleTone(ctx, { freq: 215, freqEnd: 155, startOffset: 0.11, duration: 0.12, gain: 0.1, type: 'triangle' });
      break;
    }
  }
}

/**
 * Plays crisp, immediately audible procedural Web Audio SFX for tactile Prioritize actions
 * and expressive Charlie Blue companion reactions. Automatically resumes suspended
 * browser AudioContexts before scheduling tones so no sound is silently dropped.
 */
export function playSfx(kind: AppSfxKind, options?: { force?: boolean }): void {
  if (!options?.force && !isSfxEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          renderSfxNow(ctx, kind);
        })
        .catch(() => {});
      return;
    }
    renderSfxNow(ctx, kind);
  } catch {
    // Gracefully ignore audio scheduling errors in restricted environments
  }
}
