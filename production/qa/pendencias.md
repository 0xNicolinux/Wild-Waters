# Pendências: o que ficou simples ou estranho

Anotado em 2026-12-13. Para corrigir depois que o jogo estiver jogável.

## Loop de pesca v1
- [ ] Sem animação de andar nem de arremessar: só uma pose fixa segurando a vara (falta o Mixamo).
- [ ] A pesca não tem som.
- [ ] Boia e linha ficam pequenas demais em arremesso longo.
- [ ] Área escura de bordas retas no chão, aos pés do personagem, no ponto de início. Causa não investigada.
- [ ] Testado na tela só a captura do lambari. Fuga, outras espécies e peixes noturnos só têm teste de lógica.
- [ ] Sem suporte a gamepad.
- [ ] Sem coleção ou registro dos peixes capturados.

## Minigame (etapa 1)
- [ ] Bolhas são bolinhas brancas simples; parecem pouco com espuma.
- [ ] A dificuldade foi medida por robô; falta o ajuste pelo jogador.
- [ ] Nível, baús e registro de capturas zeram ao recarregar (salvar é na etapa 3).

## Já conhecidas de antes
- [ ] Homem sem barba mostra uma mancha escura de boca aberta.
- [ ] Rosto da pescadora parece um pouco sério.
- [ ] Gola do casaco vira um rolo branco grande nas costas.
- [ ] Pés flutuam em terreno inclinado (sem IK).
- [ ] Áudio de chuva e trovão nunca foi ouvido.
- [ ] Nuvens escuras na lua nova.
- [ ] Faltam sombra das nuvens no terreno e rastro de barco.
- [ ] Desempenho em GPU real e ao redimensionar a janela não verificado.

## Mapa (2026-12-13)
- Sem controle por gamepad no mapa.
- A seta do jogador pode cobrir o nome da região quando ele está perto do ponto do nome.
- Acampamentos (etapa 3): no lugar de cabanas, procedurais, bem afastados uns dos outros.
- Visto em capturas com ?at= (sem andar até lá): tela quase toda escura em 0,-945 às 9h (parece a câmera dentro das copas; não confirmado).

## Acampamento (2026-12-13)
- O pescador atravessa barraca, tronco e fogueira (sem colisão).
- Sem animação de montar; sentar é só dobrar as pernas (até ter Mixamo).
- Sem sons (entram todos juntos depois). Sem gamepad.
- No mapa, a barraca cobre o ícone da vila e a seta quando estão juntos.

## Sol (2026-12-13)
- Na Vila Pinhal o pôr do sol acontece atrás das montanhas do oeste (a vila fica encostada nelas); a vila entra em sombra por volta das 17h.
