# Re-recording and re-checking the port

You need Node 20 or newer, Rust, and the `rust-anything` CLI.

1. Clone Fuse.js at the version the port matches and install it:

   ```sh
   git clone https://github.com/krisk/Fuse.git && cd Fuse
   git checkout v7.5.0 && npm ci --ignore-scripts
   ```

2. Copy the adapter in and bundle it:

   ```sh
   mkdir -p src/rust && cp ../crate/adapter/relevance.ts src/rust/relevance.ts
   npx esbuild src/rust/relevance.ts --bundle --format=esm --platform=node --outfile=build/relevance.mjs
   cp build/relevance.mjs ../verify/build/relevance.mjs
   ```

3. Check that the adapter ranks like Fuse before looking at any Rust:

   ```sh
   cd ../verify && npm ci && node check-adapter.mjs   # 3,528 keyed searches
   ```

4. Point `crate/rust-anything.json`'s `root` at your Fuse clone, then record and check:

   ```sh
   node gen-inputs.mjs   # writes crate/inputs.jsonl, byte for byte the committed one
   rust-anything record ../crate --inputs ../crate/inputs.jsonl --module <Fuse>/build/relevance.mjs --messages
   rust-anything diff ../crate
   rust-anything gate ../crate
   ```

`string-inputs.jsonl` holds the string-list inputs of the earlier port; `gen-inputs.mjs` adds the
keyed ones after them.
