# Wild Waters | Auditoria técnica e artística

## Primeira entrega implementada

- A luta usa passos de 1/120 s, recebe mudanças do botão com marca temporal e usa uma sequência aleatória separada dos efeitos ambientais. Execute `node tools/audit.mjs` para repetir o ensaio. As divergências caíram de 11 para zero nos 1.300 cenários. A simulação do restante do mundo continua com passo variável e limite de 100 ms.
- Os perfis baixo, médio e alto usam 8, 12 e 18 amostras máximas de reflexão e mapas de contato de 1024², 1536² e 2048². O alcance da reflexão é o mesmo. As três sombras compartilham a preparação da cena. Árvores e rochas compartilham geometria entre cor e sombra. Os dois perfis menores simplificam sombras de vegetação distante.
- Na comparação isolada da alteração de vegetação, o contador do Three.js indicou 12,58 milhões e depois 9,41 milhões de triângulos em um quadro. As chamadas passaram de 740 para 743. São duas amostras da mesma vista inicial com fauna dinâmica, em Chromium com SwiftShader. Para repetir, inicie `npm run dev` e use `WW_SOFTWARE=1 node tools/shot.mjs 'nomenu&hour=10&weather=clear&quality=low' /tmp/ww.png 10 640 360`. A resolução interna foi 384×216. O contador soma todos os passes e não representa tempo de GPU.
- O carregamento dos dados do mundo começou em paralelo. O FBXLoader agora é carregado sob demanda. O pacote JS principal passou de 1.158,36 para 1.113,15 kB, ainda acima do limite de aviso do Vite.
- O HUD de pesca evita leituras forçadas de layout e atualizações redundantes. O minimapa acompanha o tamanho por ResizeObserver. A barra de atalhos se oculta durante a luta e os painéis se adaptam a janelas compactas.

## Diagnóstico original e plano de trabalho

Base fb2765f. Revisão de código, arquivos distribuídos, build e simulação em Node. Sem medição em GPU física ou avaliação visual ao vivo. As metas abaixo são propostas. Os custos de renderização precisam de perfilamento antes de justificar cortes.

## 1. Fazer a pesca responder da mesma forma em qualquer máquina

Em 11 de 1.300 cenários, o desfecho mudou entre 30, 60 e 120 FPS. Exemplo reproduzível com lambari e semente 78 — captura, fuga e fuga, respectivamente. Execute `node tools/audit.mjs`. São 13 espécies × 100 sementes, tamanho e peso intermediários, nível zero, sem bônus, botão pressionado por 200 ms a cada 500 ms, limite de 300 s, zero expirações. Essa entrada sintética serve para regressão. A frequência observada não estima quantos jogadores serão afetados.

Em src/game/fishing.js:259 cada quadro avança a luta uma vez. Em src/game/minigame.js:39–79 o passo altera a integração da barra, o instante em que o peixe muda de alvo e a cobertura usada para calcular progresso. Ao escolher um novo alvo, o temporizador também perde a fração de tempo que ultrapassou zero.

- **Primeira entrega, esforço médio.** Usar acumulador com passo de 1/120 s dentro da simulação, registrar o instante das mudanças de botão e consumir os eventos de cada passo em ordem. Parar ao resolver a luta. Preservar a sobra do temporizador e calibrar dificuldade novamente. Não multiplicar sons, baús ou recompensas.
- **Aceite.** Zero divergências no ensaio, incluindo o caso 78. Acrescentar testes com quadros irregulares, toque curto, pausa e retomada. Comparar duração e taxa de captura por espécie com jogadores antes de ajustar ganho e perda.
- **Leitura da luta.** Hoje o aviso de arrancada acompanha a troca de alvo e o alerta de perigo toma seu lugar (src/ui/fishingHud.js:126–132). Antecipar arrancadas com uma contração da silhueta e um som curto. Reservar o alerta para o risco de fuga. Manter um marcador de direção quando movimento reduzido estiver ativo. Testar se o jogador entende por que perdeu sem ler instruções externas.

## 2. Medir quadros reais e recuperar orçamento gráfico

