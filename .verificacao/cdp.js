// Verificação automática em tempo real pelo Chrome DevTools Protocol (Node 22, sem dependências).
// uso: node cdp.js <url-do-jogo> <pasta-dos-prints>
const fs = require("node:fs");
const [url, outDir] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const pages = await (await fetch("http://127.0.0.1:9222/json/list")).json();
  const page = pages.find((p) => p.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));

  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (msg) => {
    const data = JSON.parse(msg.data);
    if (data.id && pending.has(data.id)) { pending.get(data.id)(data); pending.delete(data.id); }
    if (data.method === "Runtime.exceptionThrown") console.log("ERRO JS:", data.params.exceptionDetails.exception?.description || data.params.exceptionDetails.text);
    if (data.method === "Runtime.consoleAPICalled" && data.params.type === "error") console.log("console.error:", data.params.args.map((a) => a.value).join(" "));
  });
  const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
  const shot = async (name) => {
    const r = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(`${outDir}/${name}.png`, Buffer.from(r.result.data, "base64"));
  };
  const state = (tag) => run(`(() => { const g = Pong.game, s = g.state; return JSON.stringify({
      t: +s.time.toFixed(2), running: g.running, ball: [Math.round(s.ball.x), Math.round(s.ball.y), Math.round(s.ball.vx)],
      playerY: Math.round(s.player.y), cpuY: Math.round(s.cpu.y), score: s.score,
      menu: $("#menu").is(":visible"), paused: $("#paused").is(":visible"), over: $("#game-over").is(":visible"),
      level: $("#current-level").text() }); })()`).then((v) => console.log(tag.padEnd(16), v));

  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url });
  await sleep(1500);

  await state("inicio");
  await shot("1-menu");
  await run(`$(".level[data-level=hard]").trigger("click"); $("#play").trigger("click"); true`);
  await sleep(600);
  await state("apos-jogar");

  await run(`$(document).trigger($.Event("keydown", { key: "ArrowDown" })); true`);
  await sleep(500);
  await run(`$(document).trigger($.Event("keyup", { key: "ArrowDown" })); true`);
  await state("seta-baixo");

  await run(`(() => { const r = document.getElementById("court").getBoundingClientRect();
    $("#court").trigger($.Event("mousedown", { clientY: r.top + r.height * 0.1 })); $(document).trigger("mouseup"); return true; })()`);
  await sleep(1000);
  await state("clique-no-topo");
  await shot("2-partida");

  await run(`$(document).trigger($.Event("keydown", { key: "p" })); true`);
  await sleep(300);
  await state("pausa");
  await sleep(600);
  await state("pausado-ainda");
  await shot("3-pausa");
  await run(`$("#resume").trigger("click"); true`);
  await sleep(500);
  await state("retomado");

  // força um fim de jogo rápido para ver a tela final
  await run(`(() => { const s = Pong.game.state; s.score.player = s.pointsToWin - 1; s.player.y = 0; s.cpu.y = 0;
    Object.assign(s.ball, { x: 700, y: 480, vx: 600, vy: 0 }); s.serveDelay = 0; return true; })()`);
  await sleep(1500);
  await state("fim");
  await shot("4-fim");

  ws.close();
})().catch((e) => { console.error("falha:", e); process.exit(1); });
