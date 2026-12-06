'use strict'

const Fuse = require('fuse.js')
const { withRust } = require('./with-rust.cjs')

const RustFuse = withRust(Fuse)

module.exports = RustFuse
module.exports.default = RustFuse
module.exports.withRust = withRust
