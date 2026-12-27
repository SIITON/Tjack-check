import catalog from './eco.json' with { type: 'json' }
export const positionKey = (fen) => fen.split(' ', 4).join(' ')
export const repertoire = catalog.map(([eco, name, line], id) => ({ id, eco, name, line }))
