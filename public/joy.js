// Saathi - joy.js
// ===============
// Small celebrations so learning feels happy, not like a chore:
//   - Joy.burst(element, big)  colourful confetti from a button or screen
//   - Joy.chime('step'|'done') a short, soft, cheerful sound (no files)
// Confetti is skipped when the device asks for reduced motion.
// Sounds can be switched off in Settings (Joy.setSound(false)).

(function (root) {
  'use strict';

  // Festive colours (same family as the category colours)
  const COLORS = ['#f5a623', '#f28c28', '#d63384', '#0f9d8a', '#5b4fcf', '#1f7fd1', '#2e9e4f', '#8e44ad', '#ffd23f'];
  let soundOn = true;
  let audio = null;

  const reducedMotion = () => root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Throw confetti from the centre of `el` (or the middle of the screen).
  function burst(el, big) {
    if (reducedMotion()) return;
    const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    const x = r ? r.left + r.width / 2 : root.innerWidth / 2;
    const y = r ? r.top + r.height / 2 : root.innerHeight / 3;
    const count = big ? 90 : 32;
    const layer = document.createElement('div');
    layer.className = 'confetti-layer';
    layer.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < count; i++) {
      const p = document.createElement('i');
      const angle = Math.random() * Math.PI * 2;
      const dist = (big ? 180 : 90) + Math.random() * (big ? 320 : 160);
      p.style.left = x + 'px';
      p.style.top = y + 'px';
      p.style.background = COLORS[i % COLORS.length];
      p.style.setProperty('--dx', Math.cos(angle) * dist + 'px');
      p.style.setProperty('--dy', Math.sin(angle) * dist * 0.6 - (big ? 120 : 60) + 'px');
      p.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      p.style.animationDelay = Math.random() * 0.12 + 's';
      if (i % 3 === 0) p.style.borderRadius = '50%';
      layer.appendChild(p);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), big ? 2200 : 1400);
  }

  // A soft chime made with the Web Audio API (nothing to download).
  function note(ctx, freq, start, length, volume) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, ctx.currentTime + start);
    gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + start);
    osc.stop(ctx.currentTime + start + length + 0.05);
  }

  function chime(kind) {
    if (!soundOn) return;
    try {
      const Ctx = root.AudioContext || root.webkitAudioContext;
      if (!Ctx) return;
      audio = audio || new Ctx();
      if (audio.state === 'suspended') audio.resume();
      if (kind === 'done') {
        // a little happy tune: C E G C
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(audio, f, i * 0.12, 0.45, 0.12));
      } else {
        // two bright notes
        note(audio, 659.25, 0, 0.25, 0.1);
        note(audio, 987.77, 0.09, 0.3, 0.08);
      }
    } catch (e) { /* sound is a bonus, never a problem */ }
  }

  // Listening cues: a soft rising "ding" when the mic opens,
  // a soft falling one when it closes.
  function cue(kind) {
    if (!soundOn) return;
    try {
      const Ctx = root.AudioContext || root.webkitAudioContext;
      if (!Ctx) return;
      audio = audio || new Ctx();
      if (audio.state === 'suspended') audio.resume();
      if (kind === 'open') { note(audio, 587.33, 0, 0.18, 0.08); note(audio, 880, 0.08, 0.22, 0.07); }
      else { note(audio, 880, 0, 0.16, 0.06); note(audio, 587.33, 0.08, 0.2, 0.05); }
    } catch (e) { /* sound is a bonus */ }
  }

  root.Joy = {
    burst,
    chime,
    cue,
    setSound: (on) => { soundOn = !!on; },
  };
})(window);
