# Wild Waters — game brief

Peaceful third-person fishing adventure on an enormous enchanted mountain lake (source prompt: the user's English brief, 2026-12-12).
Art style: replicate crossps/world-turtle-3js (MIT; author authorized) — its Python asset pipeline and hand-written GLSL3 shaders are ported in `tools/world/` and `src/render/`.

## Decisions (2026-12-12)
- **First milestone:** playable fishing loop — small lake area in the reference style; fisherman walks, casts (hold click to charge), float/bite, hook, reel with line tension, land the fish, catch card; ~5 species.
- **Assets:** everything procedural (Python + shaders), including the fisherman, boat and fish — Blender dropped (2026-12-12). Generated GLB to `public/models/`.
- **Target:** desktop, dedicated GPU, 60 fps @ 1080p.
- **Language:** pt-BR in game.
- **Controls:** keyboard + mouse (WASD, mouse orbit camera, hold LMB cast, LMB/wheel reel, E interact/boat).
- **Process:** lean; studio skills only when useful. Git: one local commit per approved stage; push only on request.

## Acordo de trabalho (2026-12-13, aprovado)
**Objetivo:** ciclo pescar → vender → melhorar → ir mais longe. Primeiro funcionando, depois bonito.

**Etapas:** 1. Minigame estilo Stardew · 2. Iscas estilo RDR2 · 3. Mercado, dinheiro, varas e jogo salvo · 4. Bote · 5. Barco de pesca com rede · 6. Roupas e acessórios.

**Fazer:** uma etapa por vez, só avançando depois de o usuário jogar e aprovar; antes de cada etapa, resumo do que entra e dos arquivos, e esperar o ok; testar, rodar e olhar a tela antes de dizer que está pronto, avisando o que não foi testado; anotar problemas em `production/qa/pendencias.md`; valores ajustáveis em arquivos de dados.

**Não fazer:** função não pedida (só sugerir); copiar desenhos, textos, nomes, música ou sons de Stardew/RDR2 (só a ideia da mecânica); usar algo pago; mudar o que já foi aprovado (visual do pescador, mundo pintado, céu e água realistas) sem perguntar; commit ou push sem pedido (exceto o commit por etapa abaixo); polir detalhes no meio de uma etapa.

**Decisões:** o minigame substitui a barra de tensão; um commit local por etapa aprovada; sons todos juntos, depois; sem energia, fome ou tempo limite.

## Later (from the prompt, after the first milestone)
40–60 species with AI (schools, predators, depth, weather/season), boat, weather (rain, storms, lightning, fireflies), illustrated collection & records, equipment progression, village, cabins, underwater caves, waterfalls, wildlife.

## Character decisions (2026-12-12, after reference images in `Fisherman_ex/`)
- **Design:** stylized top-heavy fisherman *based on* the reference silhouette (big jacket/torso, short thin legs, big hands and boots, beanie, big beard), with its own palette and details — never a copy.
- **Animation:** Mixamo-compatible humanoid skeleton + free Mixamo mocap (user's free Adobe account; I give step-by-step guidance), retargeted at runtime in three.js (SkeletonUtils) onto our own Mixamo-named T-pose skeleton; in-game layers: foot IK, rod aim, secondary motion (beard, beanie, line). Hand-keyed only for fishing-specific clips Mixamo lacks.
- **Customization:** modular parts on the shared skeleton (head/hat, torso, legs, feet, gloves, beard) + palette tint per part; rod, reel and accessories attach to sockets (hand, back, belt).
- **Finish:** cartoon 'painted' look done in the character shader (stripes, seams, fabric, painted shading) with tint masks for palette swap.
- **Pipeline:** `tools/character/` (Python): SDF primitives (smooth union) -> marching cubes (scikit-image) -> decimate; skin weights from the primitive-to-bone ownership; one GLB per modular part. Research proven techniques before building.
- **Face:** basic — blink, look-at (fish/float), jaw and brows via shape keys (surprise, joy, frustration).
- **Budget:** zero — free tools/services only.

## Regiões, mapa e horário (2026-12-13, aprovado)
- O jogo começa às 6h, no nascer do sol (era 5h; mudado pelo usuário em 2026-12-13); um dia completo dura 24 minutos.
- Regiões: Vila Pinhal (oeste, início), Cachoeira do Véu (sul), Mata do Norte, Enseada do Leste e Ilhas (liberadas com o bote). Cada região em terra tem peixes próprios; a paisagem própria vem na etapa 4.
- Acampamentos (2026-12-13): quantos couberem, só com 60 m entre eles; melhorias (luzes, mesa, cozinha, rede, barraca grande) compradas no mercado valem para todos.
- Etapas, uma por vez com aprovação: 1. horário, regiões e peixes · 2. mapa na tecla M (2D + 3D) com descoberta · 3. um acampamento de teste, depois os demais e viagem rápida · 4. paisagem por região.
- Acampamentos no lugar de cabanas (decidido pelo usuário em 2026-12-13): barraca, fogueira e objetos simples, feitos em código, sem baixar modelos, para o visual ficar fiel ao jogo. Bem afastados uns dos outros.
- Os acampamentos são montados pelo próprio pescador, não existem prontos no mundo (2026-12-13): barraca, fogueira, tronco para sentar em volta e marshmallows para assar.
- Na barraca dá para dormir e acordar ao amanhecer, meio-dia, entardecer ou noite (2026-12-13).

## Trabalho autônomo (2026-12-13, aprovado)
- Feitos sem o usuário: paisagem por região (casinhas na vila só por fora, píer), 5 iscas (Q), banca na vila com venda, iscas, 3 varas e jogo salvo. Um commit local por bloco; falta o usuário jogar e aprovar.
- Ficaram para depois do teste dele: bote, barco com rede, roupas e acessórios.
