/* Algoritmo da raquete do computador, em JavaScript puro.

   A CPU não "trapaceia" movendo-se para a bola instantaneamente: ela age como um
   jogador com limites, e cada dificuldade é só um conjunto de parâmetros:

   - speed     : velocidade máxima da raquete (px/s)
   - reaction  : tempo (s) até perceber que a bola mudou de direção e vem para ela
   - foresight : 0 = segue a altura atual da bola; 1 = calcula onde a bola vai
                 chegar, incluindo rebotes no teto e no chão; entre 0 e 1 mistura os dois
   - error     : desvio aleatório (px) no ponto de chegada, sorteado a cada jogada;
                 cresce com a velocidade da bola
   - recenter  : volta para o meio enquanto a bola se afasta (posição de espera)
   - strategy  : mira para bater a bola com a ponta da raquete e devolvê-la com ângulo
                 forte para o lado oposto ao do jogador
   - adaptive  : ajusta a dificuldade pelo placar (fica mais forte quando o jogador
                 está ganhando e mais fraca quando está perdendo) */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else (root.Pong = root.Pong || {}).AI = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // os nomes exibidos na tela ficam em português
  const LEVELS = {
    easy:       { label: "Fácil",      speed: 200, reaction: 0.45, foresight: 0.0,  error: 85, recenter: false, strategy: false },
    medium:     { label: "Médio",      speed: 290, reaction: 0.28, foresight: 0.4,  error: 60, recenter: true,  strategy: false },
    hard:       { label: "Difícil",    speed: 450, reaction: 0.12, foresight: 0.9,  error: 22, recenter: true,  strategy: true },
    impossible: { label: "Impossível", speed: 650, reaction: 0.04, foresight: 1.0,  error: 6,  recenter: true,  strategy: true },
    adaptive:   { label: "Adaptativo", adaptive: true },
  };

  const DESCRIPTIONS = {
    easy: "Segue a bola com atraso e erra bastante.",
    medium: "Começa a prever a trajetória, mas ainda se engana.",
    hard: "Calcula os rebotes e devolve com ângulo.",
    impossible: "Prevê quase perfeitamente e reage na hora.",
    adaptive: "Fica mais forte quando você ganha e mais fraca quando você perde.",
  };

  const lerp = (a, b, t) => a + (b - a) * t;

  /** Mistura os parâmetros de dois níveis (usado pelo modo adaptativo). */
  function blend(a, b, t) {
    return {
      speed: lerp(a.speed, b.speed, t),
      reaction: lerp(a.reaction, b.reaction, t),
      foresight: lerp(a.foresight, b.foresight, t),
      error: lerp(a.error, b.error, t),
      recenter: t > 0.3,
      strategy: t > 0.6,
    };
  }

  /** Força do modo adaptativo de 0 (fácil) a 1 (impossível), pelo saldo de pontos. */
  function adaptiveStrength(score) {
    const lead = score.player - score.cpu;
    return Math.max(0, Math.min(1, 0.45 + lead * 0.12));
  }

  function paramsFor(level, score) {
    const l = LEVELS[level] || LEVELS.medium;
    if (!l.adaptive) return l;
    const s = adaptiveStrength(score);
    return s < 0.5
      ? blend(LEVELS.easy, LEVELS.hard, s / 0.5)
      : blend(LEVELS.hard, LEVELS.impossible, (s - 0.5) / 0.5);
  }

  /** Cria o "cérebro" da CPU. Engine = módulo engine.js (CONFIG e predictY). */
  function createAI(level, Engine, rand = Math.random) {
    const C = Engine.CONFIG;
    const middle = C.height / 2;
    let wasComing = false;
    let sinceTurn = 0;
    let rallyError = 0;
    let strategicAim = 0;
    let target = middle;

    function newRally(p, ballSpeed, state) {
      // erro maior com bola rápida: fica mais difícil acertar o ponto
      const speedFactor = ballSpeed / C.ball.initialSpeed;
      rallyError = (rand() * 2 - 1) * p.error * speedFactor;
      // estratégia: bater com a parte da raquete que manda a bola para longe do jogador.
      // Bola abaixo do centro da raquete sai para baixo; então, se o jogador está em cima,
      // a CPU posiciona o centro ACIMA do ponto de chegada (alvo menor).
      if (p.strategy) {
        const playerIsUp = state.player.y + C.paddle.height / 2 < middle;
        strategicAim = (playerIsUp ? -1 : 1) * C.paddle.height * 0.32;
      } else {
        strategicAim = 0;
      }
    }

    /** Decide a velocidade vertical da raquete da CPU neste quadro. */
    function decide(state, dt) {
      const p = paramsFor(level, state.score);
      const paddle = state.cpu;
      const b = state.ball;
      const paddleCenter = paddle.y + C.paddle.height / 2;
      const coming = b.vx > 0;

      if (coming && !wasComing) {
        sinceTurn = 0;
        newRally(p, Math.hypot(b.vx, b.vy), state);
      }
      wasComing = coming;
      sinceTurn += dt;

      // tempo de reação: até perceber a bola vindo, mantém o alvo antigo
      if (coming && sinceTurn >= p.reaction) {
        const predicted = Engine.predictY(b, paddle.x - C.ball.radius);
        const predictedY = predicted ? predicted.y : b.y;
        // previsão parcial: mistura onde a bola está com onde ela vai chegar
        target = b.y + (predictedY - b.y) * p.foresight + rallyError + strategicAim;
      } else if (!coming && p.recenter) {
        target = middle;
      }

      const delta = target - paddleCenter;
      const deadZone = 4;
      if (Math.abs(delta) < deadZone) return 0;
      // aproxima com velocidade proporcional à distância, limitada pela velocidade máxima
      return Math.max(-p.speed, Math.min(p.speed, delta * 10));
    }

    return { decide, get target() { return target; } };
  }

  return { LEVELS, DESCRIPTIONS, createAI, paramsFor, adaptiveStrength };
});
