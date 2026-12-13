// ============================================================================
// PLG OMNIcorp — Native Browser & Installed PWA Push Notification Engine
// ============================================================================

const PUSH_PREF_KEY = 'omni_push_notifications_enabled';

export function getPushPreference() {
  try {
    return localStorage.getItem(PUSH_PREF_KEY) === 'true';
  } catch {
    return false;
  }
}

export function getNotificationPermissionState() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission; // 'granted' | 'denied' | 'default'
}

export async function requestOmniPushPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { enabled: false, permission: 'unsupported' };
  }
  const perm = await Notification.requestPermission();
  const enabled = perm === 'granted';
  try {
    localStorage.setItem(PUSH_PREF_KEY, enabled ? 'true' : 'false');
  } catch {}
  if (enabled) {
    await sendOmniPushNotification({
      title: '🛰️ OMNIhub Push Alerts Armed',
      body: 'You will now receive live notifications for Skill Level-Ups, Completed Schedule Stages, Trade Fills & Tempest Dispatches!',
      tag: 'omni-push-armed'
    });
  }
  return { enabled, permission: perm };
}

export function setOmniPushEnabled(enabled) {
  try {
    localStorage.setItem(PUSH_PREF_KEY, enabled ? 'true' : 'false');
  } catch {}
}

function playTacticalChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.06, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.19);
    });
  } catch {}
}

export async function sendOmniPushNotification({
  title,
  body,
  tag = `omni-${Date.now()}`,
  icon = '/assets/mcity/icon.png',
  silent = false
}) {
  // Always broadcast an in-app toast event too so user sees a sleek banner even if OS DND is on
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('omni:push-toast', {
        detail: { id: tag, title, body, timestamp: new Date().toLocaleTimeString() }
      })
    );
  }

  if (!getPushPreference()) return false;
  if (!silent) playTacticalChime();

  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const options = {
    body,
    tag,
    renotify: true,
    badge: icon,
    vibrate: [120, 60, 120],
    data: { url: window.location.origin }
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {}

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}