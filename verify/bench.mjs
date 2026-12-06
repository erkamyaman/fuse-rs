import { createRequire } from 'node:module'
import os from 'node:os'

const require = createRequire(import.meta.url)
const Fuse = require('fuse.js')
const { withRust } = require('../package/with-rust.cjs')
const RustFuse = withRust(Fuse)

const words = 'the of and a to in is you that it he was for on are as with his they at be this have from or one had by word but not what all were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who oil its now find long down day did get come made may part apple banana cherry orange mango grape lemon peach melon berry river mountain forest ocean desert island valley canyon prairie glacier'.split(' ')
const first = ['Ann', 'Ted', 'John', 'Mary', 'Ursula', 'Isaac', 'Octavia', 'Kazuo', 'Chimamanda', 'Haruki', 'Zadie', 'Jorge']
const last = ['Leckie', 'Chiang', 'Scalzi', 'Shelley', 'Le Guin', 'Asimov', 'Butler', 'Ishiguro', 'Adichie', 'Murakami', 'Smith', 'Borges']
let s = 7
const r = () => (s = (s * 48271) % 2147483647) / 2147483647
const pick = (a) => a[Math.floor(r() * a.length)]
const phrase = (min, spread) => Array.from({ length: min + Math.floor(r() * spread) }, () => pick(words)).join(' ')

const best = (f, runs = 7) => {
  let t = Infinity
  for (let i = 0; i < runs; i++) {
    const a = performance.now()
    f()
    t = Math.min(t, performance.now() - a)
  }
  return t
}

function run(label, docs, options, queries) {
  const fuse = new Fuse(docs, options)
  const rust = new RustFuse(docs, options)
  for (const q of queries) {
    if (JSON.stringify(fuse.search(q)) !== JSON.stringify(rust.search(q))) throw new Error(`results differ for ${q}`)
  }
  if (!rust._rustBatch || !rust._rustBatch.run) throw new Error(`${label} did not run in Rust`)
  const js = best(() => { for (const q of queries) fuse.search(q) }) / queries.length
  const rs = best(() => { for (const q of queries) rust.search(q) }) / queries.length
  const jsNew = best(() => new Fuse(docs, options).search(queries[0]), 5)
  const rsNew = best(() => new RustFuse(docs, options).search(queries[0]), 5)
  console.log(`| ${label} | ${js.toFixed(1)} ms | ${rs.toFixed(1)} ms | ${(js / rs).toFixed(1)}x | ${jsNew.toFixed(1)} ms | ${rsNew.toFixed(1)} ms |`)
}

console.log(`${os.cpus()[0].model}, ${os.cpus().length} cores, Node ${process.versions.node}, fuse.js ${Fuse.version}\n`)
console.log('| List | Fuse.js search | fuse-rs search | Speedup | Fuse.js: new + one search | fuse-rs: new + one search |')
console.log('| --- | ---: | ---: | ---: | ---: | ---: |')

const strQueries = ['mango', 'riverr', 'forest ocean', 'glacer', 'apple banana cherry', 'the']
for (const n of [1_000, 10_000, 50_000]) {
  s = 7
  const list = Array.from({ length: n }, () => phrase(2, 5))
  run(`${n.toLocaleString('en-US')} strings`, list, {}, strQueries)
}

const objQueries = ['mango', 'leckie', 'ursla le guin', 'forest ocean', 'glacer', 'apple banana cherry']
const keys = [{ name: 'title', weight: 2 }, 'author.firstName', 'author.lastName', 'tags']
for (const n of [1_000, 10_000, 50_000]) {
  s = 11
  const books = Array.from({ length: n }, (_, i) => ({
    id: i,
    title: phrase(2, 5),
    author: { firstName: pick(first), lastName: pick(last) },
    tags: Array.from({ length: 1 + Math.floor(r() * 3) }, () => pick(words))
  }))
  run(`${n.toLocaleString('en-US')} objects, 4 keys`, books, { keys }, objQueries)
}
