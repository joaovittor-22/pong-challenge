/* Interface com jQuery: menu, placar, pausa, fim de jogo e os controles
   (setas do teclado, clique/arraste no campo, toque e botões na tela). */
$(function () {
  "use strict";
  const { AI, Sound } = window.Pong;

  const $canvas = $("#court");
  const $playerScore = $("#player-score");
  const $cpuScore = $("#cpu-score");
  const $currentLevel = $("#current-level");
  const $menu = $("#menu");
  const $paused = $("#paused");
  const $gameOver = $("#game-over");

  const prefs = JSON.parse(localStorage.getItem("pong-prefs") || "{}");
  const wins = JSON.parse(localStorage.getItem("pong-wins") || "{}");
  let selectedLevel = AI.LEVELS[prefs.level] ? prefs.level : "medium";
  let selectedPoints = prefs.points || 7;

  const game = window.Pong.createGame($canvas[0], updateScore);
  window.Pong.game = game; // acessível no console do navegador para depuração

  // ---------------------------------------------------------------- menu

  function buildLevels() {
    const $list = $("#levels").empty();
    $.each(AI.LEVELS, function (key, level) {
      $("<button>", { type: "button", class: "level", "data-level": key })
        .toggleClass("active", key === selectedLevel)
        .append($("<strong>").text(level.label))
        .append($("<span>").text(AI.DESCRIPTIONS[key]))
        .append($("<small>").text(wins[key] ? `${wins[key]} vitória(s)` : ""))
        .appendTo($list);
    });
    $("#points").val(String(selectedPoints));
  }

  $("#levels").on("click", ".level", function () {
    selectedLevel = $(this).data("level");
    $(".level").removeClass("active");
    $(this).addClass("active");
  });

  $("#points").on("change", function () {
    selectedPoints = Number($(this).val());
  });

  function startGame() {
    localStorage.setItem("pong-prefs", JSON.stringify({ level: selectedLevel, points: selectedPoints }));
    $menu.add($gameOver).add($paused).fadeOut(150);
    $currentLevel.text(AI.LEVELS[selectedLevel].label);
    $("#goal").text(`${selectedPoints} pontos para vencer`);
    game.start(selectedLevel, selectedPoints);
    $canvas.trigger("focus");
  }

  function openMenu() {
    game.pause();
    buildLevels();
    $paused.add($gameOver).hide();
    $menu.fadeIn(150);
  }

  $("#play").on("click", startGame);
  $("#play-again").on("click", startGame);
  $(".open-menu").on("click", openMenu);

  // --------------------------------------------------------------- placar

  function updateScore(state, events) {
    $playerScore.text(state.score.player);
    $cpuScore.text(state.score.cpu);
    if (events.includes("point-player")) flash($playerScore);
    if (events.includes("point-cpu")) flash($cpuScore);
    if (events.includes("game-over")) showGameOver(state);
  }

  function flash($el) {
    $el.removeClass("scored");
    void $el[0].offsetWidth; // reinicia a animação CSS
    $el.addClass("scored");
  }

  function showGameOver(state) {
    const playerWon = state.winner === "player";
    if (playerWon) {
      wins[game.level] = (wins[game.level] || 0) + 1;
      localStorage.setItem("pong-wins", JSON.stringify(wins));
    }
    $("#game-over-title").text(playerWon ? "Você venceu!" : "A CPU venceu");
    $("#game-over-score").text(`${state.score.player} × ${state.score.cpu} no nível ${AI.LEVELS[game.level].label}`);
    $gameOver.toggleClass("victory", playerWon).fadeIn(200);
  }

  // ---------------------------------------------------------------- pausa

  function togglePause() {
    if ($menu.is(":visible") || $gameOver.is(":visible")) return;
    if (game.running) { game.pause(); $paused.fadeIn(100); }
    else { $paused.fadeOut(100); game.resume(); }
  }

  $("#pause-button").on("click", togglePause);
  $("#resume").on("click", togglePause);
  $(window).on("blur", function () { if (game.running) togglePause(); }); // pausa ao trocar de janela

  $("#sound-button").on("click", function () {
    const muted = Sound.toggleMute();
    $(this).text(muted ? "🔇 Som" : "🔊 Som").attr("aria-pressed", muted);
  });

  // ------------------------------------------------------- controle: teclado

  const upKeys = new Set(["ArrowUp", "w", "W"]);
  const downKeys = new Set(["ArrowDown", "s", "S"]);
  const pressed = new Set();

  function keyboardDirection() {
    let d = 0;
    pressed.forEach((k) => { if (upKeys.has(k)) d -= 1; if (downKeys.has(k)) d += 1; });
    return Math.sign(d);
  }

  $(document).on("keydown", function (e) {
    if (upKeys.has(e.key) || downKeys.has(e.key)) {
      e.preventDefault(); // não rolar a página
      pressed.add(e.key);
      game.input.direction = keyboardDirection();
      game.input.targetY = null; // o teclado cancela o destino do clique
    } else if (e.key === "p" || e.key === "P" || e.key === " ") {
      e.preventDefault();
      if ($menu.is(":visible")) startGame(); else togglePause();
    } else if (e.key === "Escape") {
      openMenu();
    } else if (e.key === "Enter" && ($menu.is(":visible") || $gameOver.is(":visible"))) {
      startGame();
    } else if (e.key === "m" || e.key === "M") {
      $("#sound-button").trigger("click");
    }
  });

  $(document).on("keyup", function (e) {
    pressed.delete(e.key);
    game.input.direction = keyboardDirection();
  });

  // ------------------------------------- controle: clique, arraste e toque

  let dragging = false;

  function moveTo(clientY) {
    game.input.targetY = game.renderer.toGameY(clientY);
    game.input.direction = 0;
  }

  $canvas.on("mousedown", function (e) { dragging = true; moveTo(e.clientY); });
  $(document).on("mousemove", function (e) { if (dragging) moveTo(e.clientY); });
  $(document).on("mouseup", function () { dragging = false; });

  $canvas.on("touchstart touchmove", function (e) {
    e.preventDefault(); // impede a página de rolar enquanto joga
    moveTo(e.originalEvent.touches[0].clientY);
  });

  // ------------------------------ controle: botões ▲ ▼ (segurar para mover)

  $(".arrow").on("pointerdown", function (e) {
    e.preventDefault();
    this.setPointerCapture(e.pointerId);
    game.input.direction = Number($(this).data("direction"));
    game.input.targetY = null;
    $(this).addClass("pressed");
  }).on("pointerup pointercancel lostpointercapture", function () {
    game.input.direction = keyboardDirection();
    $(this).removeClass("pressed");
  });

  // ---------------------------------------------------------------- início

  buildLevels();
  game.draw();
  $menu.show();
});
