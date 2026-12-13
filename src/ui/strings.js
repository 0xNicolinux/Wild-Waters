// Every player-facing string of the menu and HUD (pt-BR), in one place for later localisation.
export const STR = {
  play: 'Jogar', resume: 'Continuar', settings: 'Configurações', credits: 'Créditos', quit: 'Sair', back: 'Voltar',
  tagline: 'O maior desafio em águas selvagens!',
  subtitle: 'CASUAL FISHING ADVENTURE',
  volume: 'Volume', sensitivity: 'Sensibilidade da câmera', uiScale: 'Tamanho da interface',
  quality: 'Gráficos', qualityNames: { auto: 'Automático', low: 'Baixo', medium: 'Médio', high: 'Alto' },
  goodbye: 'Até a próxima pescaria!', goodbyeNote: 'Você já pode fechar esta aba.',
  creditsLines: [
    'Wild Waters — um jogo de pesca tranquilo',
    'Direção de arte: ilustrações geradas no Gemini',
    'Motor: three.js (MIT)',
    'Fontes: Rye, Patrick Hand e Fredoka (OFL)',
    'Céu estrelado e Lua: ver public/sky/CREDITS.md',
  ],
  lake: 'LAGO DOS PINHEIROS', region: 'LAGO SELVAGEM',
  sectors: { norte: 'SETOR NORTE', sul: 'SETOR SUL', leste: 'SETOR LESTE', oeste: 'SETOR OESTE' },
  coins: 'moedas',
  hint: 'WASD anda · Shift corre · roda aproxima · Esc abre o menu',
  prompts: {
    idle: 'Segure para lançar a linha', charging: 'Solte para lançar', flying: '', waiting: 'Clique para recolher',
    bite: 'FISGOU! Clique!', minigame: 'Segure para subir a barra · solte para descer', caught: '',
  },
};
