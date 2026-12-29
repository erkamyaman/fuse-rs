# fuse-rs

[Fuse.js](https://github.com/krisk/Fuse) 7.5 with its fuzzy search running in Rust. You get the same
results as Fuse.js, checked case by case against Fuse.js itself, and searches run faster on large lists.

It is not on npm yet, so build it once from this repository, with Rust and Node 24. On a Mac with an
M chip:

```sh
git clone https://github.com/erkamyaman/fuse-rs
cd fuse-rs
cargo build --release --manifest-path crate/Cargo.toml --target-dir target
cp target/release/librelevance_rs.dylib package/npm/darwin-arm64/relevance_rs.darwin-arm64.node
```

Then, in a project next to it:

```sh
npm install --install-links ../fuse-rs/package ../fuse-rs/package/npm/darwin-arm64 fuse.js@7.5
```

On Linux and Windows, take the names of the folder and the library from
[the build file](https://github.com/erkamyaman/fuse-rs/blob/main/.github/workflows/npm.yml). fuse-rs runs in Node, not in the browser.

```js
import Fuse from 'fuse-rs'   // was: import Fuse from 'fuse.js'

const fuse = new Fuse(books, { keys: ['title', 'author.lastName'], includeScore: true })
fuse.search('jon')           // same array Fuse.js returns, computed in Rust
```

`Fuse` here is a subclass of fuse.js's own `Fuse`, so `instanceof Fuse`, `add`, `remove`,
`getIndex`, `Fuse.createIndex`, `Fuse.parseIndex` and the TypeScript types are all unchanged. If you
already import fuse.js somewhere else, wrap that class instead:

```js
import Fuse from 'fuse.js'
import { withRust } from 'fuse-rs'

const RustFuse = withRust(Fuse)
```

> [!IMPORTANT]
> **No crypto token.** This project has no coin or token, and never will. Any token using its name or mine (for example on pump.fun) is not mine: I did not create it, I don't endorse it, and I take no money from it. Don't buy it.

## Speed

Measured with `node verify/bench.mjs` on an Apple M4 (10 cores), Node 24.15.0, fuse.js 7.5.0.
Each list is generated from a fixed seed. "Search" is the average over six queries, best of seven
runs, on an instance that already exists. "New + one search" builds a fresh instance and runs one
query, which includes Fuse building its index and fuse-rs building its Rust copy. Before timing,
the script checks that both return the same results for every query. The Rust side uses all 10 cores; on one
core it is about 5x faster than Fuse.js.

| List | Fuse.js search | fuse-rs search | Speedup | Fuse.js: new + one search | fuse-rs: new + one search |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1,000 strings | 1.9 ms | 0.1 ms | 18.4x | 1.1 ms | 0.4 ms |
| 10,000 strings | 18.6 ms | 0.7 ms | 26.6x | 10.2 ms | 1.9 ms |
| 50,000 strings | 94.7 ms | 3.1 ms | 30.4x | 51.1 ms | 9.1 ms |
| 1,000 objects, 4 keys | 7.7 ms | 0.3 ms | 27.6x | 3.4 ms | 1.5 ms |
| 10,000 objects, 4 keys | 76.9 ms | 2.4 ms | 32.1x | 34.8 ms | 14.9 ms |
| 50,000 objects, 4 keys | 384.1 ms | 17.8 ms | 21.5x | 176.8 ms | 72.2 ms |

## What runs in Rust

Rust answers `search(query)` and `search(query, { limit })` for a string query over:

- a list of strings, and
- a list of objects searched with `keys`: key paths, `weight`s, arrays at any level of the path,
  and a custom `getFn` on a key or in the options. Fuse still builds its own index, so it reads the
  values exactly as it always does; Rust scores that index.

It covers every fuzzy option: `threshold`, `location`, `distance`, `ignoreLocation`,
`isCaseSensitive`, `ignoreDiacritics`, `findAllMatches`, `minMatchCharLength`,
`ignoreFieldNorm`, `fieldNormWeight` and `includeScore`.

Everything else goes to Fuse.js unchanged:

- extended search (`useExtendedSearch`), token search (`useTokenSearch`) and logical queries
  (`$and`, `$or`)
- `includeMatches`, a custom `sortFn` and `shouldSort: false`
- searchers added with `Fuse.use` after fuse-rs is loaded (call `Fuse.use` after importing fuse-rs:
  one registered before it cannot be seen)
- strings with a lone UTF-16 surrogate, and any fuse.js version other than 7.5.x
- platforms without a prebuilt binary (macOS, Linux glibc on x64 and arm64, and Windows x64 have
  one): there `fuse-rs` simply is Fuse.js

Rust keeps its own copy of the indexed strings, built on the first search and rebuilt after
`add`, `remove`, `removeAt` or `setCollection`. Set `RUST_ANYTHING_MODE=old` to turn Rust off.

## How it is checked

The port was made with [Rust Anything](https://github.com/erkamyaman/rust-anything), which records
what the original code returns and only accepts the Rust once every recorded case matches.

| Step | Result |
| --- | --- |
| adapter | `adapter/relevance.ts` exposes Fuse's own score for one string, and for one indexed object, using Fuse's `BitapSearch` and `computeScoreSingle`. Its ranking and scores equal `new Fuse(list, options).search(q)` on 3,528 keyed searches (7 lists, 14 option sets, 36 queries) before any Rust is written |
| record | 8,832 cases recorded from fuse.js 7.5.0: 3,422 for string lists, 5,410 for objects (records from Fuse's own `books` and `pokedex` fixtures, records with nested arrays, numbers, booleans, blanks, emoji and non-Latin text, 50 hand-written edge cases such as malformed records, bad weights and bad options, and generated ones). 622 of them throw, and the error message has to match too |
| diff | 8,832/8,832 match on the first build, through the single-call bindings and through the batch indexes the drop-in uses (3,422 and 5,410) |
| gate | passes: fmt, clippy, no recorded values in the port, no `unwrap` where Fuse returns an error, and 242 inputs generated fresh at gate time also match |
| drop-in | 29,938/29,938 searches return the same JSON as fuse.js 7.5.0: 9 lists (one with a `getFn` in the options), 16 option sets, 36 queries, 5 limits, then after `add`, `removeAt`, `remove`, `setCollection` and a parsed index, and 4,000 searches with one to four random edits before each. Run again after installing the packed tarballs next to fuse.js 7.5.0 from npm, with the same result |

What the port had to get right:

- Fuse divides key weights by their sum before scoring. The port takes the weights from Fuse's own
  `KeyStore`, so they are the same floats.
- An exact match scores 0. On a keyed list Fuse replaces it with `Number.EPSILON`; on a string list
  it stays 0.
- A record's score is the product over every matching string, in Fuse's order (keys in order, array
  items in order). Floating-point products depend on order, so the port keeps it.
- `Math.pow(1, Infinity)` is `NaN` in JavaScript and `1` in Rust; the port uses JavaScript's rule.
- Records cross to Rust as JSON. The port reads them with `JSON.parse`'s rules: a number past the
  f64 range becomes `Infinity`, and a `\u` escape may leave a lone surrogate. serde_json rejects
  both.
- Bitap runs on 32-bit JavaScript integers and on UTF-16 code units, as in the
  [string-list port](https://github.com/erkamyaman/rust-anything/blob/main/docs/real-world.md#fusejs).

The drop-in check found one bug before release: the wrapper did not pass `fieldNormWeight` to Rust
for string lists, so 68 of 23,058 searches in that first run ranked differently.

Two bugs got past the first version of the check. After `removeAt` and `add` with no search in
between, the next search still used the old list. And a second copy of the package in the same Node
process crashed it while loading. Both are fixed, and the check now tries both. CI runs it on every
platform that has a binary.

## Where it can still differ

- **Node 22:** the last digit of some scores differs (433 of the 29,938 searches), and two results
  with almost the same score can swap places. All searches match on Node 24 and 26.
- **Options changed after `new Fuse`:** Fuse.js keeps the old ones until the query or the list
  changes, and reads `fieldNormWeight` only once for a list of strings. fuse-rs uses the new ones at
  once.
- **An index edited by hand** (`fuse.getIndex().records[0].v = ...`): Rust sees it only after `add`,
  `remove`, `removeAt` or `setCollection`.
- **Scores that are infinite or not a number:** Fuse.js returns such a result, fuse-rs leaves it
  out. It takes a `threshold` of 1 or more together with extreme options.
- **Rare capital letters** that are newer than Node's Unicode tables, such as U+A7DD: Rust knows
  their small letter, Node does not yet.
- **A class that overrides Fuse's private methods** (names that start with `_`): Rust does not call
  them.

## Run the checks yourself

```sh
cd verify
npm ci
node check-dropin.mjs   # 29,938 searches against fuse.js 7.5.0
node bench.mjs          # the speed table above
```

To re-record and re-check the port itself, see [`verify/README.md`](verify/README.md).

## License

Apache-2.0, like Fuse.js, which is Copyright Kiro Risk. See [NOTICE](NOTICE).
