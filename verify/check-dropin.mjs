import { createRequire } from 'node:module'
import { sets, queries, optionSets, books } from './data.mjs'

const require = createRequire(import.meta.url)
const Fuse = require('fuse.js')
const { withRust } = require('../package/with-rust.cjs')
const RustFuse = withRust(Fuse)

if (RustFuse === Fuse) throw new Error('native module did not load')

const strings = books.map((b) => b.title).concat(books.map((b) => `${b.author.firstName} ${b.author.lastName}`), ['', '  ', 'Zürich café', '🦀 crab', 'naïve'])
const optionGetFn = (doc, path) => {
  const value = Fuse.config.getFn(doc, path)
  return typeof value === 'string' ? value.toUpperCase() : value
}
const allSets = [...sets, { name: 'strings', docs: strings, keys: undefined }, { name: 'books-options-getfn', docs: books, keys: ['title', 'author.lastName'], getFn: optionGetFn }]
const limits = [undefined, 0, 1, 3, 10]

let searches = 0
let inRust = 0
let failures = 0
const show = (x) => JSON.stringify(x)
for (const set of allSets) {
  for (const opts of [...optionSets, { includeScore: true }, { includeScore: true, threshold: 0.2, ignoreFieldNorm: true }]) {
    const options = set.keys ? { ...opts, keys: set.keys, ...(set.getFn ? { getFn: set.getFn } : {}) } : opts
    const want = new Fuse(set.docs, options)
    const got = new RustFuse(set.docs, options)
    for (const q of queries) {
      for (const limit of limits) {
        searches++
        const so = limit === undefined ? undefined : { limit }
        const w = show(want.search(q, so))
        const g = show(got.search(q, so))
        if (got._rustBatch && got._rustBatch.run) inRust++
        if (w !== g) {
          failures++
          if (failures <= 5) console.log('MISMATCH', set.name, show(options).slice(0, 120), show(q), limit, '\n want', w.slice(0, 300), '\n got ', g.slice(0, 300))
        }
      }
    }
  }
}

const docs = sets[0].docs.slice()
const a = new Fuse(docs.slice(), { keys: sets[0].keys, includeScore: true })
const b = new RustFuse(docs.slice(), { keys: sets[0].keys, includeScore: true })
const step = (label, fn) => {
  fn(a)
  fn(b)
  for (const q of ['old', 'jon', 'the']) {
    searches++
    if (show(a.search(q)) !== show(b.search(q))) {
      failures++
      console.log('MISMATCH after', label, q)
    }
  }
}
step('nothing', () => {})
step('add', (f) => f.add({ title: 'Old Yeller', author: { firstName: 'Fred', lastName: 'Gipson' } }))
step('removeAt', (f) => f.removeAt(2))
step('remove', (f) => f.remove((d) => d.title.startsWith('The')))
step('setCollection', (f) => f.setCollection(docs.slice(0, 7)))
step('parsed index', (f) => f.setCollection(docs, Fuse.parseIndex(Fuse.createIndex(sets[0].keys, docs).toJSON())))

console.log(`${searches - failures}/${searches} searches identical to Fuse ${Fuse.version} (${inRust} answered in Rust)`)
console.log(`instanceof Fuse: ${new RustFuse([], {}) instanceof Fuse}`)
process.exit(failures ? 1 : 0)
