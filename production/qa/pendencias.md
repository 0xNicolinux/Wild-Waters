# Pendências: o que ficou simples ou estranho

Anotado em 2026-12-13. Para corrigir depois que o jogo estiver jogável.

## Loop de pesca v1
- [x] Andar, correr, arremessar, esperar, brigar, montar e sentar animados por código (2026-12-13).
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
- O pescador atravessa o tronco de sentar (barraca e fogueira já têm colisão).
- Montar e sentar animados por código.
- Sem sons (entram todos juntos depois). Sem gamepad.
- No mapa, a barraca cobre o ícone da vila e a seta quando estão juntos.

## Sol (2026-12-13)
- Na Vila Pinhal o pôr do sol acontece atrás das montanhas do oeste (a vila fica encostada nelas); a vila entra em sombra por volta das 17h.

## Paisagem por região (2026-12-13)
- ProcThreeTree testado isolado e descartado: carvalho "Game" tem 38.890 triângulos (o nosso, 284) e o visual é fotográfico, fora do estilo pintado.
- Colisão adicionada (casas, banca, cercas, farol, pedras, troncos, rochas grandes, troncos caídos, acampamento); a câmera encurta em vez de entrar. Falta sentir jogando: em mata fechada ela pode aproximar muito.
- Sem colisão de propósito: arbustos, samambaias, juncos, cogumelos, flores, pedras pequenas e a garça.
- A Mata do Norte se distingue pouco de longe; troncos caídos e cogumelos só aparecem de perto e não foram vistos em captura.
- Mudar a distribuição: editar "flora" em src/data/regions.json e rodar `.venv/bin/python -I tools/world/scatter.py`.
- Cachoeira sem som; desempenho medido só com o limite de 60 fps (folga real não medida).

## Iscas (2026-12-13)
- Cinco iscas em src/data/baits.json; preferências e quantidades são chute inicial, falta o ajuste jogando.
- A isca não aparece no anzol nem tem desenho próprio; só o nome no HUD.
- Testado no navegador: trocar (Q), fisgar e gastar uma. Efeito nas espécies só por teste de lógica.

## Banca, varas e jogo salvo (2026-12-13)
- Preços e bônus das varas são chute inicial (src/data/shop.json); falta o ajuste jogando.
- A banca não tem vendedor. O cesto não tem limite.
- O jogo não salva posição nem horário: sempre começa na vila às 6h.
- Não há "apagar jogo salvo" no menu; para zerar, limpar o armazenamento do navegador.
- Arremesso mais longe e barra maior das varas pagas: cobertos por código, não testados jogando.
- A banca fica logo atrás de onde o pescador começa? Conferir se o caminho até ela é óbvio (não há ícone no mapa).

## Animação e mãos (2026-12-13)
- Animação feita em código (src/character/poses.js, valores em src/data/animation.json); Mixamo não é mais necessário. Falta o usuário julgar o movimento em movimento: só foi visto em quadros parados.
- Mãos refeitas nos dois corpos (tools/character/fisherman.py). A pegada foi ajustada para a vara parada; ao mudar a inclinação da vara, o cabo pode atravessar os dedos.
- A mão direita continua fechada quando a vara está guardada no acampamento; a esquerda não segura a manivela.
- Sem ajuste dos pés ao terreno inclinado (sem IK).

## Animações capturadas e pulo (2026-12-13)
- Parado, andar, correr, pular e ajoelhar para montar: capturas da Universal Animation Library, de Quaternius (CC0), convertidas por tools/anim/bake.py para src/data/mocap.json. Creditar nos créditos do jogo.
- Pesca e sentar continuam feitos por código (a biblioteca grátis não tem).
- Para refazer a conversão: baixar de https://opengameart.org/content/universal-animation-library (o zip não fica no repositório).

## Inventário e pesca com as duas mãos (2026-12-13, pedidos do usuário)
- [ ] Jogar e julgar o ritmo do arremesso, da briga e das animações em movimento (só conferido em quadros). Ajustes em src/data/rodPose.json (spring/damping = peso da vara).
- [ ] Conferir: catar minhoca perto de árvore (só grilo foi testado no navegador), encher o inventário e soltar peixe (só em teste unitário), vender na banca com o inventário novo (só em teste unitário), balde no chão visto de lado.
- Balde no chão não bloqueia a passagem.
- Peixes e balde largados no chão ficam salvos; o balde distante não conta para iscas nem venda.

## Correções do modelo, nado e queda (2026-12-13, pedidos do usuário)
- Rasgos na jaqueta: a camisa (com mangas escondidas) atravessava quando os braços desciam. Mangas removidas e pesos do tronco suavizados (tools/character/fisherman.py; reconstruir com tools/character/build.py).
- Pegada: dedos e polegar calculados em volta do cabo (src/character/grip.js); torção do pulso dividida com o antebraço.
- Nado na superfície, queda de beiradas, pouso forte e subir no píer com Espaço. Sem fôlego/cansaço.
- [ ] O usuário disse que as animações "estão estranhas": falta dizer quais, depois de ver estas correções.
- [ ] Nado e queda conferidos só no píer; falta nas ilhas e margens íngremes.

## Bote (2026-12-13)
- [ ] Jogar e julgar o ritmo da remada, a velocidade e o giro (src/data/boat.json); o movimento só foi visto em quadros.
- [ ] Preço (1200) é chute inicial.
- [ ] Embarcar e descer são instantâneos, sem animação.
- [ ] Quem anda ou nada atravessa o bote parado.
- [ ] Posição do bote não é salva: ao recarregar ou viajar pelo mapa ele volta ao píer (viagem para uma ilha leva o bote junto).
- [ ] Não testado na tela: chegada e descida nas ilhas, praia, tempestade, remar de ré e girar no lugar.
- [ ] O pescador não acompanha a inclinação do casco nas ondas.
- [ ] Sem som de remo.

## Fauna, flora e fundo (2026-12-13)
- Não visto em movimento por mim: fuga dos bichos, nado, voo, saltos (só testes e fotos paradas).
- Samambaia antiga com cara de rede/tela quando vista de perto.
- Bichos não têm som nem colisão; vagalumes só à noite.

## Som, mercado e veículos (2026-12-13)
- Sons não ouvidos por quem programou (só medidos/disparados); o usuário julga. Coaxar é um coro curto de sapos; grilos vêm do ambiente noturno.
- Veículos não salvam onde foram deixados: ao recarregar voltam ao mercado. Não aparecem no mapa.
- Veículos atravessam animais e capim alto; não há queda/colisão com dano. Sensação de direção não testada por uma pessoa.
- public/assets/sfx depende da skill lumina-sfx instalada para ser refeito.
- Taboas perto do mercado ainda são cilindros laranja (low poly); trocar quando pedirem.
