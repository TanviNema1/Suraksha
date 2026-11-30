// Web Audio API loud siren + mobile vibration for critical safety alerts

let audioCtx = null;
let sirenInterval = null;
let vibInterval = null;

function playSirenPulse() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!audioCtx) audioCtx = new AudioContext();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.linearRampToValueAtTime(1120, now + 0.35);
    osc.frequency.linearRampToValueAtTime(660, now + 0.7);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.35, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.72);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(now);
    osc.stop(now + 0.75);
  } catch {
    // Browser may block autoplay before user interaction
  }
}

export function triggerVibration() {
  if ('vibrate' in navigator) {
    try {
      navigator.vibrate([450, 150, 450, 150, 700]);
    } catch {
      // ignore
    }
  }
}

export function startAlarm({ soundEnabled = true } = {}) {
  stopAlarm();
  triggerVibration();
  vibInterval = setInterval(triggerVibration, 3000);

  if (soundEnabled) {
    playSirenPulse();
    sirenInterval = setInterval(playSirenPulse, 900);
  }
}

export function stopAlarm() {
  if (sirenInterval) {
    clearInterval(sirenInterval);
    sirenInterval = null;
  }
  if (vibInterval) {
    clearInterval(vibInterval);
    vibInterval = null;
  }
  if ('vibrate' in navigator) {
    try {
      navigator.vibrate(0);
    } catch {
      // ignore
    }
  }
}
