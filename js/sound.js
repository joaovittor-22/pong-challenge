/* Efeitos sonoros gerados na hora com a Web Audio API (sem arquivos de áudio). */
(function (root) {
  "use strict";

  let ctx = null;
  let muted = false;

  function beep(freq, duration = 0.06, type = "square", volume = 0.06) {
    if (muted) return;
    // o navegador só libera o áudio depois de um clique ou tecla do usuário
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  const SOUNDS = {
    "hit-player": () => beep(520),
    "hit-cpu": () => beep(440),
    wall: () => beep(300, 0.04),
    "point-player": () => { beep(660, 0.09, "triangle", 0.08); setTimeout(() => beep(880, 0.12, "triangle", 0.08), 90); },
    "point-cpu": () => beep(180, 0.25, "sawtooth", 0.05),
    "game-over": () => [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, 0.15, "triangle", 0.08), i * 120)),
  };

  (root.Pong = root.Pong || {}).Sound = {
    play(eventName) { (SOUNDS[eventName] || (() => {}))(); },
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
  };
})(self);
