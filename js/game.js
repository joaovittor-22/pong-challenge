/* Laço principal do jogo em JavaScript puro (requestAnimationFrame).
   Junta motor, IA, desenho e som; a interface (jQuery) só chama start/pause/resume. */
(function (root) {
  "use strict";
  const { Engine, AI, Sound } = root.Pong;

  function createGame(canvas, onChange) {
    const renderer = root.Pong.createRenderer(canvas, Engine);
    const input = { direction: 0, targetY: null };
    let state = Engine.createState();
    let ai = null;
    let level = "medium";
    let running = false;
    let last = 0;

    function frame(now) {
      if (!running) return;
      const dt = Math.min((now - last) / 1000, 1 / 30); // evita saltos depois de travadas
      last = now;

      const events = Engine.update(state, dt, input, ai.decide(state, dt));
      events.forEach((e) => Sound.play(e));
      if (events.some((e) => e.startsWith("point") || e === "game-over")) onChange(state, events);
      renderer.draw(state);

      if (state.winner) { running = false; return; }
      requestAnimationFrame(frame);
    }

    function resume() {
      if (running || state.winner) return;
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    }

    return {
      input,
      renderer,
      start(newLevel, points) {
        level = newLevel;
        state = Engine.createState(points);
        ai = AI.createAI(level, Engine);
        input.direction = 0;
        input.targetY = null;
        onChange(state, []);
        running = false;
        resume();
      },
      pause() { running = false; },
      resume,
      get running() { return running; },
      get state() { return state; },
      get level() { return level; },
      draw() { renderer.draw(state); },
    };
  }

  root.Pong.createGame = createGame;
})(self);