**Instrumentação, esforço baixo.** Em src/main.js:611–614 o contador avança mesmo com a cena congelada nos painéis. tools/shot.mjs usa esse contador para estimar FPS. Separar callbacks e renderizações concluídas. Medir intervalos reais antes do limite de 100 ms aplicado à simulação. Registrar também qualidade efetiva, resolução, chamadas de desenho e triângulos somados em todos os passes. Usar temporização de GPU quando disponível.

Comparar três execuções de 60 s após aquecimento, com resolução, câmera, horário, clima e preset fixos. Incluir píer ao meio-dia, travessia sob chuva, mercado e luta à noite. Registrar mediana, p95 e p99 em ms, máquina e navegador. Meta inicial de p95 abaixo de 16,7 ms na máquina de referência a 1080p e 33,3 ms no perfil econômico. Medir carregamento frio à parte. Congelar a autoqualidade durante comparações.

| Experimento | Evidência e mudança | Como decidir |
|---|---|---|
| Sombras, médio | src/render/pipeline.js:108–147 percorre a cena e troca materiais em cada um dos três passes diurnos. O mapa local fica em 2048² até no baixo. Testar 1024² no baixo e separar a seleção de objetos das trocas por passe. | Comparar CPU e GPU separadamente. Conferir contato nos pés, vara, margens e vegetação em movimento. Reduzir o mapa local para 1024² elimina 75% dos texels desse mapa. |
| Água, médio | src/render/water.js:169–182 busca a margem em até 18 passos com quatro leituras por passo antes do teste de colisão. Experimentar 8/12/18 por preset, recalculando distâncias para preservar alcance. | Medir com lago ocupando a tela. Conferir reflexos rasantes, popping de árvores e legibilidade da boia. Preservar ondulações próximas. |
| Estabilidade visual, baixo | Em src/render/water.js há smoothstep com limites decrescentes em espuma, respingos e copa. Reescrever, por exemplo, como 1.0 - smoothstep(0.02, 0.55, depth). | Comparar as mesmas margens em navegadores e GPUs diferentes, com vento e chuva. |
| Qualidade automática, médio | src/game/autoQuality.js só reduz o preset. src/data/quality.json combina resolução, MSAA, vegetação e sombras. | Testar primeiro ajustes graduais de resolução com limites diferentes para subir e descer. Verificar recuperação após tempestade e ausência de oscilações. |

## 3. Diminuir a espera até o primeiro controle

Os binários de terreno, ruído e vegetação somam **71.360.728 bytes** em disco. O JS principal gerado ocupa 1.158,36 kB, ou 353,17 kB com gzip. O build alerta sobre o tamanho do pacote. Medir bytes transferidos com cache frio e quente, descompressão e upload antes de escolher a otimização.

1. Em src/render/pipeline.js:64–73 iniciar em paralelo as leituras independentes de céu, ruído e terreno. src/render/terrain.js já paraleliza seus cinco mapas. Medir pico de memória e tempo até o primeiro controle.
2. Separar FBXLoader e o caminho de demonstração de animações em importação dinâmica (src/character/fisherman.js e src/main.js:187). Conferir o tamanho final e o modo de demonstração.
3. Se a rede dominar, prototipar terreno por blocos com nível de detalhe distante e bordas compartilhadas. Manter a altura da simulação consistente com colisão e margens. Esforço alto.
4. Evitar recarregar o jogo inteiro ao trocar personagem (src/main.js:344). Pré-carregar o novo corpo, religar esqueleto, mãos, vara e câmera, liberar recursos sem invalidar os compartilhados. Testar dez trocas com inventário preservado e memória estável.

## 4. Dar identidade aos personagens e peso aos movimentos

Os GLBs fisher3_m e fisher3_f contêm 58.678 e 60.914 triângulos, respectivamente. Cada arquivo tem 11 primitivas e 11 imagens. São totais de arquivo, incluindo peças que podem ficar ocultas. Medir o que chega à tela antes de simplificar.

