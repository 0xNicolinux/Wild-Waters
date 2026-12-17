# Wild Waters · Continuação do desenvolvimento

Atualizado em 15/12/2026. Base Git no momento da passagem de trabalho `fb2765f`. O usuário fala português brasileiro, quer acompanhar o resultado ao vivo e considera a animação humana rígida. **A próxima entrega é uma comparação visual da locomoção e da pesca nos dois corpos.** A meta “100x melhor” expressa ambição de qualidade. Só apresente ganhos numéricos medidos.

## Ao assumir o projeto

1. Rode `git status --short`, `git diff --stat` e `git diff --check`. O trabalho da sessão anterior já está commitado (`4d76e30`, `6b9fd0c`); só `refencias design/` está sem commit. Preserve o trabalho local. A pasta `refencias design/` já existia e pertence ao usuário. Revise os arquivos individualmente antes de preparar um commit.
2. Leia [brief do jogo](design/game-brief.md), [configuração do projeto](project.yaml), [regras do código](src/CLAUDE.md), [referência Web](docs/engine-reference/web/VERSION.md) e [Three.js local](docs/engine-reference/web/threejs.md). O projeto usa JavaScript ES modules, Three.js 0.187.0, WebGL2, Vite, Vitest e Playwright. Consulte o código instalado em `node_modules/three` para resolver diferenças de versão.
3. Abra o [guia do estúdio](docs/estudio.md) e a [auditoria original](docs/auditoria-jogo.md). Parte da auditoria já foi implementada. O resumo abaixo registra o estado mais recente. `design/art-bible.md` não existe; a referência visual é `refencias design/design.md`.
4. O usuário autorizou trabalho paralelo. Se usar agentes, separe os arquivos sob responsabilidade de cada um. Deixe uma única pessoa integrar `src/main.js`, revisar os diffs e testar o conjunto. Preserve o visual pintado e os controles atuais. Mantenha parâmetros ajustáveis em `src/data/`.

## Rodar e mostrar ao usuário

O servidor estava ativo em 127.0.0.1 na porta 5187. Se já responder, reutilize-o. Para iniciar em outro momento, execute na raiz do projeto o comando abaixo. Em um checkout novo, instale primeiro as dependências com `npm ci`.

```sh
npm run dev -- --host 127.0.0.1 --port 5187 --strictPort
```

