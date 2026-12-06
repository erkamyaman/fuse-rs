import Fuse from 'fuse.js'
import withRustModule from './with-rust.cjs'

export const { withRust } = withRustModule
const RustFuse = withRust(Fuse)
export default RustFuse
