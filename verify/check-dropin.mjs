import { copyFileSync, mkdtempSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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

let seed = 1
const next = (n) => (seed = (seed * 48271) % 2147483647) % n
for (const keys of [undefined, ['title', 'author.lastName']]) {
  const item = () => (keys ? books[next(books.length)] : books[next(books.length)].title)
  const start = Array.from({ length: 6 }, item)
  const lists = [Fuse, RustFuse].map((Class) => new Class(start.slice(), keys ? { keys, includeScore: true } : { includeScore: true }))
  for (let round = 0; round < 2000; round++) {
    const edits = []
    for (let left = next(4); left >= 0; left--) {
      const kind = next(9)
      const doc = item()
      const at = next(1000)
      if (kind < 4) edits.push((f) => f.add(doc))
      else if (kind < 7) edits.push((f) => f._docs.length > 1 && f.removeAt(at % f._docs.length))
      else if (kind === 7) edits.push((f) => f.remove((_, i) => i % 5 === at % 5))
      else edits.push((f) => f.setCollection(start.slice()))
    }
    const q = queries[next(queries.length)]
    searches++
    const [w, g] = lists.map((f) => {
      for (const edit of edits) edit(f)
      return show(f.search(q))
    })
    if (w !== g) {
      failures++
      if (failures <= 5) console.log('MISMATCH after edits, round', round, show(q), '\n want', w.slice(0, 300), '\n got ', g.slice(0, 300))
    }
  }
}

const binary = Object.keys(require.cache).find((file) => file.endsWith('.node'))
const copy = join(mkdtempSync(join(tmpdir(), 'fuse-rs-')), 'copy.node')
copyFileSync(binary, copy)
const { RelevanceBatch } = require(copy)
const secondCopy = new RelevanceBatch(strings) instanceof RelevanceBatch && show(new RustFuse(strings).search('old')) === show(new Fuse(strings).search('old'))
if (!secondCopy) failures++

console.log(`${searches - failures}/${searches} searches identical to Fuse ${Fuse.version} (${inRust} answered in Rust)`)
console.log(`instanceof Fuse: ${new RustFuse([], {}) instanceof Fuse}`)
console.log(`a second copy of the binary in the same process: ${secondCopy}`)
process.exit(failures ? 1 : 0)
