/* Desenho no canvas, em JavaScript puro. Mantém as coordenadas lógicas do motor
   (800 × 500) e ajusta a resolução à tela (nítido em telas de alta densidade). */
(function (root) {
  "use strict";

  const COLORS = {
    background: "#0b1220",
    centerLine: "rgba(255,255,255,0.12)",
    player: "#4fd1a5",
    cpu: "#f2b33d",
    ball: "#f5f3ee",
    trail: "245,243,238",
  };

  function createRenderer(canvas, Engine) {
    const C = Engine.CONFIG;
    const ctx = canvas.getContext("2d");
    const trail = [];

    function resize() {
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round((width * C.height / C.width) * dpr);
      ctx.setTransform(canvas.width / C.width, 0, 0, canvas.height / C.height, 0, 0);
    }

    function roundedRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fill();
    }

    function draw(state) {
      ctx.fillStyle = COLORS.background;
      ctx.fillRect(0, 0, C.width, C.height);

      // linha central tracejada
      ctx.strokeStyle = COLORS.centerLine;
      ctx.lineWidth = 4;
      ctx.setLineDash([14, 16]);
      ctx.beginPath();
      ctx.moveTo(C.width / 2, 10);
      ctx.lineTo(C.width / 2, C.height - 10);
      ctx.stroke();
      ctx.setLineDash([]);

      // raquetes com brilho
      for (const [paddle, color] of [[state.player, COLORS.player], [state.cpu, COLORS.cpu]]) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 18;
        ctx.fillStyle = color;
        roundedRect(paddle.x, paddle.y, C.paddle.width, C.paddle.height, 6);
      }
      ctx.shadowBlur = 0;

      // rastro da bola
      const b = state.ball;
      if (b.vx !== 0 || b.vy !== 0) trail.push({ x: b.x, y: b.y });
      if (trail.length > 10 || (b.vx === 0 && trail.length)) trail.shift();
      trail.forEach((p, i) => {
        ctx.fillStyle = `rgba(${COLORS.trail},${(i + 1) / (trail.length * 6)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, C.ball.radius * (0.4 + (i / trail.length) * 0.6), 0, Math.PI * 2);
        ctx.fill();
      });

      // bola (pisca durante a espera do saque)
      if (state.serveDelay <= 0 || Math.floor(state.serveDelay * 6) % 2 === 0) {
        ctx.fillStyle = COLORS.ball;
        ctx.shadowColor = COLORS.ball;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(b.x, b.y, C.ball.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }

    /** Converte a posição do mouse/toque na tela para a coordenada y do jogo. */
    function toGameY(clientY) {
      const rect = canvas.getBoundingClientRect();
      return ((clientY - rect.top) / rect.height) * C.height;
    }

    resize();
    window.addEventListener("resize", resize);
    return { draw, resize, toGameY };
  }

  (root.Pong = root.Pong || {}).createRenderer = createRenderer;
})(self);
