import { readFileSync, writeFileSync } from 'node:fs'
import Fuse from 'fuse.js'
import { sets, queries, optionSets, entriesOf, normalizedWeights } from './data.mjs'

const out = readFileSync(new URL('string-inputs.jsonl', import.meta.url), 'utf8').trim().split('\n')
const add = (args) => out.push(JSON.stringify({ fn: 'recordRelevance', args }))
const num = (v) => (Number.isFinite(v) && !Object.is(v, -0) ? v : { $num: Object.is(v, -0) ? '-0' : String(v) })

let n = 0
for (const set of sets) {
  for (const [o, opts] of optionSets.entries()) {
    const index = Fuse.createIndex(set.keys, set.docs, { fieldNormWeight: opts.fieldNormWeight ?? 1 })
    const weights = normalizedWeights(index.keys)
    const records = index.records.map((r) => JSON.stringify(entriesOf(r, index.keys.length)))
    const { fieldNormWeight, ...portOpts } = opts
    for (let qi = 0; qi < 6; qi++) {
      const q = queries[(o * 6 + qi + n) % queries.length]
      for (let ri = 0; ri < 8; ri++) {
        const record = records[(o * 13 + qi * 8 + ri) % records.length]
        add([record, q, { ...portOpts, weights }])
      }
    }
    n++
  }
  const index = Fuse.createIndex(set.keys, set.docs)
  const weights = normalizedWeights(index.keys)
  for (const r of index.records.slice(0, 40)) {
    const entries = entriesOf(r, index.keys.length)
    const exact = entries.length ? entries[entries.length - 1].v : 'none'
    add([JSON.stringify(entries), exact, { weights }])
    add([JSON.stringify(entries), exact.slice(0, 3), { weights, ignoreLocation: true }])
  }
}

const good = JSON.stringify([{ k: 0, v: 'Old Man\'s War', n: 0.577 }, { k: 1, v: 'John', n: 1 }, { k: 1, v: 'Scalzi', n: 1 }])
const w2 = [0.5, 0.5]
const edge = [
  ['[]', 'war', { weights: w2 }],
  [good, '', { weights: w2 }],
  [good, ' ', { weights: w2 }],
  [good, 'Scalzi', { weights: [0.25, 0.75] }],
  [good, 'Scalzi', { weights: [2, 3] }],
  [good, 'Scalzi', { weights: [1e-300, 1] }],
  [good, 'scalzi', { weights: [1e300, 1e-300] }],
  [good, 'war', { weights: w2, ignoreFieldNorm: true }],
  [good, 'war', { weights: w2, fieldNormWeight: 3 }],
  [good, 'old man war john scalzi and some more words past thirty two units', { weights: w2 }],
  [good, 'xyz', { weights: w2, threshold: 1 }],
  [JSON.stringify([{ k: 0, v: '', n: 1 }, { k: 0, v: '   ', n: 1 }]), 'a', { weights: [1] }],
  [JSON.stringify([{ k: 0, v: '🦀🦀 crab', n: 0.707 }, { k: 0, v: '東京タワー', n: 1 }]), '🦀', { weights: [1] }],
  [JSON.stringify([{ k: 0, v: 'Zürich', n: 1 }]), 'zurich', { weights: [1], ignoreDiacritics: true }],
  [JSON.stringify([{ k: 0, v: 'a', n: 0 }]), 'a', { weights: [1] }],
  [JSON.stringify([{ k: 0, v: 'a', n: -1 }]), 'a', { weights: [1] }],
  [JSON.stringify([{ k: 0, v: 'abc', n: 1e10 }]), 'abd', { weights: [1] }],
  [JSON.stringify([{ k: 0, v: 'abc', n: 1, extra: true }]), 'abc', { weights: [1] }],
  [JSON.stringify([{ k: 1.0, v: 'abc', n: 1 }]), 'abc', { weights: [1, 1] }],
  [JSON.stringify([{ k: 0, v: 'lone \ud800 surrogate', n: 1 }]), 'lone', { weights: [1] }],
  ['not json', 'a', { weights: [1] }],
  ['{"k":0}', 'a', { weights: [1] }],
  ['null', 'a', { weights: [1] }],
  ['[null]', 'a', { weights: [1] }],
  ['[1]', 'a', { weights: [1] }],
  ['[{"k":0,"v":1,"n":1}]', 'a', { weights: [1] }],
  ['[{"k":0,"v":"a"}]', 'a', { weights: [1] }],
  ['[{"k":0,"v":"a","n":"1"}]', 'a', { weights: [1] }],
  ['[{"k":-1,"v":"a","n":1}]', 'a', { weights: [1] }],
  ['[{"k":1,"v":"a","n":1}]', 'a', { weights: [1] }],
  ['[{"k":0.5,"v":"a","n":1}]', 'a', { weights: [1] }],
  ['[{"v":"a","n":1}]', 'a', { weights: [1] }],
  ['[{"k":0,"v":"a","n":1e400}]', 'a', { weights: [1] }],
  [good, 'war', {}],
  [good, 'war', { weights: [] }],
  [good, 'war', { weights: 'x' }],
  [good, 'war', { weights: [0, 1] }],
  [good, 'war', { weights: [-1, 1] }],
  [good, 'war', { weights: [num(NaN), 1] }],
  [good, 'war', { weights: [num(Infinity), 1] }],
  [good, 'war', { weights: ['1', 1] }],
  [good, 'war', { weights: [null, 1] }],
  [good, 'war', { weights: w2, threshold: 'x' }],
  [good, 'war', { weights: w2, keys: ['title'] }],
  [good, 'war', { weights: w2, location: 1.5 }],
  [good, 'war', { weights: w2, isCaseSensitive: 1 }],
  [good, 'war', { weights: w2, includeScore: true }],
  [good, 'war', null],
  [good, 'war', [w2]],
  [good, 'war', 'weights']
]
for (const args of edge) add(args)

writeFileSync(new URL('../crate/inputs.jsonl', import.meta.url), out.join('\n') + '\n')
console.log(out.length, 'inputs')