- **Comerciante, médio.** src/main.js:249–256 escolhe o outro corpo disponível e :674–678 mantém a animação ociosa nas proximidades. Dar identidade própria com avental, bolso de troco, silhueta de cabelo e paleta estáveis. Ao se aproximar, orientar primeiro os olhos e depois o tronco. Após uma venda, animar a entrega e retornar ao trabalho. Usar intervalo entre saudações.
- **Materiais, médio.** src/character/painted.js:180–203 já diferencia superfícies. Criar amostras sob sol, contraluz e chuva. Usar máscara de umidade na barra da roupa e botas, brilho mais amplo no tecido e detalhe fino de trama só em close. Testar compressão KTX2 nas texturas de cor, verificando recorte de cabelo e tempo de transcodificação. Preservar a pintura estilizada.
- **Modelagem, médio a alto.** Criar uma versão distante do comerciante com mãos, rosto e acessórios simplificados. Escolher a transição por tamanho projetado com histerese. Para o jogador priorizar deformação de ombros, punhos e cotovelos durante a fisgada. Inspecionar ambos os corpos em oito ângulos antes de alterar pesos.
- **Movimento, médio.** O animador já usa IK de pés e braços, molas e poses de pesca. Em src/main.js:700–716 a pose precede a atualização da pesca. Instrumentar o quadro de soltura, saída da linha e som. Sincronizar com um evento único preservando a posição da ponta da vara. Medir deslizamento do pé de apoio em rampa e distância mão–cabo ao remar. Ampliar tools/playshots.mjs, que hoje termina após parar de correr, com arremesso, fisgada, embarque, nado e transições de acampamento.

## 5. Tornar a IA observável

- **Cardumes, médio.** src/game/schools.js:64–85 já modela susto e aproximação. src/game/fishing.js:171–216 consulta o cardume em momentos diferentes para tempo de espera e espécie. Registrar qual grupo investigou a isca. Se ele fugir, interromper sua aproximação visual e reavaliar o bônus. Testar barco passando entre lançamento e mordida, isca incompatível e mudança de horário.
- **Fauna, médio.** Em src/game/fauna.js e src/main.js:665–673 experimentar intensidade de ameaça por velocidade e distância. Fazer patos virarem a cabeça, depois se afastarem e só então fugirem. Variar a reação individual com sementes fixas. Medir tempo de retorno e checar se animais ficam presos na margem.
- **Coerência.** Validar uma sequência completa em que o jogador assusta um grupo, espera em silêncio, percebe seu retorno e consegue pescar. Essa cena reúne IA, som, água e animação em um teste jogável.

## 6. HUD, menu e painéis

- **Menu e mercado, baixo a médio.** src/ui/style.css:6 escala a arte pela menor dimensão relativa. A regra de 14 unidades resulta em 10 px a 960×540 na escala padrão. O mercado mantém duas colunas e altura mínima de 340 px (:246–258). Definir piso tipográfico, empilhar colunas quando necessário e garantir rolagem até a ação final. Testar 960×540, 1280×720 e 1920×1080 com escala ampliada, teclado e controle. Conferir foco ao abrir, fechar e voltar de cada painel.
- **HUD, baixo.** Durante a luta reduzir destaque de moedas, região e atalhos. Manter visíveis perigo, progresso e recompensa. Adaptar ícones ao último dispositivo usado. Verificar contraste contra reflexo do sol e floresta escura.
- **Custo do DOM, baixo.** src/ui/minimap.js:64–70 já reutiliza a pintura, mas lê dimensões antes de verificar mudanças. Testar ResizeObserver. Em src/ui/fishingHud.js:119–132 atualizar cores e peso só ao mudar de peixe e substituir a leitura forçada de offsetWidth por reinício de animação sem leitura de layout. Confirmar pelo perfil de layout durante arrancadas.

## Ordem recomendada

1. Corrigir medição, estabilizar a luta e automatizar capturas. Rodar npm test e npm run build a cada entrega.
2. Medir água, sombras e carregamento isoladamente. Incorporar apenas ganhos reproduzíveis sem regressão visual relevante.
3. Produzir uma cena de referência do píer ao mercado com a nova leitura da luta, comportamento dos cardumes, materiais e gestos. Comparar gravações e observar jogadores sem orientá-los.
4. Expandir a direção aprovada para outros ambientes. Condicionar mudanças caras de terreno e modelos aos resultados da medição.
