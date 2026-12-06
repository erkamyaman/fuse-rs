import Fuse from 'fuse.js'
import { recordRelevance } from './build/relevance.mjs'
import { sets, queries, optionSets, entriesOf, normalizedWeights } from './data.mjs'

let searches = 0
let failures = 0
for (const set of sets) {
  for (const opts of optionSets) {
    const index = Fuse.createIndex(set.keys, set.docs, { fieldNormWeight: opts.fieldNormWeight ?? 1 })
    const weights = normalizedWeights(index.keys)
    const records = index.records.map((r) => ({ i: r.i, entries: entriesOf(r, index.keys.length) }))
    const { fieldNormWeight, ...portOpts } = opts
    for (const q of queries) {
      searches++
      const want = new Fuse(set.docs, { ...opts, keys: set.keys, includeScore: true }).search(q)
      const got = records
        .map((r) => ({ refIndex: r.i, rel: recordRelevance(JSON.stringify(r.entries), q, { ...portOpts, weights }) }))
        .filter((r) => r.rel !== -Infinity)
        .sort((a, b) => (a.rel === b.rel ? a.refIndex - b.refIndex : b.rel - a.rel))
        .map((r) => ({ refIndex: r.refIndex, score: -r.rel }))
      const w = JSON.stringify(want.map((r) => ({ refIndex: r.refIndex, score: r.score })))
      const g = JSON.stringify(got)
      if (w !== g) {
        failures++
        if (failures <= 5) console.log('MISMATCH', set.name, JSON.stringify(opts), JSON.stringify(q), '\n want', w.slice(0, 300), '\n got ', g.slice(0, 300))
      }
    }
  }
}
console.log(`${searches - failures}/${searches} searches identical (ranking and scores)`)
process.exit(failures ? 1 : 0)
