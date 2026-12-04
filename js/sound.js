// Short synthesised sounds: no audio files to download.
let ctx = null;
let muted = false;

function ac() {
  if (!ctx) {
    const C = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function knock(freq, dur, gain, type = "triangle", when = 0) {
  const c = ac();
  if (!c || muted) return;
  const t0 = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  o.frequency.exponentialRampToValueAtTime(freq * 0.55, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

const haptic = (kind) => {
  try { globalThis.Telegram?.WebApp?.HapticFeedback?.[kind === "error" || kind === "success" ? "notificationOccurred" : "impactOccurred"](kind); } catch { /* not in Telegram */ }
};

export const sounds = {
  move: () => { haptic("light"); knock(420, 0.09, 0.35); },
  capture: () => { haptic("medium"); knock(300, 0.12, 0.45); knock(180, 0.1, 0.25, "square", 0.02); },
  check: () => { knock(660, 0.1, 0.3); knock(880, 0.12, 0.25, "triangle", 0.09); },
  end: () => { knock(523, 0.18, 0.3, "sine"); knock(659, 0.18, 0.28, "sine", 0.15); knock(784, 0.3, 0.26, "sine", 0.3); },
  good: () => { haptic("success"); knock(700, 0.08, 0.25, "sine"); knock(1050, 0.12, 0.22, "sine", 0.07); },
  bad: () => { haptic("error"); knock(160, 0.18, 0.3, "sawtooth"); },
};

// Pick a sound for a chess.js move result.
export function playMoveSound(move, game) {
  if (game.isGameOver()) sounds.end();
  else if (game.inCheck()) sounds.check();
  else if (move.captured) sounds.capture();
  else sounds.move();
}

export const setMuted = (m) => { muted = m; };
