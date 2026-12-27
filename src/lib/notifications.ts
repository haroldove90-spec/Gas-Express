export type SoundType =
  | 'general'
  | 'new_request'
  | 'order_requested'
  | 'trip_accepted'
  | 'driver_assigned'
  | 'driver_arrived'
  | 'trip_started'
  | 'supplying'
  | 'trip_completed'
  | 'trip_cancelled';

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  message?: string;
  type?: SoundType;
  soundType?: SoundType;
  role?: 'passenger' | 'driver' | 'customer' | 'admin' | 'all';
  targetRole?: 'passenger' | 'driver' | 'customer' | 'admin' | 'all';
  timestamp: number;
  read: boolean;
}

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

if (typeof window !== 'undefined') {
  const unlockAudio = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
    window.removeEventListener('click', unlockAudio);
    window.removeEventListener('touchstart', unlockAudio);
    window.removeEventListener('keydown', unlockAudio);
  };
  window.addEventListener('click', unlockAudio, { passive: true });
  window.addEventListener('touchstart', unlockAudio, { passive: true });
  window.addEventListener('keydown', unlockAudio, { passive: true });
}

export function playAlertSound(type: SoundType = 'new_request') {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    if (type === 'new_request' || type === 'order_requested') {
      // Urgent triple beep for Driver
      [0, 0.16, 0.32].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(idx === 2 ? 880 : 720, now + offset);
        gain.gain.setValueAtTime(0, now + offset);
        gain.gain.linearRampToValueAtTime(0.4, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.13);
      });
    } else if (type === 'trip_accepted' || type === 'driver_assigned') {
      // Cheerful ascending two-tone for Customer
      [
        { f: 523.25, start: 0, dur: 0.14 },
        { f: 659.25, start: 0.14, dur: 0.22 },
      ].forEach((tone) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(tone.f, now + tone.start);
        gain.gain.setValueAtTime(0, now + tone.start);
        gain.gain.linearRampToValueAtTime(0.35, now + tone.start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + tone.start + tone.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + tone.start);
        osc.stop(now + tone.start + tone.dur);
      });
    } else if (type === 'driver_arrived') {
      // Friendly doorbell chime
      [
        { f: 659.25, start: 0, dur: 0.2 },
        { f: 523.25, start: 0.2, dur: 0.35 },
      ].forEach((tone) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(tone.f, now + tone.start);
        gain.gain.setValueAtTime(0, now + tone.start);
        gain.gain.linearRampToValueAtTime(0.38, now + tone.start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + tone.start + tone.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + tone.start);
        osc.stop(now + tone.start + tone.dur);
      });
    } else if (type === 'trip_completed') {
      // Pleasant victory chord (C major)
      [523.25, 659.25, 783.99].forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.2, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.52);
      });
    } else if (type === 'trip_cancelled') {
      // Descending warning tone
      [
        { f: 440, start: 0, dur: 0.16 },
        { f: 330, start: 0.16, dur: 0.26 },
      ].forEach((tone) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(tone.f, now + tone.start);
        gain.gain.setValueAtTime(0, now + tone.start);
        gain.gain.linearRampToValueAtTime(0.22, now + tone.start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + tone.start + tone.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + tone.start);
        osc.stop(now + tone.start + tone.dur);
      });
    } else {
      // General gentle alert
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.25, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    }
  } catch {
    // ignore
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function sendSystemNotification(
  title: string,
  body: string,
  soundType: SoundType = 'new_request'
) {
  playAlertSound(soundType);

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: `gas_${Date.now()}`,
      });
    } catch {
      // ignore
    }
  }
}
