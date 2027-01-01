export function createPageCache({ limit }) {
  // Page edits replace the page object. Retain only its last rendered variant.
  const entries = new Map()
  let used = 0
  function remove(page) {
    const entry = entries.get(page)
    if (!entry) return
    used -= entry.size
    entries.delete(page)
  }
  function get(page, key) {
    const entry = entries.get(page)
    if (!entry || entry.key !== key) return
    entries.delete(page)
    entries.set(page, entry)
    return entry.bytes
  }
  function put(page, key, bytes, size = bytes.byteLength) {
    if (!Number.isSafeInteger(size) || size <= 0) throw Error('Invalid cache entry size')
    if (size > limit) return
    remove(page)
    while (used + size > limit) remove(entries.keys().next().value)
    entries.set(page, { key, bytes, size })
    used += size
  }
  function prune(pages) {
    const active = new Set(pages)
    for (const page of entries.keys()) if (!active.has(page)) remove(page)
  }
  return { get, put, prune, limit }
}
