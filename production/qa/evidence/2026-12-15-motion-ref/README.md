# Locomoção e pesca · antes e depois da correção dos pés (15/12/2026)

O "antes" foi gravado no commit `6b9fd0c`, antes de qualquer mudança no movimento. O "depois" vem após a correção do apoio dos pés: âncora no mundo, rolamento no calcanhar e na planta do pé, altura dos pés sem atraso e quadril só para pés apoiados.

## Arquivos

| Arquivo | O que mostra | Como refazer |
|---|---|---|
| `{antes,depois}-{m,f}-{idle,walk,run,cast}.jpg` | folhas de contato: perfil, frente e três quartos; passo fixo de 1/60 s | `node tools/motion-ref/capture.mjs <pasta> <rótulo>` |
| `{antes,depois}-{m,f}.mp4` | caminhada e corrida em 1× e 0,2×, ciclo de pesca completo, repouso | `node tools/motion-ref/video.mjs <pasta> <rótulo>` |
| `{antes,depois}-metrics.{md,json}` | medidas por cena, com o `Player` e o `Animator` do jogo em terreno sintético | `WW_OUT=<pasta> WW_LABEL=<rótulo> npx vitest run tools/motion-ref` |

Os scripts usam o servidor em `WW_ORIGIN` (padrão `http://127.0.0.1:5187`). O estúdio ganhou `window.__studio` e a vista de três quartos (45°). No "depois", o corpo do estúdio anda de verdade, e a câmera e a grade o acompanham. A grade passando sob as botas mostra se os pés deslizam. `depois-jogo-*.png` são capturas do jogo no lago (`tools/playshots.mjs`).

## Antes → depois (60 fps, terreno sintético)

O deslize é a velocidade mediana do ponto de apoio (calcanhar ou ponta do pé) enquanto ele fica a até 1,2 cm do chão. A primeira medição da descida estava errada: o terreno sintético ficava abaixo do lago, e o Player entrava na água. O terreno foi corrigido antes desta tabela.

| cena | deslize p50 (cm/s) | pé abaixo do chão (cm) | oscilação do quadril (cm) |
|---|---|---|---|
| m · parado | 0 → **0** | 0 → **0** | 0 → **0** |
| m · partida | 8.1 → **0** | 0.1 → **0** | 10.3 → **10.3** |
| m · caminhada | 7.3 → **0** | 0.1 → **0** | 7.9 → **7.9** |
| m · parada | 0 → **0** | 0.1 → **0** | 10.3 → **10.3** |
| m · corrida | 15.1 → **0** | 0.1 → **0** | 2.3 → **2.3** |
| m · parada da corrida | 0 → **0** | 0.1 → **0** | 9.9 → **9.9** |
| m · curva 90° | 17.3 → **0** | 0.1 → **0** | 8.7 → **8.7** |
| m · curva 180° | 17.3 → **0** | 0.1 → **0** | 9.1 → **9.1** |
| m · curva 90° correndo | 60.4 → **0** | 0.1 → **0** | 2.8 → **2.8** |
| m · subida 15° | 81.3 → **6.9** | 2.1 → **1.4** | 13.1 → **12** |
| m · descida 15° | 0 → **6.2** | 3.4 → **0** | 15.4 → **9.6** |
| m · rampa lateral 15° | 8.8 → **6.3** | 0.3 → **0.5** | 9 → **8.7** |
| m · caminhada com vara | 7 → **0** | 0.1 → **0** | 7.9 → **7.9** |
| m · partida e parada com vara | 0 → **0** | 0.1 → **0** | 10.3 → **10.3** |
| m · pesca | 0 → **0** | 0.7 → **0.7** | 6.8 → **6.8** |
| f · parado | 0 → **0** | 0.5 → **0.5** | 0 → **0** |
| f · partida | 9 → **0** | 0.5 → **0.5** | 9 → **9** |
| f · caminhada | 8.3 → **0** | 0.5 → **0.5** | 6.3 → **6.3** |
| f · parada | 0 → **0** | 0.5 → **0.5** | 8.7 → **8.7** |
| f · corrida | 17.4 → **0** | 0.5 → **0.5** | 1.8 → **1.8** |
| f · parada da corrida | 0 → **0** | 0.5 → **0.5** | 7.9 → **7.9** |
| f · curva 90° | 20.2 → **0** | 0.5 → **0.5** | 6.7 → **6.7** |
| f · curva 180° | 16.6 → **0** | 0.5 → **0.5** | 6.9 → **6.9** |
| f · curva 90° correndo | 57.9 → **0** | 0.5 → **0.5** | 2.3 → **2.3** |
| f · subida 15° | 228.8 → **7.3** | 2.6 → **1.6** | 10.5 → **9.5** |
| f · descida 15° | 15.6 → **6.3** | 3.3 → **0.2** | 12.3 → **7.6** |
| f · rampa lateral 15° | 9.5 → **6.4** | 0.7 → **0.9** | 7.1 → **6.9** |
| f · caminhada com vara | 7.4 → **0** | 0.5 → **0.5** | 6.3 → **6.3** |
| f · partida e parada com vara | 0 → **0** | 0.5 → **0.5** | 9 → **9** |
| f · pesca | 0 → **0** | 1.1 → **1.1** | 6.8 → **6.8** |

