import type { AlarmSoundStyle } from '../domain/types';

export interface AlarmSoundOption {
  id: AlarmSoundStyle;
  label: string;
  group: 'vibrant' | 'classic';
  description: string;
}

export const ALARM_SOUND_OPTIONS: AlarmSoundOption[] = [
  {
    id: 'SIREN',
    label: 'High-Energy Siren',
    group: 'vibrant',
    description: 'Bold rising & sweeping wake-up siren',
  },
  {
    id: 'RADAR',
    label: 'Urgent Radar',
    group: 'vibrant',
    description: 'Sharp triple-burst radar alert',
  },
  {
    id: 'KLING',
    label: 'Twin Bell Alarm',
    group: 'vibrant',
    description: 'Loud metallic double-strike alarm clock',
  },
  {
    id: 'BUZZER',
    label: 'Digital Buzzer',
    group: 'vibrant',
    description: 'Punchy square-wave retro buzzer',
  },
  {
    id: 'HORN',
    label: 'Stadium Fanfare',
    group: 'vibrant',
    description: 'Vibrant brass chord wake-up burst',
  },
  {
    id: 'BUGLE',
    label: 'Morning Bugle',
    group: 'vibrant',
    description: 'Energetic ascending reveille call',
  },
  {
    id: 'BELL',
    label: 'Bright Bell',
    group: 'classic',
    description: 'Crisp harmonic double bell',
  },
  {
    id: 'PULSE',
    label: 'Focus Pulse',
    group: 'classic',
    description: 'Clean rhythmic triple pulse',
  },
  {
    id: 'CHIME',
    label: 'Calm Chime',
    group: 'classic',
    description: 'Gentle ascending triad chime',
  },
];

let activeRingInterval: number | null = null;

function createAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    return new AudioCtx();
  } catch {
    return null;
  }
}

function canVibrateSafely(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } })
    .userActivation;
  if (ua && !ua.hasBeenActive) return false;
  return true;
}

export function triggerAlarmVibration(pattern: number[] = [220, 120, 220]): void {
  if (!canVibrateSafely()) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore unsupported or blocked vibration
  }
}

interface SynthNote {
  freq: number;
  endFreq?: number;
  delay: number;
  duration: number;
  type: OscillatorType;
  peak: number;
  attack?: number;
}

function playToneSequence(notes: SynthNote[]): void {
  const ctx = createAudioCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    let maxEnd = 0;

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, now + n.delay);
      if (typeof n.endFreq === 'number' && n.endFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(n.endFreq, now + n.delay + n.duration);
      }

      const attack = Math.min(n.attack ?? 0.015, n.duration * 0.35);
      gain.gain.setValueAtTime(0.0001, now + n.delay);
      gain.gain.exponentialRampToValueAtTime(n.peak, now + n.delay + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.delay + n.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + n.delay);
      osc.stop(now + n.delay + n.duration + 0.04);
      maxEnd = Math.max(maxEnd, n.delay + n.duration + 0.08);
    }

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, Math.ceil(maxEnd * 1000) + 250);
  } catch {
    ctx.close().catch(() => {});
  }
}

