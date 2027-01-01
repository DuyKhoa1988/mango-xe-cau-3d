// Web Audio synthesizer & Vietnamese voice cheer for Bé Mango's 3D RC Sandbox

let audioCtx = null;
let soundEnabled = true;
let engineOsc = null;
let engineGain = null;
let engineFilter = null;
let lastHydraulicTime = 0;

export function isSoundEnabled() {
  return soundEnabled;
}

export function setSoundEnabled(enabled) {
  soundEnabled = Boolean(enabled);
  if (!soundEnabled && engineGain && audioCtx) {
    engineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.05);
  }
}

export function toggleSound() {
  setSoundEnabled(!soundEnabled);
  return soundEnabled;
}

export function unlockAudio() {
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    audioCtx = new AudioCtx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration, type = 'sine', volume = 0.14, slideTo = null, delay = 0) {
  if (!soundEnabled) return;
  const ctx = unlockAudio();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, slideTo), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.02, duration * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playNoiseBurst(duration, volume = 0.12, filterFreq = 900, filterType = 'bandpass', delay = 0) {
  if (!soundEnabled) return;
  const ctx = unlockAudio();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(filterFreq, now);
  filter.Q.setValueAtTime(1.1, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(now);
  source.stop(now + duration + 0.02);
}

// Gentle RC toy motor hum scaled by driving/turning intensity
export function updateEngineSound(intensity) {
  if (!soundEnabled) {
    if (engineGain && audioCtx) {
      engineGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.06);
    }
    return;
  }
  if (!audioCtx || audioCtx.state !== 'running') return;
  if (!engineOsc) {
    engineOsc = audioCtx.createOscillator();
    engineFilter = audioCtx.createBiquadFilter();
    engineGain = audioCtx.createGain();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 54;
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 210;
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(audioCtx.destination);
    engineOsc.start();
  }
  const clamped = Math.min(1, Math.max(0, intensity));
  const now = audioCtx.currentTime;
  const targetGain = clamped > 0.05 ? 0.018 + clamped * 0.032 : 0;
  const targetFreq = 52 + clamped * 44;
  engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.08);
  engineFilter.frequency.setTargetAtTime(190 + clamped * 180, now, 0.08);
  engineGain.gain.setTargetAtTime(targetGain, now, 0.08);
}

export function playHydraulicWhir(speed = 0.5) {
  if (!soundEnabled) return;
  const nowMs = performance.now();
  if (nowMs - lastHydraulicTime < 140) return;
  lastHydraulicTime = nowMs;
  const pitch = 155 + Math.min(1, Math.abs(speed)) * 75;
  playTone(pitch, 0.11, 'triangle', 0.025, pitch * 1.08);
}

export function playHonk() {
  playTone(420, 0.14, 'square', 0.09, 410, 0);
  playTone(540, 0.14, 'square', 0.08, 530, 0);
  playTone(420, 0.18, 'square', 0.09, 405, 0.2);
  playTone(540, 0.18, 'square', 0.08, 520, 0.2);
}

export function playScoopSand() {
  playNoiseBurst(0.26, 0.14, 720, 'bandpass', 0);
  playTone(130, 0.18, 'triangle', 0.08, 195, 0.02);
}

export function playDumpSand() {
  playNoiseBurst(0.32, 0.12, 1100, 'lowpass', 0);
  playTone(230, 0.2, 'sine', 0.08, 110, 0);
}

export function playWaterSplash(strength = 1) {
  const s = Math.min(1.4, Math.max(0.4, strength));
  playNoiseBurst(0.28 * s, 0.16 * s, 1400, 'bandpass', 0);
  playNoiseBurst(0.2 * s, 0.09 * s, 600, 'lowpass', 0.05);
  playTone(280, 0.12, 'sine', 0.08 * s, 120, 0);
  playTone(520, 0.14, 'sine', 0.06 * s, 880, 0.04);
}

export function playClank(closing = true) {
  if (closing) {
    playTone(300, 0.09, 'triangle', 0.11, 180, 0);
    playTone(520, 0.08, 'sine', 0.07, 420, 0.04);
  } else {
    playTone(220, 0.09, 'triangle', 0.09, 340, 0);
  }
}

export function playPop() {
  playTone(360, 0.09, 'sine', 0.09, 620, 0);
}

export function playScoreNote(count = 1) {
  const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  const base = notes[Math.max(0, (count - 1) % notes.length)];
  playTone(base, 0.16, 'triangle', 0.14, base * 1.02, 0);
  playTone(base * 1.25, 0.22, 'sine', 0.1, null, 0.09);
}

export function playFanfare() {
  const melody = [
    [523.25, 0.12, 0.0],
    [659.25, 0.12, 0.11],
    [783.99, 0.12, 0.22],
    [1046.5, 0.34, 0.34],
    [783.99, 0.14, 0.56],
    [1046.5, 0.42, 0.7],
  ];
  melody.forEach(([f, d, t]) => {
    playTone(f, d, 'triangle', 0.13, null, t);
  });
}

export function playSparkle() {
  [880, 1174.66, 1396.91, 1760].forEach((f, idx) => {
    playTone(f, 0.16, 'sine', 0.08, f * 1.06, idx * 0.055);
  });
}

export function playWrongBeep() {
  playTone(320, 0.16, 'sawtooth', 0.09, 210, 0);
  playTone(230, 0.24, 'sawtooth', 0.09, 145, 0.15);
}

const HOAI_MY_CLIPS = {
  'Giỏi quá Bé Mango ơi!': './audio/cheer_1.mp3',
  'Tuyệt vời quá Mango!': './audio/cheer_2.mp3',
  'Xe cẩu siêu đỉnh luôn!': './audio/cheer_3.mp3',
  'Hoan hô Bé Mango!': './audio/cheer_4.mp3',
  'Xe đang tự múc cát nhé Bé Mango!': './audio/auto_sand.mp3',
  'Xe đi múc đồ chơi nào!': './audio/auto_toy.mp3',
  'Đem đổ vào xe tải thôi!': './audio/auto_dump.mp3',
  'Ôi nhầm rồi! Xe này chỉ chở đồ chơi thôi nhé!': './audio/wrong_toy_truck.mp3',
  'Ôi nhầm rồi! Xe này chỉ chở cát thôi nhé!': './audio/wrong_sand_truck.mp3',
};

let currentVoiceAudio = null;

export function speakVietnamese(text) {
  if (!soundEnabled || typeof window === 'undefined') {
    return;
  }

  const clipUrl = HOAI_MY_CLIPS[text];
  if (clipUrl) {
    try {
      if (currentVoiceAudio) {
        currentVoiceAudio.pause();
        currentVoiceAudio.currentTime = 0;
      }
      currentVoiceAudio = new Audio(clipUrl);
      currentVoiceAudio.volume = 0.95;
      currentVoiceAudio.play().catch(() => {});
      return;
    } catch {
      // Fall through to speechSynthesis if Audio playback fails
    }
  }

  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'vi-VN';
    utter.rate = 1.02;
    utter.pitch = 1.15;
    const voices = window.speechSynthesis.getVoices() || [];
    const viVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('vi'));
    if (viVoice) {
      utter.voice = viVoice;
    }
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech errors on restricted devices
  }
}
