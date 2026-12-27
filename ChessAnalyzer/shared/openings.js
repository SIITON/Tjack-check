// A deliberately small, offline repertoire. Only complete prefixes from the normal start match.
const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export const lines = [
  ['Kungens bonde', 'e4', 'Bonden tar plats i centrum och öppnar för löparen och damen.'],
  ['Öppet parti', 'e4 e5', 'Svart tar plats i centrum och öppnar en väg för löparen på f8.'],
  ['Öppet parti', 'e4 e5 Nf3', 'Håll koll på e5. Springaren på f3 angriper den bonden.'],
  ['Öppet parti', 'e4 e5 Nf3 Nc6', 'Springaren kommer ut och försvarar e5.'],
  [
    'Philidors försvar',
    'e4 e5 Nf3 d6',
    'Svart skyddar e5 med en bonde, men löparen på f8 får mindre plats.',
  ],
  [
    'Italienskt parti',
    'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4',
    'Löparen på c4 siktar mot f7, nära kungen.',
  ],
  [
    'Italienskt parti',
    'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 O-O',
    'Utveckla lätta pjäser och förbered en trygg kung.',
  ],
  [
    'Spanskt parti',
    'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1',
    'Löparen på b5 sätter press på springaren som skyddar e5.',
  ],
  [
    'Spanskt parti',
    'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O',
    'Svart angriper e4 medan vit kan få kungen i säkerhet.',
  ],
  ['Skotskt parti', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4', 'Vit öppnar centrum tidigt med d-bonden.'],
  [
    'Fyrspringarspel',
    'e4 e5 Nf3 Nc6 Nc3 Nf6',
    'Springarna hjälper båda sidor att kontrollera centrum.',
  ],
  [
    'Ryskt parti',
    'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4',
    'Svart möter hotet mot e5 med ett eget hot mot e4.',
  ],
  ['Wienerparti', 'e4 e5 Nc3 Nf6', 'Springaren på c3 skyddar e4 och kontrollerar d5.'],
  [
    'Sicilianskt försvar',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6',
    'Svart utmanar d4 från sidan med c-bonden.',
  ],
  [
    'Sicilianskt försvar',
    'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4',
    'Håll koll på den halvöppna c-linjen efter bondebytet.',
  ],
  [
    'Sicilianskt försvar',
    'e4 c5 Nf3 e6 d4 cxd4 Nxd4',
    'Svart förbereder spel mot centrum med d-bonden.',
  ],
  ['Sicilianskt försvar', 'e4 c5 c3 Nf6', 'Med en bonde på c3 får vit stöd för d4.'],
  ['Franskt försvar', 'e4 e6 d4 d5 e5 c5 c3', 'Svart vill sätta press på den vita bondekedjan.'],
  ['Franskt försvar', 'e4 e6 d4 d5 Nc3 Bb4', 'Löparen binder springaren mot kungen.'],
  [
    'Franskt försvar',
    'e4 e6 d4 d5 exd5 exd5',
    'Efter bytet får spelarna en symmetrisk bondestruktur.',
  ],
  [
    'Caro-Kann',
    'e4 c6 d4 d5 e5 Bf5',
    'Svart vill få ut löparen innan e-bonden stänger diagonalen.',
  ],
  ['Caro-Kann', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5', 'Med c-bonden får svart stöd för att spela d5.'],
  [
    'Skandinaviskt försvar',
    'e4 d5 exd5 Qxd5 Nc3 Qa5',
    'När damen kommer ut tidigt kan vit utveckla med tempo.',
  ],
  ['Pirc', 'e4 d6 d4 Nf6 Nc3 g6', 'Svart låter vit bygga ett centrum och angriper det med pjäser.'],
  ['Damens bonde', 'd4', 'Bonden tar plats i centrum och har stöd av damen.'],
  ['Slutet parti', 'd4 d5', 'Båda spelarna har bönder i centrum. Svart tar kontroll över e4.'],
  ['Indiskt försvar', 'd4 Nf6', 'Springaren kontrollerar e4 och d5 från sin nya ruta.'],
  ['Damgambit', 'd4 d5 c4', 'Vit erbjuder c-bonden för att locka bort d5-bonden från centrum.'],
  ['Damgambit', 'd4 d5 c4 e6 Nc3 Nf6 Bg5', 'Vit försöker få bort svarts d-bonde från centrum.'],
  ['Antagen damgambit', 'd4 d5 c4 dxc4 Nf3 Nf6 e3', 'Vit kan ta tillbaka bonden med löparen.'],
  [
    'Slaviskt försvar',
    'd4 d5 c4 c6 Nf3 Nf6 Nc3',
    'Svart försvarar d5 med c-bonden och håller löparens väg fri.',
  ],
  [
    'Londonsystemet',
    'd4 d5 Bf4 Nf6 e3 e6 Nf3',
    'Vit får ut löparen innan e-bonden stänger diagonalen.',
  ],
  ['Londonsystemet', 'd4 d5 Nf3 Nf6 Bf4', 'Vit bygger en stabil ställning kring d4.'],
  ['Londonsystemet', 'd4 Nf6 Nf3 d5 Bf4', 'Vit bygger en stabil ställning kring d4.'],
  [
    'Kungsindiskt försvar',
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6',
    'Löparen på g7 får sikte längs den långa diagonalen.',
  ],
  [
    'Nimzoindiskt försvar',
    'd4 Nf6 c4 e6 Nc3 Bb4',
    'Svart binder springaren och får mer kontroll över e4.',
  ],
  ['Engelskt parti', 'c4 e5 Nc3 Nf6', 'Vit angriper d5 från sidan med c-bonden.'],
  ['Engelskt parti', 'c4 c5 Nc3 Nc6', 'Båda spelarna tar sikte på centrum från sidan.'],
  ['Rétiöppning', 'Nf3 d5 c4', 'Vit utvecklar en springare och väntar med de centrala bönderna.'],
]
const prefixes = new Map()
for (const [name, line, idea] of lines) {
  const moves = line.split(' ')
  for (let i = 1; i <= moves.length; i++) {
    const key = moves.slice(0, i).join(' ')
    const existing = prefixes.get(key)
    // Do not name a specific variation before the moves distinguish it.
    if (i === moves.length) prefixes.set(key, { name, idea, complete: true })
    else if (!existing)
      prefixes.set(key, {
        name,
        idea: 'Draget finns i öppningsguiden. Jämför fortsättningen med motorns förslag.',
      })
    else if (!existing.complete && existing.name !== name)
      prefixes.set(key, {
        name: 'Öppningsteori',
        idea: 'Här finns flera kända fortsättningar i öppningsguiden.',
      })
  }
}
export function openingGuide(fen, plies) {
  const matches = []
  if (fen !== start) return matches
  let key = ''
  for (const move of plies) {
    key = (key + ' ' + move.san).trim()
    if (!prefixes.has(key)) break
    matches.push(prefixes.get(key))
  }
  return matches
}
