import BitapSearch from '../search/bitap'
import normGenerator from '../tools/fieldNorm'
import { computeScoreSingle } from '../core/computeScore'
import { isBlank } from '../helpers/typeGuards'

export interface RelevanceOptions {
  isCaseSensitive?: boolean
  ignoreDiacritics?: boolean
  threshold?: number
  location?: number
  distance?: number
  ignoreLocation?: boolean
  findAllMatches?: boolean
  minMatchCharLength?: number
  ignoreFieldNorm?: boolean
  fieldNormWeight?: number
}

/**
 * Fuse's rank of one string of a string list for `pattern`: minus the score `search` gives it
 * (higher is better), or -Infinity when `search` would leave it out.
 */
export function relevance(
  text: string,
  pattern: string,
  options: RelevanceOptions
): number {
  checkOptions(options)
  if (isBlank(text)) {
    return -Infinity
  }
  const result = new BitapSearch(pattern, options).searchIn(text)
  if (!result.isMatch) {
    return -Infinity
  }
  const norm = normGenerator(options.fieldNormWeight ?? 1, 3).get(text)
  const score = computeScoreSingle(
    [{ score: result.score, norm, key: null } as any],
    { ignoreFieldNorm: options.ignoreFieldNorm ?? false }
  )
  return -score
}

/** One string of a keyed record, as Fuse's index holds it: the key's position, the text and its field norm. */
export interface Entry {
  k: number
  v: string
  n: number
}

export interface RecordOptions extends RelevanceOptions {
  weights: number[]
}

/**
 * Fuse's rank of one record of an object list for `pattern`: minus the score `search` gives it
 * (higher is better), or -Infinity when `search` would leave it out. `record` lists the record's
 * strings in Fuse's order (keys in order, array items in order) as JSON text of `Entry[]`;
 * `weights` are the keys' weights after Fuse divides them by their sum.
 */
export function recordRelevance(
  recordJson: string,
  pattern: string,
  options: RecordOptions
): number {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('options must be an object')
  }
  const { weights, ...rest } = options
  checkOptions(rest)
  if (!Array.isArray(weights) || weights.some((w) => typeof w !== 'number' || !Number.isFinite(w) || w <= 0)) {
    throw new TypeError('weights must be positive finite numbers')
  }
  let record: Entry[]
  try {
    record = JSON.parse(recordJson)
  } catch {
    throw new TypeError('record must be JSON')
  }
  if (!Array.isArray(record)) {
    throw new TypeError('record must be an array')
  }
  for (const entry of record) {
    if (entry === null || typeof entry !== 'object' || typeof entry.v !== 'string' ||
      typeof entry.n !== 'number' || !Number.isFinite(entry.n) ||
      !Number.isInteger(entry.k) || entry.k < 0 || entry.k >= weights.length) {
      throw new TypeError('record entries must be {k, v, n} with k a key index')
    }
    if (!entry.v.isWellFormed()) {
      throw new TypeError('record strings must be well-formed UTF-16')
    }
  }
  const searcher = new BitapSearch(pattern, rest)
  const matches: any[] = []
  for (const { k, v, n } of record) {
    const result = searcher.searchIn(v)
    if (result.isMatch) {
      matches.push({ score: result.score, norm: n, key: { weight: weights[k] } })
    }
  }
  if (!matches.length) {
    return -Infinity
  }
  return -computeScoreSingle(matches, { ignoreFieldNorm: rest.ignoreFieldNorm ?? false })
}

const FLAGS = ['isCaseSensitive', 'ignoreDiacritics', 'ignoreLocation', 'findAllMatches', 'ignoreFieldNorm']
const NUMBERS = ['threshold', 'location', 'distance', 'minMatchCharLength', 'fieldNormWeight']

/** Options of other types go to the original Fuse: the port takes only these. */
function checkOptions(options: RelevanceOptions): void {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('options must be an object')
  }
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined) continue
    if (FLAGS.includes(key)) {
      if (typeof value !== 'boolean') throw new TypeError(`${key} must be a boolean`)
    } else if (NUMBERS.includes(key)) {
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(`${key} must be a finite number`)
      if (key === 'location' && !Number.isInteger(value)) throw new TypeError('location must be an integer')
    } else {
      throw new TypeError(`unsupported option ${key}`)
    }
  }
}
