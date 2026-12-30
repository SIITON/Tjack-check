// Each lesson is one concrete example against the indicated defensive replies.
// IDs and sequences are durable keys for saved coach games and lesson attempts.
export const endgames = [
  {
    id: 'end-wall',
    title: ['Matt längs kanten', 'Seal the edge'],
    group: 'mate',
    fen: 'k7/8/1K6/8/8/8/8/7R w - - 0 1',
    goal: ['Sätt matt i ett drag med tornet.', 'Checkmate in one with the rook.'],
    solution: ['h1h8'],
    tips: [
      [
        'Kungen på b6 täcker a7 och b7. Låt tornet ta hela åttonde raden.',
        'Your king on b6 covers a7 and b7. Use the rook to cover the entire eighth rank.',
      ],
    ],
  },
  {
    id: 'end-net',
    title: ['Damens skyddsnät', 'The queen’s safety net'],
    group: 'mate',
    fen: 'k7/8/2K5/1Q6/8/8/8/8 w - - 0 1',
    goal: [
      'Sätt matt med en skyddad dam. Undvik patt.',
      'Deliver mate with a protected queen. Avoid stalemate.',
    ],
    solution: ['b5b7'],
    tips: [
      [
        'Ställ damen intill kungen på en ruta som din egen kung försvarar. På b6 skulle det bli patt.',
        'Put the queen beside the king on a square your own king defends. Moving to b6 would stalemate.',
      ],
    ],
  },
  {
    id: 'end-sprint',
    title: ['Fribondens kapplöpning', 'Race to promotion'],
    group: 'pawn',
    fen: '7k/8/8/3P4/8/8/8/K7 w - - 0 1',
    goal: [
      'Förvandla bonden innan svarts kung hinner fram.',
      'Promote before the black king catches your pawn.',
    ],
    solution: ['d5d6', 'h8g7', 'd6d7', 'g7f8', 'd7d8q'],
    tips: [
      [
        'Bonden är tre steg från sista raden. Kungen behöver fyra steg till d8. Skjut fram bonden direkt.',
        'Your pawn needs three steps. Their king needs four to reach d8. Push now.',
      ],
      [
        'Slösa inget tempo på din kung. Bonden hinner fram först.',
        'Leave your king where it is. Keep the pawn one step ahead.',
      ],
      [
        'Välj en dam så att förvandlingen också ger schack.',
        'Choose a queen to promote with check.',
      ],
    ],
  },
  {
    id: 'end-box',
    title: ['Lämna en flyktruta', 'Leave one escape'],
    group: 'mate',
    fen: 'k7/8/2K5/8/8/8/7R/8 w - - 0 1',
    goal: [
      'Tvinga kungen åt sidan och sätt matt i två drag.',
      'Force the king sideways and mate in two.',
    ],
    solution: ['c6c7', 'a8a7', 'h2a2'],
    tips: [
      [
        'Flytta kungen så att den täcker b8, b7 och b6. Bara a7 blir kvar.',
        'Move your king to cover b8, b7 and b6. Only a7 remains.',
      ],
      [
        'Nu går det att schacka längs a-linjen utan att kungen kan fly.',
        'Check up the a-file now that the king has no escape.',
      ],
    ],
  },
  {
    id: 'end-square',
    title: ['Hinn ikapp bonden', 'Catch the pawn'],
    group: 'defence',
    fen: '7k/8/8/4P3/8/8/8/K7 b - - 0 1',
    goal: [
      'Spela svart och fånga fribonden för remi.',
      'As Black, catch the passed pawn and draw.',
    ],
    solution: ['h8g7', 'e5e6', 'g7f6', 'e6e7', 'f6e7'],
    tips: [
      [
        'Bonden behöver tre drag. Gå diagonalt in i kvadraten mellan e5 och h8.',
        'The pawn needs three moves. Step diagonally inside the square from e5 to h8.',
      ],
      [
        'Gå till f6. Därifrån täcker du bondens nästa ruta.',
        'Go to f6. From there you cover the pawn’s next square.',
      ],
      [
        'Ta bonden. Två ensamma kungar betyder remi.',
        'Take the pawn. Two bare kings means a draw.',
      ],
    ],
  },
  {
    id: 'end-opposition',
    title: ['Håll oppositionen', 'Hold the opposition'],
    group: 'defence',
    fen: '2k5/8/8/2K5/2P5/8/8/8 b - - 0 1',
    goal: ['Spela svart och blockera kungens väg framåt.', 'As Black, block the advancing king.'],
    solution: ['c8c7', 'c5d5', 'c7d7', 'c4c5', 'd7c7'],
    tips: [
      [
        'Ställ dig mitt emot kungen med en tom ruta mellan er. Vit måste vika undan.',
        'Face the other king with one empty square between you. White must give way.',
      ],
      [
        'Följ kungen i sidled och håll samma avstånd.',
        'Mirror the king sideways to keep the same distance.',
      ],
      [
        'När bonden går fram, gå tillbaka framför den och håll c6.',
        'When the pawn advances, get back in front of it and cover c6.',
      ],
    ],
  },
  {
    id: 'end-escort',
    title: ['Ledsaga bonden', 'Escort the pawn'],
    group: 'pawn',
    fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
    goal: ['Använd kungen för att säkra förvandlingen.', 'Use your king to secure promotion.'],
    solution: ['e6d6', 'e8d8', 'e5e6', 'd8e8', 'e6e7', 'e8f7', 'd6d7', 'f7f6', 'e7e8q'],
    tips: [
      [
        'Ta ett steg åt vänster. Kungen skyddar e6 utan att stå i vägen.',
        'Step left. Your king protects e6 without blocking the pawn.',
      ],
      ['För bonden till den skyddade rutan.', 'Advance the pawn to the protected square.'],
      ['Skjut fram igen. Svart måste lämna e8.', 'Push again. Black must leave e8.'],
      ['Säkra e8 med kungen innan du förvandlar.', 'Cover e8 with the king before promoting.'],
      ['Förvandla till dam på den skyddade rutan.', 'Promote to a queen on the protected square.'],
    ],
  },
  {
    id: 'end-behind',
    title: ['Bakom fribonden', 'Behind the passer'],
    group: 'defence',
    fen: '8/7R/8/8/8/1k6/p7/5K2 w - - 0 1',
    goal: [
      'Stoppa förvandlingen från långt håll och rädda remi.',
      'Neutralise the distant passed pawn to save the draw.',
    ],
    solution: ['h7a7', 'b3b2', 'f1f2', 'a2a1q', 'a7a1', 'b2a1'],
    tips: [
      [
        'Flytta tornet bakom bonden. Då kan du slå den nya damen direkt.',
        'Move your rook behind the pawn so you can take the new queen.',
      ],
      [
        'Behåll tornet på a-linjen. Närma dig med kungen i stället.',
        'Keep the rook on the a-file. Bring your king closer.',
      ],
      [
        'Byt tornet mot damen. Efter kungens återtag finns inga andra pjäser kvar.',
        'Trade the rook for the new queen. The recapture leaves only kings.',
      ],
    ],
  },
  {
    id: 'end-rook',
    title: ['Välj rätt pjäs', 'Choose your promotion'],
    group: 'pawn',
    fen: '8/k1P5/2K5/8/8/8/8/8 w - - 0 1',
    goal: [
      'Hitta en förvandling som leder till matt i två.',
      'Find the promotion that leads to mate in two.',
    ],
    solution: ['c7c8r', 'a7a6', 'c8a8'],
    tips: [
      [
        'En dam täcker också a6 och ger patt. Välj ett torn och lämna a6 öppet.',
        'A queen would also cover a6 and stalemate. Choose a rook to leave a6 open.',
      ],
      [
        'Kungen täcker b5, b6 och b7. Schacka längs a-linjen.',
        'Your king covers b5, b6 and b7. Give check down the a-file.',
      ],
    ],
  },
]
