import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'

const require = createRequire(import.meta.url)

export const books = JSON.parse(readFileSync(new URL('books.json', import.meta.url), 'utf8'))
export const pokedex = require('./pokedex.cjs').BattlePokedex

const words = ['árbol', 'Zürich', 'naïve café', 'ŁÓDŹ', 'straße', 'İstanbul', '東京タワー', '🦀 crab', 'résumé', 'Ελλάδα', 'smart phone', 'tab\tseparated', '  padded  ', '']
export const mixed = [
  ...books.slice(0, 12).map((b, i) => ({ ...b, tags: [words[i % words.length], 'fiction', i % 3 ? 'classic' : null], year: 1950 + i, inStock: i % 2 === 0 })),
  { title: 'A very long title that runs well past the thirty two characters bitap handles in one chunk', author: { firstName: 'Long', lastName: 'Pattern' }, tags: [] },
  { title: 'Missing author' },
  { title: '', author: { firstName: '   ', lastName: 'Blank' }, tags: ['', ' '] },
  { title: 'Nested', author: [{ firstName: 'Ann', lastName: 'Leckie' }, { firstName: 'Ted', lastName: 'Chiang' }], tags: ['sci-fi'] },
  { title: 'Numbers 42', author: { firstName: 'Zero', lastName: 0 }, year: 2024, tags: [7, 'seven', true] }
]

export const sets = [
  { name: 'books', docs: books, keys: ['title', 'author.firstName', 'author.lastName'] },
  { name: 'books-weighted', docs: books, keys: [{ name: 'title', weight: 0.7 }, { name: 'author.lastName', weight: 0.3 }] },
  { name: 'books-heavy', docs: books, keys: [{ name: 'title', weight: 3 }, { name: ['author', 'firstName'], weight: 1 }] },
  { name: 'pokedex', docs: pokedex, keys: ['species', 'types', 'abilities.0', 'abilities.H', 'eggGroups', 'color'] },
  { name: 'pokedex-num', docs: pokedex, keys: [{ name: 'species', weight: 2 }, 'num', 'evos'] },
  { name: 'mixed', docs: mixed, keys: ['title', 'author.firstName', 'author.lastName', 'tags', 'year', 'inStock'] },
  { name: 'mixed-getfn', docs: mixed, keys: [{ name: 'full', getFn: (d) => d.author && !Array.isArray(d.author) ? `${d.author.firstName} ${d.author.lastName}` : undefined }, { name: 'tags', weight: 2 }] }
]

export const queries = ['man', 'old', 'jon', 'Scalzi', 'hamiltn', 'the', 'a', 'zz', 'grass', 'Poison', 'pikachu', 'char', 'bulba', 'overgrow', 'blaze',
  'cafe', 'zurich', 'lodz', 'strasse', 'istanbul', '東京', '🦀', 'crab', 'resume', 'phone', 'separated', 'padded', '42', '7', 'true', 'fiction',
  'A very long title that runs well past the thirty two', 'leckie chiang', 'x', 'Old Man', 'HTML']

export const optionSets = [
  {},
  { threshold: 0.3 },
  { threshold: 0, ignoreLocation: true },
  { threshold: 1 },
  { ignoreLocation: true, threshold: 0.4 },
  { isCaseSensitive: true },
  { ignoreDiacritics: true },
  { findAllMatches: true, minMatchCharLength: 2 },
  { location: 5, distance: 10 },
  { ignoreFieldNorm: true },
  { fieldNormWeight: 2 },
  { fieldNormWeight: 0 },
  { minMatchCharLength: 4, threshold: 0.8 },
  { distance: 1000, threshold: 0.5, ignoreDiacritics: true, isCaseSensitive: true }
]

export function entriesOf(record, keyCount) {
  const out = []
  for (let k = 0; k < keyCount; k++) {
    const value = record.$[k]
    if (value === undefined) continue
    if (Array.isArray(value)) for (const sub of value) out.push({ k, v: sub.v, n: sub.n })
    else out.push({ k, v: value.v, n: value.n })
  }
  return out
}

export function normalizedWeights(keys) {
  let total = 0
  for (const key of keys) total += key.weight
  return keys.map((key) => key.weight / total)
}
