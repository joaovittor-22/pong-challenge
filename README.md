# Pong Challenge

Pong para o navegador feito com **jQuery** e **JavaScript puro**. Você controla a raquete verde pelas setas do
teclado ou com o clique do mouse; a raquete laranja é controlada por um algoritmo cuja dificuldade você escolhe.

## Como rodar

```bash
./jogar.sh          # sobe um servidor local e abre http://127.0.0.1:8000/ no navegador
./jogar.sh parar    # desliga o servidor
```

Não precisa de internet: o jQuery está em `vendor/`. Se a porta 8000 estiver ocupada: `PORT=8123 ./jogar.sh`.

**Por que um servidor?** Navegadores instalados como Flatpak (o Firefox padrão do Nobara/Fedora, por exemplo) só
recebem o arquivo aberto. Com dois cliques no `index.html`, eles não conseguem ler o `style.css` nem a pasta
`js/`, e a página aparece sem estilo e sem funcionar. Em navegadores instalados pelo sistema (rpm/deb), abrir o
`index.html` direto também funciona.

## Controles

| Ação | Como |
|---|---|
| Mover a raquete | Segurar **↑ ↓** ou **W S** |
| Mover com o mouse | **Clicar** no campo (a raquete vai até a altura do clique) ou **clicar e arrastar** |
| Mover pelo celular | **Tocar/arrastar** no campo ou segurar os botões **▲ ▼** |
| Pausar / continuar | **P** ou **Espaço** |
| Voltar ao menu | **Esc** |
| Ligar/desligar o som | **M** |
| Começar a partida no menu | **Enter** |

A partida termina quando alguém chega a 5, 7 ou 11 pontos (escolha no menu). O jogo guarda no navegador
a última dificuldade escolhida e quantas vezes você venceu em cada nível.

## Dificuldade gerada por algoritmo

A CPU não se move direto para a bola: ela joga como alguém com limites. Cada nível é um conjunto de parâmetros
do mesmo algoritmo (`js/ai.js`):

| Parâmetro | O que faz |
|---|---|
| `speed` | Velocidade máxima da raquete (px/s) |
| `reaction` | Tempo até perceber que a bola virou e vem na direção dela |
| `foresight` | 0 = segue a altura atual da bola; 1 = calcula onde a bola vai chegar, incluindo os rebotes no teto e no chão |
| `error` | Erro aleatório no ponto de chegada, sorteado a cada jogada e maior quando a bola está rápida |
| `recenter` | Volta para o meio enquanto a bola vai para o outro lado |
| `strategy` | Bate com a ponta da raquete para devolver a bola com ângulo, longe de onde você está |

| Nível | Velocidade | Reação | Previsão | Erro | Recentra | Estratégia |
|---|---|---|---|---|---|---|
| Fácil | 200 | 0,45 s | 0 | 85 px | não | não |
| Médio | 290 | 0,28 s | 0,4 | 60 px | sim | não |
| Difícil | 450 | 0,12 s | 0,9 | 22 px | sim | sim |
| Impossível | 650 | 0,04 s | 1 | 6 px | sim | sim |
| Adaptativo | varia | varia | varia | varia | varia | varia |

O modo **Adaptativo** mistura os parâmetros dos outros níveis conforme o placar: quando você abre vantagem,
a CPU fica mais forte; quando você está perdendo, ela alivia.

A previsão da trajetória (`predictY` em `js/engine.js`) "desdobra" o campo: calcula onde a bola estaria sem
paredes e reflete esse valor de volta para dentro do campo, o que dá o ponto exato de chegada após qualquer
número de rebotes, sem precisar simular quadro a quadro.

Taxa de bolas devolvidas pela CPU contra um robô quase perfeito, numa simulação de 15 minutos por nível
(teste `test/ai.test.js`):

| Fácil | Médio | Difícil | Impossível |
|---|---|---|---|
| ~50% | ~76% | ~86% | 100% |

## Física

- A bola sai do centro com até ~25° de inclinação, na direção de quem levou o último ponto.
- O ângulo da rebatida depende de onde a bola bate na raquete: no centro sai reta; na ponta, com até 60°.
- A cada rebatida a bola fica 5% mais rápida (até 1000 px/s). A raquete em movimento dá um leve efeito.
- A bola anda em subpassos curtos, então não atravessa a raquete mesmo em alta velocidade ou com o
  computador travando.
- O jogo usa coordenadas fixas de 800 × 500 e escala o desenho para o tamanho da tela (nítido em telas de alta
  densidade).

## Estrutura

```
jogar.sh                sobe o servidor local e abre o jogo
index.html              página, placar, menu, pausa e fim de jogo
style.css               visual (tema escuro, responsivo)
vendor/jquery-3.7.1.min.js
js/
  engine.js   JS puro   física, colisões, placar e previsão da trajetória (sem DOM)
  ai.js       JS puro   algoritmo da CPU e níveis de dificuldade (sem DOM)
  render.js   JS puro   desenho no canvas
  sound.js    JS puro   efeitos sonoros com a Web Audio API
  game.js     JS puro   laço principal (requestAnimationFrame)
  ui.js       jQuery    menu, placar, pausa, controles por teclado, clique, toque e botões
test/
  engine.test.js        testes da física e dos controles
  ai.test.js            testes e simulação da dificuldade
```

**Divisão entre jQuery e JavaScript puro:** tudo que é jogo (física, algoritmo, desenho, som, laço) é JavaScript
puro e não depende do DOM, por isso `engine.js` e `ai.js` também rodam no Node para os testes. O jQuery cuida
da interface: eventos de teclado, mouse e toque, telas do menu, placar e animações.

Convenção do código: nomes de variáveis e funções em inglês, comentários em português.

## Testes

Requer Node.js 18 ou mais novo (usa o executor de testes nativo, sem dependências):

```bash
npm test           # ou: node --test test/*.test.js
```

Os testes cobrem a previsão da trajetória (inclusive com vários rebotes, comparada com uma simulação), o ângulo e
a aceleração das rebatidas, a bola em velocidade máxima sem atravessar a raquete, o placar e o fim de jogo,
o movimento por teclado e por clique, o tempo de reação e a estratégia da CPU, o modo adaptativo e a separação
entre os níveis de dificuldade.

## Ajustes rápidos

- Velocidade da bola, tamanho das raquetes e ângulos: objeto `CONFIG` em `js/engine.js`.
- Níveis de dificuldade: objeto `LEVELS` em `js/ai.js`. Depois de mudar, rode `npm test` para conferir se os níveis
  continuam em ordem crescente de dificuldade.
- Cores: variáveis CSS em `style.css` e objeto `COLORS` em `js/render.js`.
