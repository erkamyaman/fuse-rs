'use strict'

const native = require('./rust.cjs')

const PORTED = ['isCaseSensitive', 'ignoreDiacritics', 'ignoreLocation', 'findAllMatches', 'ignoreFieldNorm',
  'threshold', 'location', 'distance', 'minMatchCharLength']
const FLAGS = new Set(['isCaseSensitive', 'ignoreDiacritics', 'ignoreLocation', 'findAllMatches', 'ignoreFieldNorm'])
const VERSION = /^7\.5\.\d+$/

const wrapped = new WeakMap()

function withRust(Fuse) {
  if (wrapped.has(Fuse)) return wrapped.get(Fuse)
  if (!native || typeof Fuse !== 'function' || !VERSION.test(String(Fuse.version))) {
    wrapped.set(Fuse, Fuse)
    return Fuse
  }

  let plugins = false
  const use = Fuse.use
  if (typeof use === 'function') {
    Fuse.use = function (...args) {
      plugins = true
      return use.apply(this, args)
    }
  }
  const defaultSort = Fuse.config && Fuse.config.sortFn

  function portOptions(o) {
    if (plugins || o.useExtendedSearch || o.useTokenSearch || o.includeMatches || !o.shouldSort ||
      o.sortFn !== defaultSort) return null
    const out = {}
    for (const key of PORTED) {
      const v = o[key]
      if (FLAGS.has(key) ? typeof v !== 'boolean' : typeof v !== 'number' || !Number.isFinite(v)) return null
      out[key] = v
    }
    if (!Number.isInteger(out.location)) return null
    return out
  }

  function buildBatch(fuse) {
    const index = fuse.getIndex()
    const records = index.records
    const docs = fuse._docs
    const batch = { records, length: records.length, docs, docCount: docs.length, run: null, refs: null, keyed: false }
    const refs = new Uint32Array(records.length)
    let last = -1
    for (let p = 0; p < records.length; p++) {
      const i = records[p].i
      if (!Number.isInteger(i) || i <= last || i >= docs.length) return batch
      refs[p] = last = i
    }
    if (typeof docs[0] === 'string') {
      if (fuse._rustCustomIndex) return batch
      const texts = new Array(records.length)
      for (let p = 0; p < records.length; p++) {
        const v = records[p].v
        if (typeof v !== 'string' || !v.isWellFormed()) return batch
        texts[p] = v
      }
      batch.run = new native.RelevanceBatch(texts)
    } else {
      if (typeof fuse._normalizedKeys !== 'function') return batch
      const keys = fuse._normalizedKeys()
      const weights = keys.map((k) => k && k.weight)
      if (keys.length !== index.keys.length || !weights.every((w) => typeof w === 'number' && Number.isFinite(w) && w > 0)) return batch
      const items = new Array(records.length)
      for (let p = 0; p < records.length; p++) {
        const entries = []
        const item = records[p].$
        if (!item) return batch
        for (let k = 0; k < keys.length; k++) {
          const value = item[k]
          if (value === undefined) continue
          const list = Array.isArray(value) ? value : [value]
          for (const sub of list) {
            if (!sub || typeof sub.v !== 'string' || !sub.v.isWellFormed() ||
              typeof sub.n !== 'number' || !Number.isFinite(sub.n)) return batch
            entries.push({ k, v: sub.v, n: sub.n })
          }
        }
        items[p] = JSON.stringify(entries)
      }
      batch.run = new native.RecordRelevanceBatch(items)
      batch.weights = weights
      batch.keyed = true
    }
    batch.refs = refs
    return batch
  }

  class RustFuse extends Fuse {
    constructor(docs, options, index) {
      super(docs, options, index)
      this._rustCustomIndex = index !== undefined
      this._rustBatch = null
    }

    setCollection(docs, index) {
      super.setCollection(docs, index)
      this._rustCustomIndex = index !== undefined
      this._rustBatch = null
    }

    add(doc) {
      super.add(doc)
      this._rustBatch = null
    }

    removeAt(idx) {
      const doc = super.removeAt(idx)
      this._rustBatch = null
      return doc
    }

    search(query, options) {
      const limit = options == null ? -1 : options.limit === undefined ? -1 : options.limit
      if (typeof query !== 'string' || !query.trim() || !query.isWellFormed() ||
        typeof limit !== 'number' || !Number.isInteger(limit)) {
        return super.search(query, options)
      }
      const port = portOptions(this.options)
      if (!port) return super.search(query, options)

      const index = this.getIndex()
      let batch = this._rustBatch
      if (!batch || batch.records !== index.records || batch.length !== index.records.length ||
        batch.docs !== this._docs || batch.docCount !== this._docs.length) {
        try {
          batch = this._rustBatch = buildBatch(this)
        } catch {
          batch = this._rustBatch = null
        }
      }
      if (!batch || !batch.run) return super.search(query, options)

      const fieldNormWeight = this.options.fieldNormWeight
      if (!batch.keyed && (typeof fieldNormWeight !== 'number' || !Number.isFinite(fieldNormWeight))) {
        return super.search(query, options)
      }
      const args = batch.keyed ? { ...port, weights: batch.weights } : { ...port, fieldNormWeight }
      let order
      let scores = null
      try {
        order = batch.run.rank(query, args, -Number.MAX_VALUE)
        if (this.options.includeScore) scores = batch.run.run(query, args)
      } catch {
        return super.search(query, options)
      }
      if (limit > -1 && order.length > limit) order = order.subarray(0, limit)

      const docs = this._docs
      const refs = batch.refs
      const out = new Array(order.length)
      for (let r = 0; r < order.length; r++) {
        const p = order[r]
        const refIndex = refs[p]
        out[r] = scores ? { item: docs[refIndex], refIndex, score: -scores[p] } : { item: docs[refIndex], refIndex }
      }
      return out
    }
  }

  Object.defineProperty(RustFuse, 'name', { value: Fuse.name })
  wrapped.set(Fuse, RustFuse)
  return RustFuse
}

module.exports = { withRust }
