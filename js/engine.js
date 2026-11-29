/* Motor do jogo em JavaScript puro: física da bola, raquetes, colisões e placar.
   Não usa DOM; roda no navegador (window.Pong.Engine) e no Node (testes). */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else (root.Pong = root.Pong || {}).Engine = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const CONFIG = {
    width: 800,
    height: 500,
    paddle: { width: 12, height: 90, margin: 26 },
    ball: {
      radius: 7,
      initialSpeed: 380, // px/s
      maxSpeed: 1000,
      speedUp: 1.05,     // multiplica a velocidade a cada rebatida
    },
    maxBounceAngle: Math.PI / 3, // 60°: rebatida na ponta da raquete
    maxServeAngle: Math.PI / 7,  // saque com até ~25° de inclinação
    playerSpeed: 560,            // px/s da raquete do jogador
    keyboardAccel: 4200,         // px/s² ao segurar a seta
    pauseAfterPoint: 0.9,        // s
  };

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function createState(pointsToWin = 7) {
    const c = CONFIG;
    const centerY = (c.height - c.paddle.height) / 2;
    return {
      player: { x: c.paddle.margin, y: centerY, vy: 0 },
      cpu: { x: c.width - c.paddle.margin - c.paddle.width, y: centerY, vy: 0 },
      ball: { x: c.width / 2, y: c.height / 2, vx: 0, vy: 0, hits: 0 },
      score: { player: 0, cpu: 0 },
      pointsToWin,
      serveDelay: c.pauseAfterPoint,                    // contagem até o próximo saque
      nextServe: Math.random() < 0.5 ? -1 : 1,          // -1 = vai para o jogador, 1 = para a CPU
      winner: null,
      time: 0,
    };
  }

  function serve(state, direction, rand = Math.random) {
    const c = CONFIG;
    const angle = (rand() * 2 - 1) * c.maxServeAngle;
    const b = state.ball;
    b.x = c.width / 2;
    b.y = c.height / 2 + (rand() * 2 - 1) * c.height * 0.25;
    b.vx = Math.cos(angle) * c.ball.initialSpeed * direction;
    b.vy = Math.sin(angle) * c.ball.initialSpeed;
    b.hits = 0;
  }

  /** Posição vertical onde a bola vai cruzar a linha x = targetX, considerando os
   *  rebotes no teto e no chão (reflexão "dobrando" o campo). null se a bola
   *  estiver se afastando. Usada pelo algoritmo da CPU. */
  function predictY(ball, targetX, height = CONFIG.height, radius = CONFIG.ball.radius) {
    if (ball.vx === 0) return null;
    const t = (targetX - ball.x) / ball.vx;
    if (t < 0) return null;
    const range = height - 2 * radius;
    let y = ball.y - radius + ball.vy * t;
    y = ((y % (2 * range)) + 2 * range) % (2 * range);
    if (y > range) y = 2 * range - y;
    return { y: y + radius, t };
  }

  function movePaddle(paddle, vy, dt) {
    const c = CONFIG;
    paddle.vy = vy;
    paddle.y = clamp(paddle.y + vy * dt, 0, c.height - c.paddle.height);
  }

  /** Velocidade da raquete do jogador a partir da entrada:
   *  input.direction (-1, 0, 1) do teclado/botões, ou input.targetY (clique/toque). */
  function playerVelocity(state, input, dt) {
    const c = CONFIG;
    const p = state.player;
    if (input.direction) {
      // acelera rápido até a velocidade máxima: movimento suave ao segurar a seta
      const target = input.direction * c.playerSpeed;
      const step = c.keyboardAccel * dt;
      return p.vy + clamp(target - p.vy, -step, step);
    }
    if (input.targetY != null) {
      const delta = input.targetY - (p.y + c.paddle.height / 2);
      if (Math.abs(delta) < 2) return 0;
      // desacelera ao chegar perto do ponto clicado
      return clamp(delta * 12, -c.playerSpeed, c.playerSpeed);
    }
    return 0;
  }

  /** Rebate a bola numa raquete. side = -1 (jogador, à esquerda) ou 1 (CPU, à direita). */
  function bounce(state, paddle, side) {
    const c = CONFIG;
    const b = state.ball;
    const center = paddle.y + c.paddle.height / 2;
    const rel = clamp((b.y - center) / (c.paddle.height / 2 + c.ball.radius), -1, 1);
    const angle = rel * c.maxBounceAngle;
    const speed = Math.min(Math.hypot(b.vx, b.vy) * c.ball.speedUp, c.ball.maxSpeed);
    b.vx = Math.cos(angle) * speed * -side;
    b.vy = Math.sin(angle) * speed + paddle.vy * 0.15; // a raquete em movimento dá um leve "efeito"
    b.x = side < 0 ? paddle.x + c.paddle.width + c.ball.radius : paddle.x - c.ball.radius;
    b.hits++;
  }

  function touchesPaddle(b, paddle) {
    const c = CONFIG;
    return b.y + c.ball.radius >= paddle.y && b.y - c.ball.radius <= paddle.y + c.paddle.height;
  }

  /** Avança a bola em subpassos curtos: mesmo a 1000 px/s ela nunca "atravessa" a raquete. */
  function moveBall(state, dt, events) {
    const c = CONFIG;
    const b = state.ball;
    const r = c.ball.radius;
    const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / (r * 0.8)));
    const h = dt / steps;
    const playerFace = state.player.x + c.paddle.width;
    const cpuFace = state.cpu.x;

    for (let i = 0; i < steps; i++) {
      const prevX = b.x;
      b.x += b.vx * h;
      b.y += b.vy * h;

      if (b.y - r < 0) { b.y = r; b.vy = Math.abs(b.vy); events.push("wall"); }
      else if (b.y + r > c.height) { b.y = c.height - r; b.vy = -Math.abs(b.vy); events.push("wall"); }

      // só conta a colisão quando a bola cruza a face da raquete neste subpasso
      if (b.vx < 0 && prevX - r >= playerFace && b.x - r < playerFace && touchesPaddle(b, state.player)) {
        bounce(state, state.player, -1);
        events.push("hit-player");
      } else if (b.vx > 0 && prevX + r <= cpuFace && b.x + r > cpuFace && touchesPaddle(b, state.cpu)) {
        bounce(state, state.cpu, 1);
        events.push("hit-cpu");
      }

      if (b.x + r < 0) return scorePoint(state, "cpu", events);
      if (b.x - r > c.width) return scorePoint(state, "player", events);
    }
  }

  function scorePoint(state, who, events) {
    state.score[who]++;
    events.push("point-" + who);
    const b = state.ball;
    b.vx = b.vy = 0;
    b.x = CONFIG.width / 2;
    b.y = CONFIG.height / 2;
    if (state.score[who] >= state.pointsToWin) {
      state.winner = who;
      events.push("game-over");
    } else {
      state.serveDelay = CONFIG.pauseAfterPoint;
      state.nextServe = who === "player" ? 1 : -1; // a bola vai para quem levou o ponto
    }
  }

  /** Um passo da simulação. cpuVy = velocidade decidida pelo algoritmo da CPU.
   *  Retorna a lista de eventos do passo (para sons e interface). */
  function update(state, dt, input, cpuVy, rand = Math.random) {
    const events = [];
    if (state.winner) return events;
    state.time += dt;

    movePaddle(state.player, playerVelocity(state, input, dt), dt);
    movePaddle(state.cpu, cpuVy, dt);

    if (state.serveDelay > 0) {
      state.serveDelay -= dt;
      if (state.serveDelay <= 0) { serve(state, state.nextServe, rand); events.push("serve"); }
      return events;
    }
    moveBall(state, dt, events);
    return events;
  }

  return { CONFIG, createState, serve, predictY, update, clamp };
});