function getNotesForStyle(style: AlarmSoundStyle, intense: boolean): SynthNote[] {
  const boost = intense ? 1.15 : 1.0;
  switch (style) {
    case 'SIREN':
      return [
        { freq: 620, endFreq: 1320, delay: 0, duration: 0.34, type: 'sawtooth', peak: 0.32 * boost, attack: 0.01 },
        { freq: 1320, endFreq: 680, delay: 0.34, duration: 0.3, type: 'sawtooth', peak: 0.3 * boost, attack: 0.01 },
        { freq: 680, endFreq: 1480, delay: 0.66, duration: 0.38, type: 'sawtooth', peak: 0.34 * boost, attack: 0.01 },
        { freq: 930, endFreq: 1860, delay: 0.66, duration: 0.38, type: 'square', peak: 0.14 * boost, attack: 0.01 },
      ];

    case 'RADAR':
      return [
        { freq: 1480, delay: 0, duration: 0.1, type: 'square', peak: 0.3 * boost, attack: 0.006 },
        { freq: 1480, delay: 0.13, duration: 0.1, type: 'square', peak: 0.3 * boost, attack: 0.006 },
        { freq: 1760, delay: 0.26, duration: 0.16, type: 'square', peak: 0.34 * boost, attack: 0.006 },
        { freq: 1480, delay: 0.54, duration: 0.1, type: 'square', peak: 0.3 * boost, attack: 0.006 },
        { freq: 1480, delay: 0.67, duration: 0.1, type: 'square', peak: 0.3 * boost, attack: 0.006 },
        { freq: 1975.5, delay: 0.8, duration: 0.22, type: 'sawtooth', peak: 0.34 * boost, attack: 0.006 },
      ];

    case 'KLING':
      return [
        { freq: 1568, delay: 0, duration: 0.09, type: 'square', peak: 0.28 * boost, attack: 0.004 },
        { freq: 2349, delay: 0.04, duration: 0.09, type: 'triangle', peak: 0.28 * boost, attack: 0.004 },
        { freq: 1568, delay: 0.1, duration: 0.09, type: 'square', peak: 0.3 * boost, attack: 0.004 },
        { freq: 2349, delay: 0.15, duration: 0.09, type: 'triangle', peak: 0.3 * boost, attack: 0.004 },
        { freq: 1568, delay: 0.21, duration: 0.1, type: 'square', peak: 0.32 * boost, attack: 0.004 },
        { freq: 2349, delay: 0.27, duration: 0.12, type: 'triangle', peak: 0.32 * boost, attack: 0.004 },
        { freq: 1568, delay: 0.48, duration: 0.09, type: 'square', peak: 0.3 * boost, attack: 0.004 },
        { freq: 2349, delay: 0.53, duration: 0.1, type: 'triangle', peak: 0.32 * boost, attack: 0.004 },
        { freq: 1568, delay: 0.6, duration: 0.1, type: 'square', peak: 0.32 * boost, attack: 0.004 },
        { freq: 2637, delay: 0.66, duration: 0.26, type: 'triangle', peak: 0.34 * boost, attack: 0.004 },
      ];

    case 'BUZZER':
      return [
        { freq: 880, delay: 0, duration: 0.12, type: 'square', peak: 0.32 * boost, attack: 0.005 },
        { freq: 880, delay: 0.16, duration: 0.12, type: 'square', peak: 0.32 * boost, attack: 0.005 },
        { freq: 880, delay: 0.32, duration: 0.12, type: 'square', peak: 0.32 * boost, attack: 0.005 },
        { freq: 1174.66, delay: 0.56, duration: 0.14, type: 'square', peak: 0.34 * boost, attack: 0.005 },
        { freq: 1174.66, delay: 0.74, duration: 0.24, type: 'square', peak: 0.35 * boost, attack: 0.005 },
      ];

    case 'HORN':
      return [
        { freq: 440, delay: 0, duration: 0.26, type: 'sawtooth', peak: 0.26 * boost, attack: 0.01 },
        { freq: 659.25, delay: 0, duration: 0.26, type: 'sawtooth', peak: 0.24 * boost, attack: 0.01 },
        { freq: 587.33, delay: 0.28, duration: 0.26, type: 'sawtooth', peak: 0.28 * boost, attack: 0.01 },
        { freq: 880, delay: 0.28, duration: 0.26, type: 'sawtooth', peak: 0.26 * boost, attack: 0.01 },
        { freq: 659.25, delay: 0.56, duration: 0.48, type: 'sawtooth', peak: 0.3 * boost, attack: 0.01 },
        { freq: 987.77, delay: 0.56, duration: 0.48, type: 'sawtooth', peak: 0.26 * boost, attack: 0.01 },
        { freq: 1318.5, delay: 0.56, duration: 0.48, type: 'triangle', peak: 0.22 * boost, attack: 0.01 },
      ];

    case 'BUGLE':
      return [
        { freq: 523.25, delay: 0, duration: 0.13, type: 'sawtooth', peak: 0.28 * boost, attack: 0.008 },
        { freq: 659.25, delay: 0.14, duration: 0.13, type: 'sawtooth', peak: 0.29 * boost, attack: 0.008 },
        { freq: 783.99, delay: 0.28, duration: 0.13, type: 'sawtooth', peak: 0.3 * boost, attack: 0.008 },
        { freq: 1046.5, delay: 0.42, duration: 0.24, type: 'sawtooth', peak: 0.34 * boost, attack: 0.008 },
        { freq: 783.99, delay: 0.68, duration: 0.12, type: 'sawtooth', peak: 0.3 * boost, attack: 0.008 },
        { freq: 1046.5, delay: 0.82, duration: 0.36, type: 'sawtooth', peak: 0.36 * boost, attack: 0.008 },
      ];

    case 'CHIME':
      return [
        { freq: 523.25, delay: 0, duration: 0.45, type: 'sine', peak: 0.22 * boost },
        { freq: 659.25, delay: 0.14, duration: 0.45, type: 'sine', peak: 0.22 * boost },
        { freq: 783.99, delay: 0.28, duration: 0.55, type: 'sine', peak: 0.24 * boost },
        { freq: 1046.5, delay: 0.42, duration: 0.7, type: 'sine', peak: 0.26 * boost },
      ];

    case 'PULSE':
      return [
        { freq: 523.25, delay: 0, duration: 0.16, type: 'triangle', peak: 0.26 * boost },
        { freq: 659.25, delay: 0.18, duration: 0.16, type: 'triangle', peak: 0.28 * boost },
        { freq: 987.77, delay: 0.36, duration: 0.35, type: 'triangle', peak: 0.3 * boost },
      ];

    case 'BELL':
    default:
      return [
        { freq: 880, delay: 0, duration: 0.45, type: 'sine', peak: 0.28 * boost },
        { freq: 1318.5, delay: 0.015, duration: 0.4, type: 'triangle', peak: 0.16 * boost },
        { freq: 1046.5, delay: 0.24, duration: 0.6, type: 'sine', peak: 0.3 * boost },
        { freq: 1568, delay: 0.255, duration: 0.55, type: 'triangle', peak: 0.18 * boost },
      ];
  }
}

