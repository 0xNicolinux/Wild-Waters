# Guia: animações do Mixamo (grátis)

Há dois caminhos. Os dois funcionam no jogo, porque ele transfere qualquer clipe do Mixamo para o
esqueleto do personagem (retarget em `src/character/fisherman.js`).

- **A. Melhor resultado: enviar o nosso personagem.** O Mixamo ajusta o movimento às proporções dele
  (jaqueta larga, mãos grandes). Você vê o movimento no próprio pescador e regula o *Arm-Space* para os
  braços não atravessarem a jaqueta.
- **B. Mais rápido: usar o boneco padrão do Mixamo (Y Bot).** Não envia nada. As proporções são outras,
  então os braços podem raspar no corpo.

## A. Enviar o personagem (uma vez por corpo)
1. Gere os arquivos: `.venv/bin/python -I tools/character/build.py`. Ele cria
   `exports/mixamo/fisher_m.zip` (pescador) e `exports/mixamo/fisher_f.zip` (pescadora). Cada ZIP tem um OBJ
   em T-pose, em centímetros, centrado na origem, com cores por material e só com a roupa padrão.
2. Entre em https://www.mixamo.com com sua conta Adobe gratuita.
3. Clique em **Upload Character** e arraste o ZIP (não o OBJ solto).
4. No **Auto-Rigger**, posicione os marcadores na vista de frente:
   - **Chin (queixo):** na base do rosto, onde a barba encontra o pescoço. Na pescadora, logo abaixo da boca.
   - **Wrists (pulsos):** na junção da mão com o antebraço, logo depois do punho da manga.
   - **Elbows (cotovelos):** no meio do braço, sobre a manga.
   - **Knees (joelhos):** um pouco acima do cano da bota.
   - **Groin (virilha):** entre as pernas, logo abaixo do cinto.
   - **Symmetry:** ligado. **Skeleton LOD:** *Standard Skeleton (65)*, que inclui os dedos.
5. Clique em **Next** e confira a prévia. Se algo ficar estranho (braço dobrando no lugar errado), volte e
   ajuste o marcador. Depois clique em **Next** de novo.
6. Escolha as animações (lista abaixo). Para cada uma:
   - marque **In Place** quando existir;
   - ajuste **Character Arm-Space** até as mãos não entrarem na jaqueta (no pescador, por volta de 55–70);
   - clique em **Download** com: Format **FBX Binary (.fbx)**, Skin **Without Skin**, **30** fps,
     Keyframe Reduction **none**.
7. Salve com o nome curto da lista na pasta do corpo:
   - pescador: `public/assets/anim/m/idle.fbx`
   - pescadora: `public/assets/anim/f/idle.fbx`
8. Teste com `npx vite --port 5173` rodando:
   - `http://localhost:5173/?char&body=m&anim=idle`
   - `http://localhost:5173/?char&body=f&anim=idle`

## B. Usar o boneco padrão
Siga os passos 6 a 8 sem enviar nada, com o Y Bot selecionado, e salve em `public/assets/anim/idle.fbx`
(sem pasta de corpo). Esse arquivo vale para os dois corpos quando não houver um próprio.

## Primeira leva (sugestão)
| arquivo | busca no Mixamo |
|---|---|
| `idle.fbx` | "Breathing Idle" ou "Happy Idle" |
| `walk.fbx` | "Walking" (In Place) |
| `run.fbx` | "Running" (In Place) |
| `cast.fbx` | "Throw" / "Baseball Pitching" (base do arremesso da vara) |
| `reel.fbx` | "Fishing Idle" se existir; senão "Idle" (o molinete é animado no jogo) |
| `cheer.fbx` | "Victory" ou "Cheering" (peixe fisgado) |
| `sad.fbx` | "Disappointed" (peixe escapou) |
| `sit.fbx` | "Sitting Idle" (no barco) |

Se o upload falhar: confira se enviou o **ZIP** e não renomeou nada dentro dele. Se a prévia ficar cinza,
habilite o WebGL do navegador. Os arquivos de `public/assets/` e `exports/` não vão para o git (são
regeneráveis). Pela licença do Mixamo, as animações podem ser usadas em jogos, inclusive comerciais.
