# Wild Waters

**[🎣 Jogar no navegador](https://wild-waters-roan.vercel.app)** · [Como jogar](COMO-JOGAR.md)

![Pescador no píer com um tucunaré recém-fisgado, num lago cercado de montanhas](production/qa/evidence/2026-12-13-peixe-tucunare-jogo.png)

Um jogo de pesca casual em 3D, feito pra desacelerar. Escolha um lugar na beira do lago, lance a linha, espere a fisgada e veja o que vem no anzol. Sem energia, sem fome, sem tempo limite.

## O que tem

- Pesca com arremesso carregado, fisgada e minigame de recolhimento
- Peixes diferentes por região e iscas pra trocar na hora
- Mercado na vila pra vender o que pescou e comprar iscas, varas e melhorias
- Ciclo de dia e noite (um dia dura 24 minutos) e clima
- Mapa com regiões pra descobrir
- Acampamento que você mesmo monta: barraca, fogueira e marshmallow
- Progresso salvo no navegador

## Controles

| Tecla | Ação |
|---|---|
| `W` `A` `S` `D` | Andar |
| `Shift` / `Espaço` | Correr / pular |
| Clique | Lançar e recolher a linha |
| `E` | Interagir |
| `Q` / `1`–`9` | Trocar isca / itens |
| `M` | Mapa |
| `B` / `Z` | Acampar / dormir |
| `Esc` | Menu |

## Rodar localmente

Precisa do Node.js 22.12 ou mais novo e de um navegador com WebGL2.

```bash
git clone https://github.com/0xNicolinux/Wild-Waters.git
cd Wild-Waters
npm install
npm run dev
```

`npm test` roda os testes e `npm run build` gera a versão de produção.

## Feito com

JavaScript, [Three.js](https://threejs.org), WebGL2, Vite, Vitest e Playwright. Desenvolvido com ajuda de IA.

## Créditos e licença

Sons: [Lumina SFX](public/assets/sfx/LICENSE.txt). Animações: Universal Animation Library, de Quaternius (CC0).

Veja [LICENSE](LICENSE).
