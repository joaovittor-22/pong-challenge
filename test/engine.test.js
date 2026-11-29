// Testes do motor (física, colisões, placar). Rodar: npm test  (ou node --test)
const test = require("node:test");
const assert = require("node:assert/strict");
const Engine = require("../js/engine.js");

const C = Engine.CONFIG;
const idle = { direction: 0, targetY: null };

test("predictY sem rebote: reta até a linha", () => {
  const ball = { x: 400, y: 250, vx: 100, vy: 0 };
  assert.equal(Engine.predictY(ball, 700).y, 250);
});

test("predictY com um rebote no teto", () => {
  // sobe 100 px por 100 px andados; parte de y=57 → bate no teto (y=7) e volta
  const ball = { x: 100, y: 57, vx: 100, vy: -100 };
  const p = Engine.predictY(ball, 200);
  assert.ok(Math.abs(p.y - 57) < 1e-9, `esperado 57, veio ${p.y}`);
});

test("predictY com vários rebotes confere com a simulação real", () => {
  const ball = { x: 100, y: 250, vx: 300, vy: 900 };
  const targetX = C.width - C.paddle.margin - C.paddle.width - C.ball.radius;
  const predicted = Engine.predictY(ball, targetX).y;
  // simula sem raquetes: só paredes
  const b = { ...ball };
  const dt = 1 / 2000;
  while (b.x < targetX) {
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y < C.ball.radius) { b.y = 2 * C.ball.radius - b.y; b.vy = -b.vy; }
    if (b.y > C.height - C.ball.radius) { b.y = 2 * (C.height - C.ball.radius) - b.y; b.vy = -b.vy; }
  }
  assert.ok(Math.abs(predicted - b.y) < 2, `previsto ${predicted}, simulado ${b.y}`);
});

test("predictY retorna null quando a bola se afasta", () => {
  assert.equal(Engine.predictY({ x: 400, y: 250, vx: -100, vy: 0 }, 700), null);
});

function ballComingToPlayer(state, y, speed = 400) {
  state.serveDelay = 0;
  Object.assign(state.ball, { x: 120, y, vx: -speed, vy: 0 });
}

test("rebatida no centro da raquete sai reta e mais rápida", () => {
  const s = Engine.createState();
  s.player.y = 200;
  ballComingToPlayer(s, 200 + C.paddle.height / 2);
  let events = [];
  for (let i = 0; i < 60 && !events.includes("hit-player"); i++) events = Engine.update(s, 1 / 60, idle, 0);
  assert.ok(events.includes("hit-player"));
  assert.ok(s.ball.vx > 0, "a bola deve voltar para a direita");
  assert.ok(Math.abs(s.ball.vy) < 1, "rebatida no centro sai reta");
  assert.ok(Math.abs(s.ball.vx) > 400, "a bola acelera a cada rebatida");
});

test("rebatida na ponta da raquete sai com ângulo forte", () => {
  const s = Engine.createState();
  s.player.y = 200;
  ballComingToPlayer(s, 200 + C.paddle.height - 2); // perto da ponta de baixo
  for (let i = 0; i < 60 && s.ball.vx < 0; i++) Engine.update(s, 1 / 60, idle, 0);
  const angle = Math.atan2(s.ball.vy, s.ball.vx);
  assert.ok(angle > Math.PI / 4, `ângulo ${(angle * 180 / Math.PI).toFixed(1)}° deveria passar de 45°`);
});

test("bola na velocidade máxima não atravessa a raquete", () => {
  const s = Engine.createState();
  s.player.y = 200;
  ballComingToPlayer(s, 245, C.ball.maxSpeed);
  let hit = false;
  for (let i = 0; i < 30; i++) hit = Engine.update(s, 1 / 30, idle, 0).includes("hit-player") || hit; // quadros longos
  assert.ok(hit, "deveria rebater mesmo com quadros de 33 ms");
  assert.equal(s.score.cpu, 0);
});

test("bola que passa a raquete dá ponto para a CPU e agenda o saque para o jogador", () => {
  const s = Engine.createState();
  s.player.y = 0; // raquete longe da bola
  ballComingToPlayer(s, 450);
  let events = [];
  for (let i = 0; i < 120 && !events.includes("point-cpu"); i++) events = Engine.update(s, 1 / 60, idle, 0);
  assert.equal(s.score.cpu, 1);
  assert.equal(s.nextServe, -1);
  assert.ok(s.serveDelay > 0);
});

test("fim de jogo ao chegar nos pontos para vencer", () => {
  const s = Engine.createState(1);
  s.player.y = 0;
  ballComingToPlayer(s, 450);
  let events = [];
  for (let i = 0; i < 120 && !events.includes("game-over"); i++) events = Engine.update(s, 1 / 60, idle, 0);
  assert.equal(s.winner, "cpu");
  assert.deepEqual(Engine.update(s, 1 / 60, idle, 0), [], "depois do fim nada mais acontece");
});

test("teclado: raquete acelera suave e para nas bordas do campo", () => {
  const s = Engine.createState();
  Engine.update(s, 1 / 60, { direction: 1, targetY: null }, 0);
  assert.ok(s.player.vy > 0 && s.player.vy < C.playerSpeed, "primeiro quadro ainda acelerando");
  for (let i = 0; i < 120; i++) Engine.update(s, 1 / 60, { direction: 1, targetY: null }, 0);
  assert.equal(s.player.y, C.height - C.paddle.height);
});

test("clique: raquete vai até o ponto clicado e para", () => {
  const s = Engine.createState();
  for (let i = 0; i < 120; i++) Engine.update(s, 1 / 60, { direction: 0, targetY: 100 }, 0);
  const center = s.player.y + C.paddle.height / 2;
  assert.ok(Math.abs(center - 100) < 3, `centro em ${center}`);
});
