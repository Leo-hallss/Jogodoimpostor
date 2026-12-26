// Lista dos jogos da app SuntierGames.
// estado: 'pronto' abre jogos/<id>/index.html; 'breve' aparece com "Em breve" e não abre.
// tipo: 'grupo' (um telemóvel), 'sozinho', 'online'.
window.SUNTIER_JOGOS = [
  {
    id: 'impostor',
    nome: 'Impostor',
    frase: 'Descobre quem recebeu uma palavra diferente.',
    icone: '🎭',
    cor: '#b14cff',
    jogadores: '3 a 15',
    tipo: 'grupo',
    estado: 'pronto'
  },
  {
    id: 'espiao',
    nome: 'Espião',
    frase: 'Todos sabem o local, menos um. Descobre-o sem o denunciar.',
    icone: '🔍',
    cor: '#22e6ff',
    jogadores: '3 a 12',
    tipo: 'grupo',
    estado: 'breve'
  },
  {
    id: 'palavra-proibida',
    nome: 'Palavra Proibida',
    frase: 'Faz a tua equipa adivinhar a palavra sem usares as proibidas.',
    icone: '🚫',
    cor: '#ff9f1c',
    jogadores: '4 ou mais',
    tipo: 'grupo',
    estado: 'breve'
  },
  {
    id: 'quem-sou-eu',
    nome: 'Quem Sou Eu?',
    frase: 'Tens uma palavra na testa. Adivinha-a com as pistas dos outros.',
    icone: '❓',
    cor: '#39ff88',
    jogadores: '2 ou mais',
    tipo: 'grupo',
    estado: 'breve'
  },
  {
    id: 'mafia',
    nome: 'Máfia',
    frase: 'De noite a máfia age, de dia a cidade tenta apanhá-la.',
    icone: '🌙',
    cor: '#ff3b5c',
    jogadores: '7 a 16',
    tipo: 'grupo',
    estado: 'breve'
  }
];
