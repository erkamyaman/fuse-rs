import Fuse from 'fuse.js'

export * from 'fuse.js'
export default Fuse

/**
 * Returns a subclass of `Fuse` that answers fuzzy searches in Rust when it can and passes
 * every other search to `Fuse` itself. Returns `Fuse` unchanged when it is not fuse.js 7.5.x
 * or no Rust build exists for this platform.
 */
export declare function withRust<F extends typeof Fuse>(fuse: F): F
