// Every player-facing string of the menu and HUD (pt-BR), in one place for later localisation.
export const STR = {
  play: 'Jogar', resume: 'Continuar', settings: 'Configurações', credits: 'Créditos', quit: 'Sair', back: 'Voltar',
  tagline: 'O maior desafio em águas selvagens!',
  subtitle: 'CASUAL FISHING ADVENTURE',
  volume: 'Volume geral', ambientVolume: 'Som ambiente', fxVolume: 'Efeitos', sensitivity: 'Sensibilidade da câmera', uiScale: 'Tamanho da interface',
  quality: 'Gráficos', qualityNames: { auto: 'Automático', low: 'Baixo', medium: 'Médio', high: 'Alto' },
  goodbye: 'Até a próxima pescaria!', goodbyeNote: 'Você já pode fechar esta aba.',
  creditsLines: [
    'Wild Waters — um jogo de pesca tranquilo',
    'Direção de arte: ilustrações geradas no Gemini',
    'Motor: three.js (MIT)',
    'Fontes: Rye, Patrick Hand e Fredoka (OFL)',
    'Céu estrelado e Lua: ver public/sky/CREDITS.md',
  ],
  lake: 'LAGO DOS PINHEIROS',
  coins: 'moedas',
  camp: {
    place: 'Clique para montar o acampamento · B cancela', building: 'Montando o acampamento...', ready: 'Acampamento pronto!',
    water: 'Muito perto da água', steep: 'O chão é inclinado demais', trees: 'Há algo no caminho',
    near: 'Muito perto de outro acampamento',
    sit: 'E senta · Z dorme · X desmonta', roast: 'Segure para assar o marshmallow · E levanta · Z dorme',
    sleep: 'Dormir até: 1 Amanhecer · 2 Meio-dia · 3 Entardecer · 4 Noite · Z cancela',
    woke_dawn: 'Bom dia! O sol está nascendo', woke_noon: 'Você acordou ao meio-dia', woke_dusk: 'Você acordou no fim da tarde', woke_night: 'A noite chegou',
    raw: 'Ainda está cru', golden: 'Douradinho no ponto!', burnt: 'Queimou!',
    confirmRemove: 'Aperte X de novo para desmontar', removed: 'Acampamento desmontado',
  },
  items: {
    hands: 'Mãos nuas', rod: 'Vara de pesca', bucket: 'Balde', place: 'Pôr no chão', full: 'Sem espaço no inventário',
    bucketHelp: 'Clique num peixe ou isca para mover entre o inventário e o balde.',
    released: 'Sem espaço: você soltou o peixe.', water: 'Não dá para pôr na água', nothing: 'Não achou nada aqui', found: 'Achou',
    actions: { put: 'Clique para colocar no chão', pickBucket: 'Clique para pegar o balde · E abre', pickFish: 'Clique para pegar o peixe', worm: 'Clique para procurar minhocas', cricket: 'Clique para catar grilos', openBucket: 'Clique para abrir o balde' },
    searching: { worm: 'Procurando minhocas…', cricket: 'Catando grilos…' },
  },
  market: {
    title: 'Mercado da Vila', close: 'Fechar', sell: 'Vender peixes', sellAll: 'Vender tudo', empty: 'Você não tem peixes',
    baits: 'Iscas', rods: 'Varas', transport: 'Transporte', camp: 'Acampamento', tabSell: 'Vender', tabFish: 'Pesca', campNote: 'Comprou uma vez, todos os seus acampamentos ganham.', name: 'Mercado', owned: 'Já tem', inHand: 'Em uso', use: 'Usar', open: 'E abre o mercado',
  },
  boat: {
    board: 'E embarca', forSale: 'Bote à venda no mercado', aboard: 'W/S rema · A/D vira · E desce (perto da margem)',
    noLanding: 'Chegue perto da margem ou do píer',
  },
  vehicle: {
    mount: (name) => `E monta: ${name}`, forSale: (name) => `${name} à venda no mercado`,
    riding: 'W acelera · S freia e dá ré · A/D vira · E desce', stopFirst: 'Pare para descer',
  },
  map: {
    title: 'Mapa do lago', close: 'Fechar',
    unknown: '?', locked: 'Ilhas: liberadas com o bote', found: 'Nova região descoberta',
    help: 'M fecha · clique numa barraca para viajar',
  },
  hint: 'WASD anda · Shift corre · Espaço pula · M mapa · 1–9 itens · Q troca isca · B acampar · roda aproxima · Esc abre o menu',
  prompts: {
    idle: 'Segure para lançar a linha', charging: 'Solte para lançar', flying: '', waiting: 'Clique para recolher',
    bite: 'FISGOU! Clique!', minigame: 'Segure para subir a barra · solte para descer', caught: '',
  },
};
