'use strict'

let binding = null
if (process.env.RUST_ANYTHING_MODE !== 'old') {
  try {
    if (require('./native.cjs').load().binding) binding = require('./binding.cjs')
  } catch {
    binding = null
  }
}
if (!binding && process.env.RUST_ANYTHING_MODE === 'new') {
  throw new Error(`fuse-rs has no Rust build for ${require('./native.cjs').key}`)
}

module.exports = binding
