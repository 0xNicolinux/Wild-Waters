# Estúdio de animação do Wild Waters

O servidor de desenvolvimento do jogo também serve o estúdio. Use `npm run dev -- --host 127.0.0.1 --port 5187` quando ele estiver desligado.

- [Jogo ao amanhecer](http://127.0.0.1:5187/?nomenu&hour=6.5&weather=clear)
- [Comerciante com iluminação do lago](http://127.0.0.1:5187/?char&keeper&gait=0&hour=10&weather=clear&camh=1.43&lookh=1.38&dist=0.85&orbit=24)
- [Passada do pescador](http://127.0.0.1:5187/estudio.html#m/walk)
- [Corrida da pescadora](http://127.0.0.1:5187/estudio.html#f/run)
- [Truta com esqueleto do Blender](http://127.0.0.1:5187/estudio.html#rig/swim)
- [Truta com animação do jogo](http://127.0.0.1:5187/estudio.html#truta/swim)

O estúdio usa iluminação neutra. Arraste para girar, use a roda para aproximar e escolha **Perfil** para observar os pés. Cada toque em **+1 quadro** avança 1/60 de segundo. O controle de velocidade altera a reprodução no estúdio. As 13 espécies usam o mesmo movimento de vértices do peixe fisgado. A opção **Truta · Blender** usa um clipe independente com 14 ossos e permite inspecionar o esqueleto.

## Blender

Os arquivos locais em `work/` ficam fora do Git. Preserve uma cópia das edições manuais antes de gerar os modelos novamente. As cenas são independentes do navegador. Para ver alterações de um arquivo Blender no estúdio, exporte o GLB correspondente e recarregue o modelo.

- `work/truta.blend` contém o ciclo de nado em 30 quadros por segundo. Use Espaço na linha do tempo. Para reconstruir a partir das texturas e da malha do jogo, rode `node tools/fish/truta.mjs` e depois o comando no início de `tools/fish/truta.py`. O GLB de referência fica em `public/assets/truta_preview.glb`.
- `work/market_keeper_v2.blend` contém o corpo MPFB de referência e a aba ajustada. O script `tools/character/blender/market_hat.py` exporta apenas o chapéu, em coordenadas locais da cabeça, antes de posicioná-lo na cena. O jogo prende a peça ao osso da cabeça e preserva as animações do personagem.

Para verificar o estúdio com o servidor local ativo, rode `WW_ORIGIN=http://127.0.0.1:5187 node tools/check-studio.mjs`. O teste abre todas as opções, troca movimentos, pausa, avança e captura detalhes da comerciante e da truta.