O deslize total por segundo apoiado ainda fica entre 37 e 90 cm/s. A maior parte vem do pouso e da decolagem, quando o pé passa perto do chão em movimento. Os testes em `tests/unit/player/foot_lock.test.js` medem a planta do pé com tolerância de 2 mm e falham no código anterior.

## Causas encontradas e correções (`src/character/animator.js`, `src/data/animation.json` → `footIK`)

1. **Rampa:** a altura de cada pé passava por um filtro de cerca de 70 ms. Subindo, o pé em balanço batia no chão e raspava. Agora o pé segue o chão sem atraso, e só degraus são suavizados (`liftRate`, 4 m/s).
2. **Curvas:** o pé apoiado era posicionado no espaço do corpo e girava junto. Agora ele fica ancorado no mundo, inclusive na direção para onde aponta (`_hold`, `lockReach` 0,25 m, `lockTwist` 0,7 rad). Ao levantar, volta ao caminho do movimento (`lockRelease`). Passado o giro máximo, o pé gira sobre a planta.
3. **Impulso:** o pé rolava em torno do tornozelo, e a ponta escorregava para trás mesmo em linha reta. Agora o tornozelo gira sobre o calcanhar e depois sobre a planta, com a geometria real de cada corpo (`this.sole`).
4. **Quadril:** baixava também para alcançar o pé em balanço. Agora só considera pés apoiados (ou parados), desce rápido e sobe devagar (`rise`, 3/s).
5. **Estúdio e `?gait=`:** no estúdio o corpo anda de verdade. O modo `?gait=` (no lugar) envia `treadmill: true` e desliga a âncora.

## Achados que continuam abertos

- **Corrida:** o quadril sobe e desce só 2,3 · 1,8 cm, contra 8 · 6 cm na caminhada. Isso dá o aspecto de corrida deslizante.
- **Cabeça:** acompanha exatamente o quadril. Coluna e pescoço não absorvem o movimento.
- **Cotovelos na caminhada:** flexão de 13–26°.
- **Tronco:** o giro é igual em partida, curva e rampa. O corpo não reage à situação.
- **Curva de 180° quase parada:** o pé apoiado passa de 25 cm e é arrastado até levantar (até cerca de 13 cm). Falta um passo de giro no movimento.
- **Rampa:** restam cerca de 6 cm/s de deslize mediano. O rolamento do pé é calculado para chão plano, e a sola fica inclinada.
- **Com a vara na caminhada:** o braço direito balança 12°, contra 41° do esquerdo.

## Ainda falta

- A gravação ocorre no estúdio e em terreno sintético. Faltam curvas e rampas no lago real e a troca entre mãos livres, balde, peixe e remos.
- A detecção de contato não separa o rolamento do calcanhar de um deslize verdadeiro. O valor p95 inclui o instante da batida e do impulso. A mediana é mais confiável.
