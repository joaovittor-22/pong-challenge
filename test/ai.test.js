// Testes do algoritmo da CPU. A simulação coloca um "robô" quase perfeito contra cada
// nível e mede quantas bolas a CPU devolve: a taxa precisa crescer com a dificuldade.
const test = require("node:test");
const assert = require("node:assert/strict");
const Engine = require("../js/engine.js");
const AI = require("../js/ai.js");

const C = Engine.CONFIG;

// gerador de números aleatórios com semente (resultados repetíveis)
function seeded(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Robô do lado do jogador: prevê onde a bola chega e bate num ponto aleatório da raquete. */
function playerBot(rand) {
  let offset = 0;
  let wasComing = false;
  return function (state) {
    const b = state.ball;
    const coming = b.vx < 0;
    if (coming && !wasComing) offset = (rand() * 2 - 1) * C.paddle.height * 0.4;
    wasComing = coming;
    const p = coming ? Engine.predictY(b, state.player.x + C.paddle.width + C.ball.radius) : null;
    return { direction: 0, targetY: p ? p.y - offset : C.height / 2 };
  };
}

function returnRate(level, seconds = 900, seed = 1) {
  const rand = seeded(seed);
  const state = Engine.createState(1e9); // sem fim de jogo
  const ai = AI.createAI(level, Engine, rand);
  const bot = playerBot(rand);
  let returned = 0;
  let missed = 0;
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    const events = Engine.update(state, dt, bot(state), ai.decide(state, dt), rand);
    returned += events.filter((e) => e === "hit-cpu").length;
    missed += events.filter((e) => e === "point-player").length;
  }
  return { rate: returned / (returned + missed), returned, missed, playerMissed: state.score.cpu };
}

test("a taxa de devolução da CPU cresce com a dificuldade", () => {
  const results = {};
  for (const level of ["easy", "medium", "hard", "impossible"]) results[level] = returnRate(level);
  console.log("  taxa de devolução da CPU:",
    Object.entries(results).map(([k, r]) => `${k} ${(r.rate * 100).toFixed(0)}%`).join(" · "));
  // cada nível precisa ser claramente mais forte que o anterior (8 pontos percentuais ou mais)
  assert.ok(results.medium.rate - results.easy.rate >= 0.08, "fácil < médio");
  assert.ok(results.hard.rate - results.medium.rate >= 0.08, "médio < difícil");
  assert.ok(results.impossible.rate - results.hard.rate >= 0.05, "difícil < impossível");
  assert.ok(results.easy.rate > 0.15, "o fácil ainda devolve algumas bolas");
  assert.ok(results.impossible.rate > 0.9, "o impossível quase nunca erra");
});

test("o robô do jogador é bom o bastante para o teste valer", () => {
  const r = returnRate("impossible", 300, 7);
  assert.ok(r.playerMissed <= r.missed + 30, "o robô não pode perder muito mais que a CPU");
});

test("modo adaptativo: mais forte quando o jogador está ganhando", () => {
  assert.ok(AI.adaptiveStrength({ player: 5, cpu: 0 }) > AI.adaptiveStrength({ player: 0, cpu: 0 }));
  assert.ok(AI.adaptiveStrength({ player: 0, cpu: 5 }) < AI.adaptiveStrength({ player: 0, cpu: 0 }));
  const losing = AI.paramsFor("adaptive", { player: 0, cpu: 6 });
  const winning = AI.paramsFor("adaptive", { player: 6, cpu: 0 });
  assert.ok(winning.speed > losing.speed && winning.reaction < losing.reaction && winning.error < losing.error);
});

test("CPU respeita o tempo de reação", () => {
  const state = Engine.createState();
  state.serveDelay = 0;
  Object.assign(state.ball, { x: 300, y: 50, vx: 400, vy: 0 });
  const ai = AI.createAI("easy", Engine, () => 0.5); // erro zero
  const vy = ai.decide(state, 1 / 60);              // primeiro quadro: ainda não reagiu
  assert.equal(vy, 0, "no fácil, a CPU não reage no primeiro quadro");
});

test("estratégia: devolve a bola para o lado oposto ao do jogador", () => {
  const rand = seeded(3);
  let away = 0;
  let total = 0;
  for (let i = 0; i < 200; i++) {
    const state = Engine.createState();
    state.serveDelay = 0;
    state.player.y = rand() < 0.5 ? 0 : C.height - C.paddle.height;   // jogador num canto
    Object.assign(state.ball, { x: 420, y: 100 + rand() * 300, vx: 450, vy: (rand() * 2 - 1) * 200 });
    const ai = AI.createAI("impossible", Engine, rand);
    for (let k = 0; k < 120 && state.ball.vx > 0; k++) {
      Engine.update(state, 1 / 60, { direction: 0, targetY: null }, ai.decide(state, 1 / 60));
    }
    if (state.ball.vx < 0 && state.ball.x > 400) {
      total++;
      const playerIsUp = state.player.y < C.height / 2;
      if ((playerIsUp && state.ball.vy > 0) || (!playerIsUp && state.ball.vy < 0)) away++;
    }
  }
  assert.ok(total > 150, `a CPU devolveu ${total} de 200`);
  assert.ok(away / total > 0.8, `${away} de ${total} foram para o lado oposto ao jogador`);
});
