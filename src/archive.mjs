export function createArchive({}) {
  // Store already-compressed PDF bytes directly in a ZIP archive.
  function archive(parts) {
    let chunks = [],
      directory = [],
      offset = 0,
      size = 0
    let table = Array.from({ length: 256 }, (_, x) => {
      for (let i = 0; i < 8; i++) x = x & 1 ? (x >>> 1) ^ 0xedb88320 : x >>> 1
      return x
    })
    function record(...fields) {
      let b = new Uint8Array(fields.reduce((s, v) => s + (Array.isArray(v) ? 4 : 2), 0)),
        v = new DataView(b.buffer),
        pos = 0
      for (let f of fields)
        if (Array.isArray(f)) {
          v.setUint32(pos, f[0], true)
          pos += 4
        } else {
          v.setUint16(pos, f, true)
          pos += 2
        }
      return b
    }
    if (parts.length > 65535) throw Error('Split into smaller batches.')
    for (let [i, data] of parts.entries()) {
      let name = new TextEncoder().encode('Part-' + String(i + 1).padStart(3, '0') + '.pdf'),
        crc = -1
      for (let x of data) crc = table[(crc ^ x) & 255] ^ (crc >>> 8)
      let base = [20, 0, 0, 0, 33, [~crc], [data.length], [data.length], name.length, 0]
      let head = record([0x04034b50], ...base),
        entry = record([0x02014b50], 20, ...base, 0, 0, 0, [0], [offset])
      chunks.push(head, name, data)
      directory.push(entry, name)
      size += entry.length + name.length
      offset += head.length + name.length + data.length
      if (offset + size >= 4294967295) throw Error('ZIP too large. Export smaller batches.')
    }
    return new Blob(
      [
        ...chunks,
        ...directory,
        record([0x06054b50], 0, 0, parts.length, parts.length, [size], [offset], 0),
      ],
      { type: 'application/zip' },
    )
  }

  return { archive }
}