- [Jogo ao amanhecer](http://127.0.0.1:5187/?nomenu&hour=6.5&weather=clear) e [lago sob tempestade](http://127.0.0.1:5187/?nomenu&hour=16&weather=storm&quality=medium).
- [Caminhada](http://127.0.0.1:5187/estudio.html#m/walk), [corrida](http://127.0.0.1:5187/estudio.html#f/run) e [comerciante](http://127.0.0.1:5187/estudio.html#keeper/idle). Compare de perfil, de frente e em três quartos. Use 0,2× e avanço de 1/60 s.
- [Truta do Blender](http://127.0.0.1:5187/estudio.html#rig/swim) e [truta procedural](http://127.0.0.1:5187/estudio.html#truta/swim). A primeira tem esqueleto. A segunda usa o shader de movimento do jogo.
- O estúdio é uma entrada de desenvolvimento em `estudio.html` e `tools/studio.js`, com luz neutra e 17 opções. O build normal usa `index.html`. Confirme também a aparência no lago. Alterações de código podem recarregar a página. Salvar um .blend por si só não atualiza o navegador.

## O que já funciona

| Área | Entrega e pontos de entrada |
|---|---|
| Pesca | `src/game/minigame.js` usa passo de 1/120 s, acumula frações e encerra no primeiro resultado. `input.js` registra os instantes dos cliques. `fishing.js` e `main.js` separam a aleatoriedade da luta. O restante do mundo ainda tem passo variável limitado a 100 ms. |
| Renderização | `src/render/pipeline.js` paraleliza carregamento, prepara uma vez os materiais das três sombras e conta quadros completos em `P.renderedFrames`. `renderer.info` soma os passes. `veg.js` compartilha geometria e simplifica sombras distantes em baixo e médio. FBXLoader é carregado sob demanda. |
| Água e atmosfera | `water.js` usa 8/12/18 passos máximos de reflexão mantendo alcance. Cáusticas finas no médio e alto, espuma conforme vento e perturbação. `air.js`, `sky.js` e `timeOfDay.js` adicionam neblina matinal e cores distintas ao amanhecer e entardecer. `post.js` evita dois passes de reflexos da lente quando o efeito está desligado. Já existem bloom, ACES, vinheta e ajuste de cor. |
| Personagens | `motion.js`, `animator.js` e `animation.json` ajustam apoio, quadril, balanço de braços e transições. A última correção libera os punhos quando estão livres. `fisherman.js` e `painted.js` tratam umidade e secagem da roupa. `keeper.js` usa corpo feminino fixo, chapéu próprio e orientação para o cliente. |
| Peixes e IA | `src/game/schools.js` e `src/data/schools.json` dão hesitação, fuga da ameaça mais próxima e recuperação por comportamento. `fishing.js` retira o bônus da espera restante quando o cardume se afasta. `src/render/fishMesh.js`, `schools.js` e `tackle.js` animam cauda, nadadeiras, inclinação e peixe suspenso. Cardumes continuam instanciados. |
| Interface | `src/ui/fishingHud.js`, `minimap.js` e `style.css` reduzem escritas no DOM e leituras de layout, usam ResizeObserver, ocultam atalhos durante a luta e adaptam painéis compactos. A renovação geral do menu e do diário continua pendente. |

## Prioridade 1 · Resolver a rigidez humana

**Diagnóstico confirmado.** Cada `public/assets/fisher3_m.glb` e `fisher3_f.glb` tem 56 juntas únicas, sendo 52 ossos e quatro encaixes. Há três segmentos de coluna, clavículas, pescoço, cabeça, mãos, dedos e bases dos dedos dos pés. O número de ossos sozinho não demonstra a causa da rigidez. Os testes de apoio em chão plano tampouco avaliam a expressão do movimento.

1. **Referência gravada em 15/12/2026** em `production/qa/evidence/2026-12-15-motion-ref/` (README com achados). Inclui folhas de contato, vídeos 1× e 0,2× e medidas. Os scripts ficam em `tools/motion-ref/`. Para comparar depois de cada correção, rode os três scripts com um rótulo novo. **Primeira correção feita (apoio dos pés):** em rampa, nas curvas e no impulso o pé apoiado fica parado. O resultado está no README da pasta, e os testes ficam em `tests/unit/player/foot_lock.test.js`. Abertos: impacto da corrida, coluna e pescoço absorvendo o balanço, cotovelos, reação do tronco e passo de giro no 180°. **Grave uma referência antes de alterar.** Registre os dois corpos parando, partindo, andando, correndo, virando 90° e 180°, subindo uma rampa e alternando mãos livres e vara. Inclua carga, lançamento, fisgada e recolhimento. O estúdio agora reproduz [arremesso e pesca](http://127.0.0.1:5187/estudio.html#m/cast) em um ciclo de 8 s com o animador real e uma vara simplificada. Confira também a vara, a linha e o molinete no lago. `tools/playshots.mjs` hoje termina após a corrida, mesmo que o comentário mencione arremesso. Confira a porta usada pelos scripts antigos.
2. **Localize quem controla cada osso.** Siga `holdPose` em `src/main.js`, `Animator.update`, `_captured`, `_legs`, `_rod`, `_grip`, `_oars` e `Fisherman.update`. Procure rotações regravadas no mesmo quadro. O estúdio e o jogo diferem na pose inicial dos dedos. Verifique especialmente a troca entre vara, peixe, balde, mãos livres e remos. O último ajuste dos punhos passou em teste unitário e ainda pede avaliação visual.
3. **Corrija o movimento antes de mudar a malha.** Observe se o pé plantado desliza em coordenadas do mundo, registre altura do quadril e distância entre mão e cabo. Trabalhe transferência de peso, rotação oposta de tórax e pelve, atraso de cotovelos e punhos, olhar antecipando curvas e transição de parada. Evite aplicar balanço sobre uma mão presa à vara. Compare em 30, 60 e 120 FPS e em terreno irregular.
4. **No Blender**, examine pesos no ombro, axila, cotovelo, antebraço e punho em poses extremas. Se a malha perder volume ou torcer demais, experimente ossos auxiliares de torção em uma cópia. Preserve hierarquia, nomes Mixamo, encaixes, materiais e pesos normalizados. Atualize o código que dirige os ossos novos. Teste ambos os corpos antes de substituir recursos usados pelo jogo.
5. **Se usar clipes**, crie ações originais com contato e recuperação, exporte uma variante GLB e valide na pose de referência. `zeroRestRotations` converte o repouso em A para o T esperado pela animação procedural. Confira matrizes inversas, orientação e escala. Defina quem dirige cada articulação entre mixer e IK. O modo de demonstração FBX não injeta clipes na locomoção normal.
6. **Concluir quando** o usuário puder comparar antes e depois em velocidade normal e lenta, o apoio se mantiver em curvas e rampas, os braços não atravessarem o tronco e as mãos permanecerem no equipamento. Anexe gravações e medidas com cenário e velocidade. Os testes-base ficam em `tests/unit/player/`.

## Blender, MCP e arquivos editáveis

- Foram encontrados Blender 5.2.5 LTS, MPFB e o pacote MakeHuman instalado. O projeto já inclui [configuração MCP](.mcp.json) com `uvx mcp-for-blender@2.5.2`, modo seguro ativo e telemetria desligada. O servidor também foi cadastrado no Codex do usuário. Para Claude Code, confira o servidor do projeto em `/mcp`.
- Na janela desejada do Blender, use a área 3D, tecla N, aba **MCP for Blender**, porta local 9876, **Connect to MCP server**. Se houver outra janela conectada, desconecte aquela antes de alternar. Comece com `get_scene_info`. A última consulta via cliente MCP local retornou `fisher_f.rig` e `market_hat`. Identifique a cena novamente antes de editar. Preserve alterações manuais e não execute uma limpeza geral na cena aberta.
- A pasta `work/` é ignorada pelo Git. Faça cópia dos .blend editados antes de regenerar. `work/market_keeper_v2.blend` tem a aba corrigida. A primeira janela aberta usava `work/market_keeper.blend`. O script `tools/character/blender/market_hat.py` gera o acessório `public/assets/market_hat.glb` sobre o modelo feminino existente. O construtor antigo `fisher_mpfb.py` tem caminho local absoluto e limpa objetos. Use uma sessão separada para reconstrução.
- `work/truta.blend` contém o ciclo Swim de 1 s, 30 FPS e 14 ossos animados. `public/assets/truta_preview.glb` é uma referência do estúdio. Para reconstruir, rode os comandos abaixo na raiz. Em algumas execuções locais, Blender salvou o arquivo e travou ao encerrar. Confira o log, reabra a saída e valide o clipe antes de considerar a geração concluída.

```sh
node tools/fish/truta.mjs
timeout 60 blender -b --factory-startup -noaudio --python-exit-code 1 -P tools/fish/truta.py
timeout 60 blender -b --factory-startup -noaudio --python-exit-code 1 -P tools/character/blender/market_hat.py
```

## Próximas entregas após a locomoção

1. **Pesca e peixes.** Sincronize flexão da vara, ponta da linha, mãos, som e soltura. Compare a truta articulada com o shader no estúdio. Teste o GLB primeiro na apresentação de captura, carregado sob demanda. Mantenha os cardumes distantes instanciados. Valide transição do ciclo, fixação das nadadeiras e custo antes de replicar nas outras espécies.
2. **Mundo vivo.** Calibre susto e retorno dos cardumes em um teste com barco, isca e espera. Prototipe reações graduais em `src/game/fauna.js`, gestos do comerciante após a venda e rotinas com intervalos. Para vegetação e terreno, teste interação da grama, mistura de margens, musgo e partículas por distância.
3. **Gráficos.** Compare manhã, meio-dia, tempestade e noite em câmera fixa. Investigue serrilhado, reflexos de personagens próximos, sombras de contato e raios solares. Experimente um efeito por vez. Reserve profundidade de campo para cenas em que a boia e o HUD continuem legíveis. Compare o custo de SSAO, LUT e antialiasing com o pipeline atual antes de adotar outra biblioteca. A lista de efeitos sugerida pelo usuário serve como repertório.
4. **Experiência de jogo.** Melhorar hierarquia do menu, inventário, mercado, mapa e diário. No minigame, antecipar arrancadas e diferenciar perigo de recompensa. Testar teclado, mouse, controle, movimento reduzido e tamanhos de 960×540 a 1920×1080 com escala ampliada. Revalidar progressão e taxa de captura após mudanças de dificuldade.
5. **Desempenho.** Medir em GPU física. Comparar 3 sessões de 60 s após aquecimento por cenário e perfil fixo. Registrar resolução interna, CPU, GPU, navegador, p50/p95/p99 de tempo de quadro, chamadas, triângulos e memória. Separar carga fria e quente. Avaliar KTX2, LOD de NPCs, terreno por blocos e recuperação gradual da qualidade automática. Hoje o modo automático apenas reduz qualidade. O Vite ainda avisa sobre o tamanho do pacote principal.

## Validação e evidências

```sh
npm test
node tools/audit.mjs
npm run build
git diff --check
WW_ORIGIN=http://127.0.0.1:5187 node tools/check-studio.mjs
WW_ORIGIN=http://127.0.0.1:5187 node tools/shot.mjs 'nomenu&hour=6.5&pause&weather=clear&quality=medium' /tmp/ww-dawn.png 90 1280 720
```

- Última execução após o ajuste das mãos e dos pés na pesca teve **235 testes aprovados** e build concluído. A sequência de pesca foi conferida no Chromium nos dois corpos. O teste em `tests/unit/player/fishing_motion.test.js` usa os dois esqueletos GLB e verifica contato das mãos e apoio dos pés durante a espera em terreno plano. Ainda falta avaliar rampas e transições no lago. Antes dessa correção, as 17 opções do estúdio foram exercitadas no Chromium e a cena do amanhecer foi capturada no baixo com SwiftShader. Rode novamente após alterações. Para renderização por software, prefixe o comando de captura com `WW_SOFTWARE=1`.
- O ensaio sintético do minigame caiu de 11 divergências para zero em 1.300 casos a 30/60/120 FPS. Verifique também zero expirações na saída. O ensaio não estima taxa de vitória humana.
- O teste isolado de sombras da vegetação passou de 12,58 para 9,41 milhões de triângulos, com 740 e 743 chamadas em duas amostras. A medição usou resolução interna 384×216 com fauna dinâmica. Não há ganho de FPS confirmado em GPU física. `window.__ww.frames` conta callbacks, enquanto `window.__ww.P.renderedFrames` conta quadros completos. O script de captura mede intervalos do navegador, não tempo de GPU.
- Ao terminar cada etapa, atualize este arquivo com evidências, problemas abertos e caminhos dos arquivos novos. Informe ao usuário como ver a cena alterada e quais pontos ainda precisam de apreciação visual.

## Onde estudar para implementar

| Tarefa | Referência e aplicação |
|---|---|
| Pesos e deformações | [Blender · Skinning](https://docs.blender.org/manual/en/latest/animation/armatures/skinning/index.html) para grupos de vértices e ligação da malha ao esqueleto. Compare com os modelos MPFB reais. |
| Exportar ações | [Blender · glTF 2.0](https://docs.blender.org/manual/en/latest/addons/import_export/scene_gltf2.html) para conferir eixos, materiais, animações e opções de exportação. |
| Misturar animações | [Three.js · Animation System](https://threejs.org/manual/en/animation-system.html), [código do Three.js](https://github.com/mrdoob/three.js) e [guia Mixamo local](docs/mixamo-guide.md). O [histórico da modelagem](docs/architecture/character-pipeline.md) descreve também uma geração antiga por SDF. |
| Editar a cena ao vivo | [MCP for Blender](https://github.com/ahujasid/mcp-for-blender) para conexão e ferramentas. Compare com a versão instalada e o modo seguro da configuração local. |
| Simulação | [Fix Your Timestep!](https://gafferongames.com/post/fix_your_timestep/) para acumulador, variação de quadros e limites de atualização. Reproduza os casos de `tests/unit/fishing/minigame.test.js`. |
| Medição e pós-processamento | [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) para estatísticas e alvos de renderização. [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing) como referência para comparar efeitos com `src/render/post.js`. |
| Organização | [Claude Code Game Studios](https://github.com/Donchitos/Claude-Code-Game-Studios) e [catálogo de habilidades de desenvolvimento de jogos](https://github.com/gamedev-skills/awesome-gamedev-agent-skills). Priorize os arquivos locais e as versões fixadas pelo projeto. |

## Integração dos modelos estilizados · 17/12/2026

O pescador padrão usa `src/character/styled.js` para ligar os modelos de `src/models/` aos estados do jogo. Use `?legacy` para comparar com o visual anterior. A pescadora e o comerciante continuam no fluxo GLB. Os módulos `src/render/fauna.js` e `src/render/schools.js` usam os mesmos modelos articulados em todas as distâncias.

Validação em 250 testes, build de produção, auditoria de replays e verificações de contato em `tests/models/`. A inspeção no Chromium usou WebGL por software. Ainda falta medir o custo em GPU real em locais com vários veículos e animais próximos.

### Verificação local da main em 17/12/2026

A cena recebe apenas o corpo escolhido. A passada estilizada usa distância após colisões, escala e duração do apoio. A suíte passou em 262 testes e o build concluiu. Ver tests/unit/player/styled.test.js e tests/unit/player/player.test.js. A captura do lago mostra o estado inicial. A alternância durante o percurso ainda requer inspeção visual.

O pescador estilizado usa 1 m/s e 3,25 m/s (src/data/styled.json). A fauna e os cardumes usam instâncias dos modelos de src/models em todas as distâncias via src/render/animalBatch.js. Foram removidos os modelos simplificados e os limites de detalhe. A animação da superfície dos peixes é compartilhada por espécie. Testes de distância e de tamanho dos grupos em tests/unit/fauna/detail.test.js e tests/unit/render/fishStroke.test.js. Passaram 265 testes, build e verificação de 13.320 amostras das botas. Captura com SwiftShader em /tmp/ww-after.png, 1.644 chamadas em uma amostra. Medir desempenho em GPU física.

### Cervo, custo da fauna e casas · 17/12/2026

O cervo procura saída lateral em margens bloqueadas e usa o ciclo de galope de src/models/land.js. O ensaio em tests/unit/fauna/deer.test.js mede o contato do casco em terreno plano. A fauna agrupa partes repetidas por geometria e material, compartilha a deformação dos pequenos peixes e mantém uma grade fixa por espécie nos cardumes. Em três execuções de node tools/animal-cost.mjs com 43 animais e 24 peixes, a mediana das medianas de CPU foi de 15,32 para 1,10 ms. A estimativa para quatro passes foi de 1.242 para 467 chamadas e 3.683.600 para 1.192.432 triângulos. O ensaio não usa GPU e mantém todos os animais visíveis. O Chromium com SwiftShader completou a cena inicial. Ainda falta medir FPS em GPU física.

As quatro casas e a cabana usam src/render/cottage.js e src/data/landmarks.json. O mapa empacotado src/assets/cottages.webp é gerado por tools/house-textures.sh a partir de roof_tiles_02, stones_wall_02 e wood_planks_12 de FreeStylized na pasta local Pirates-assets-extra. Os canais contêm o relevo visual das telhas, da alvenaria e da madeira. Não incluir os mapas originais. Ver tests/unit/render/cottage.test.js. Validação de 275 testes, build, tests/models/verifyFeet.mjs e tests/models/verifyFauna.mjs.

### Vila e mercado · 17/12/2026

A partida usa apenas styledPlayer em src/main.js, inclusive na abertura. A preferência antiga de gênero é ignorada. Os modelos antigos de personagem permanecem para ferramentas de depuração. Sol usa src/models/merchant.js e src/data/shop.json. A estrutura de src/render/market.js agrupa as peças em duas malhas.

Os cinco moradores usam src/data/villagers.json, src/game/village.js, src/ui/conversation.js e src/assets/villagers.webp. E inicia a conversa, 1 e 2 ou clique escolhem assuntos, E ou Esc sai. As visitas duram pela sessão. O comportamento de alerta e fuga dos animais está em src/game/fauna.js e src/data/fauna.json.

Validação local com 286 testes e npm run build. Ver tests/unit/village/village.test.js para trajetos, diálogos e balcão. Chromium com renderização por software abriu a cena. Os atalhos foram testados com DOM simulado, sem interação manual no navegador.

### Interface do lago · 17/12/2026

O menu em src/ui/menu.js deixa o píer visível, centraliza a pausa e filtra o diário por descoberta. Tab percorre os controles e as setas laterais alteram opções e abas. O relógio e os símbolos do clima em src/ui/hud.js usam o tempo do mundo. src/ui/map.js mostra regiões conhecidas. src/ui/hotbar.js informa ocupação e falhas de transferência dentro do balde. A paleta e as adaptações de tamanho estão em src/ui/style.css.

Validação local com 288 testes, npm run build e captura em Chromium com SwiftShader a 640 × 360 em ../wild-waters-hud.png. tests/unit/ui/menu.test.js usa DOM simulado. Ainda falta conferir visualmente o menu no navegador e experimentar com controle físico.

### Auditoria curta · 17/12/2026

src/ui/hotbar.js compara referências e quantidades de isca sem serializar os itens. src/main.js reutiliza a lista de veículos e evita reescrever avisos iguais. src/game/fauna.js consulta a altura uma vez por garça em _stand e elimina arrays temporários de _floor. Ver tests/unit/ui/hotbar.test.js e tests/unit/fauna/fauna.test.js. Passaram 290 testes, build e git diff --check. Sem medição de FPS nesta rodada.

### Lenda do Vira-Ilha · 17/12/2026

src/data/villagers.json reúne relatos independentes da captura e soltura de um Dourado-da-Lua gigante por Nícolas. Vira-Ilha é o apelido do exemplar na tradição oral. As teclas 1 a 4 escolhem assuntos. A quarta resposta de cada morador usa o recorde já salvo em progress.records. Sem novas espécies, missões ou alterações de save. Ver src/ui/conversation.js e tests/unit/village/village.test.js.
