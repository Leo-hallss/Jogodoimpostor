/*
 * Palavras do Quem Sou Eu?: 6 temas, 40 palavras cada.
 * Português de Portugal. Script clássico: expõe window.PALAVRAS_QUEMSOU (globalThis).
 * Regra: sem repetições, sem sinónimos nem quase iguais no mesmo tema.
 */
(function (raiz) {
  'use strict';

  raiz.PALAVRAS_QUEMSOU = [
    {
      id: 'famosos',
      nome: 'Famosos',
      icone: '⭐',
      palavras: [
        'Cristiano Ronaldo', 'Amália Rodrigues', 'Albert Einstein', 'Fernando Pessoa', 'Luís de Camões',
        'Eusébio', 'José Saramago', 'Michael Jackson', 'Lionel Messi', 'Marilyn Monroe',
        'Pelé', 'Mozart', 'Leonardo da Vinci', 'Beyoncé', 'Shakira',
        'Bob Marley', 'Elvis Presley', 'William Shakespeare', 'Charlie Chaplin', 'Ayrton Senna',
        'Marie Curie', 'Isaac Newton', 'Taylor Swift', 'Rihanna', 'Usain Bolt',
        'Pablo Picasso', 'Vincent van Gogh', 'Ludwig van Beethoven', 'Freddie Mercury', 'Walt Disney',
        'Thomas Edison', 'Cleópatra', 'Tom Cruise', 'Bill Gates', 'Salvador Dalí',
        'Frida Kahlo', 'Brad Pitt', 'Mick Jagger', 'Oprah Winfrey', 'Neymar'
      ]
    },
    {
      id: 'personagens',
      nome: 'Personagens',
      icone: '🎬',
      palavras: [
        'Shrek', 'Pinóquio', 'Harry Potter', 'Branca de Neve', 'Cinderela',
        'Capuchinho Vermelho', 'Peter Pan', 'Dumbo', 'Pluto', 'Homer Simpson',
        'Mickey', 'Pato Donald', 'Gato das Botas', 'Sherlock Holmes', 'Super-Homem',
        'Batman', 'Darth Vader', 'Yoda', 'Frankenstein', 'Drácula',
        'Robin dos Bosques', 'Aladdin', 'Rapunzel', 'A Bela e o Monstro', 'Mulan',
        'Simba', 'Nemo', 'Woody', 'Buzz Lightyear', 'Stitch',
        'Scooby-Doo', 'Garfield', 'Tintin', 'Astérix', 'Mary Poppins',
        'Pai Natal', 'Fada dos Dentes', 'Gepeto', 'Hulk', 'Mulher-Maravilha'
      ]
    },
    {
      id: 'animais',
      nome: 'Animais',
      icone: '🐘',
      palavras: [
        'Cão', 'Vaca', 'Cavalo', 'Porco', 'Galinha',
        'Ovelha', 'Cabra', 'Coelho', 'Burro', 'Leão',
        'Tigre', 'Elefante', 'Girafa', 'Zebra', 'Macaco',
        'Urso', 'Lobo', 'Raposa', 'Veado', 'Javali',
        'Rato', 'Esquilo', 'Ouriço', 'Morcego', 'Tartaruga',
        'Crocodilo', 'Cobra', 'Lagartixa', 'Sapo', 'Tubarão',
        'Baleia', 'Golfinho', 'Polvo', 'Caranguejo', 'Pinguim',
        'Coruja', 'Águia', 'Pavão', 'Flamingo', 'Hipopótamo'
      ]
    },
    {
      id: 'profissoes',
      nome: 'Profissões',
      icone: '👷',
      palavras: [
        'Médico', 'Professor', 'Enfermeira', 'Bombeiro', 'Polícia',
        'Cozinheiro', 'Padeiro', 'Pintor', 'Pedreiro', 'Carteiro',
        'Motorista', 'Piloto', 'Pescador', 'Agricultor', 'Veterinário',
        'Dentista', 'Cabeleireiro', 'Jardineiro', 'Eletricista', 'Canalizador',
        'Mecânico', 'Advogado', 'Juiz', 'Engenheiro', 'Arquiteto',
        'Jornalista', 'Fotógrafo', 'Cantor', 'Ator', 'Bailarina',
        'Treinador', 'Astronauta', 'Cientista', 'Farmacêutico', 'Escritor',
        'Músico', 'Costureira', 'Sapateiro', 'Vendedor', 'Empregado de mesa'
      ]
    },
    {
      id: 'objetos',
      nome: 'Objetos',
      icone: '🔑',
      palavras: [
        'Cadeira', 'Lâmpada', 'Cama', 'Sofá', 'Chave',
        'Garrafa', 'Copo', 'Prato', 'Garfo', 'Colher',
        'Faca', 'Tesoura', 'Martelo', 'Guarda-chuva', 'Relógio',
        'Óculos', 'Chapéu', 'Sapato', 'Mochila', 'Livro',
        'Caneta', 'Lápis', 'Borracha', 'Computador', 'Telemóvel',
        'Televisão', 'Frigorífico', 'Micro-ondas', 'Aspirador', 'Ferro de engomar',
        'Almofada', 'Lanterna', 'Bicicleta', 'Comboio', 'Autocarro',
        'Avião', 'Espelho', 'Vassoura', 'Pente', 'Caderno'
      ]
    },
    {
      id: 'comida',
      nome: 'Comida',
      icone: '🍕',
      palavras: [
        'Pastel de nata', 'Bacalhau à Brás', 'Caldo verde', 'Francesinha', 'Bifana',
        'Sopa de pedra', 'Arroz doce', 'Cozido à portuguesa', 'Sardinhas', 'Bolo-rei',
        'Queijadas', 'Ovos moles', 'Papo-seco', 'Caldeirada', 'Pizza',
        'Hambúrguer', 'Massa à bolonhesa', 'Gelado', 'Croissant', 'Tosta mista',
        'Sandes de fiambre', 'Churrasco', 'Frango assado', 'Pudim flan', 'Batatas fritas',
        'Iogurte', 'Sushi', 'Tacos', 'Esparguete', 'Pão com chouriço',
        'Torrada', 'Lasanha', 'Mousse de chocolate', 'Croquetes', 'Pipocas',
        'Empada', 'Rissóis', 'Morangos com açúcar', 'Salada de frutas', 'Leitão'
      ]
    }
  ];
})(globalThis);