/**
 * Plays an immediate preview or start-time alarm sound for any selected alarm style.
 */
export function playStartPingSound(
  style: AlarmSoundStyle = 'BELL',
  vibrate = true
): void {
  if (vibrate) {
    const aggressive = ['SIREN', 'RADAR', 'KLING', 'BUZZER', 'HORN', 'BUGLE'].includes(style);
    triggerAlarmVibration(aggressive ? [240, 80, 240, 80, 320] : [160, 90, 240]);
  }
  playToneSequence(getNotesForStyle(style, false));
}

/**
 * Gentle double-tap heads-up cue (e.g. 5 minutes left before switching).
 */
export function playHeadsUpChime(vibrate = true): void {
  if (vibrate) triggerAlarmVibration([100, 80, 100]);
  playToneSequence([
    { freq: 587.33, delay: 0, duration: 0.35, type: 'sine', peak: 0.18 },
    { freq: 783.99, delay: 0.22, duration: 0.45, type: 'sine', peak: 0.2 },
  ]);
}

/**
 * Full completion alarm when a focus block reaches 00:00.
 */
export function playTimeUpChime(
  style: AlarmSoundStyle = 'BELL',
  vibrate = true
): void {
  if (vibrate) triggerAlarmVibration([280, 100, 280, 100, 380]);
  playToneSequence(getNotesForStyle(style, true));
}

/**
 * Rings repeatedly every 3.0s (up to 8 rings) until stopped when user interacts.
 */
export function startRepeatingAlarm(
  mode: 'START_PING' | 'TIME_UP',
  style: AlarmSoundStyle = 'BELL',
  vibrate = true
): void {
  stopRepeatingAlarm();
  const playOnce = () => {
    if (mode === 'START_PING') {
      playStartPingSound(style, vibrate);
    } else {
      playTimeUpChime(style, vibrate);
    }
  };
  playOnce();
  if (typeof window === 'undefined') return;
  let count = 1;
  activeRingInterval = window.setInterval(() => {
    count += 1;
    if (count > 8) {
      stopRepeatingAlarm();
      return;
    }
    playOnce();
  }, 3000);
}

export function stopRepeatingAlarm(): void {
  if (typeof window !== 'undefined' && activeRingInterval !== null) {
    window.clearInterval(activeRingInterval);
    activeRingInterval = null;
  }
  if (canVibrateSafely()) {
    try {
      navigator.vibrate(0);
    } catch {
      // Ignore
    }
  }
}

/**
 * Fires a native browser/PWA notification if permission has been granted.
 */
export function sendLocalBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: `prioritize-alarm-${title.slice(0, 24)}`,
    });
  } catch {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((reg) =>
          reg.showNotification(title, {
            body,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
          })
        )
        .catch(() => {});
    }
  }
}
