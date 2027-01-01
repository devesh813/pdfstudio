export function createExportJobs({
  pngCache,
  photos,
  compactPages,
  renderKey,
  $,
  PDFDocument,
  dimensions,
  hasInk,
  originalPDF,
  progress,
  sheet,
  state,
  val,
}) {
  // One generation per page selection, order and drawing settings. A click on
  // Download joins an in-flight job instead of starting another render.
  let generation = { jobs: new Map(), retained: 0 }
  function changeGeneration() {
    compactPages.prune(state.pages)
    pngCache.prune(state.pages.flatMap(photos).map((photo) => photo.file))

    for (const job of generation?.jobs.values() || []) job.cancel?.()

    generation = { jobs: new Map(), retained: 0 }
  }
  function cachedPDF(ids, mode, foreground = false) {
    const owner = generation,
      key = mode + ':' + ids.join(',')
    let job = owner.jobs.get(key)
    if (job) {
      if (foreground) job.foreground = true
      return job.promise
    }
    job = {
      foreground,
      check() {
        if (owner !== generation) throw Error('Document changed')
      },
    }
    const report = (n) => {
      job.check()
      if (job.foreground && state.busy) {
        progress(n, ids.length)
        $('save').textContent = 'Preparing ' + n + ' / ' + ids.length
      }
    }
    owner.jobs.set(key, job)
    job.promise = (
      mode === 'original'
        ? originalPDF(ids, job, report)
        : compressPDF(ids, 145, 0.78, job.check, report, compactPages)
    ).then(
      (bytes) => {
        job.check()
        // Keep at most 40 MiB for PDFs plus 16 MiB for compact pages and 8 MiB for PNGs, never persisted to disk.
        if (owner.retained + bytes.length <= 40 * 1024 * 1024) owner.retained += bytes.length
        else owner.jobs.delete(key)
        return bytes
      },
      (error) => {
        owner.jobs.delete(key)
        throw error
      },
    )
    return job.promise
  }

  async function compressPDF(ids, dpi, quality, check, report, cache) {
    const doc = await PDFDocument.create()
    for (const [j, i] of ids.entries()) {
      check()
      report(j + 1)
      const { w, h } = dimensions(state.pages[i]),
        dest = doc.addPage([w, h])
      if (state.pages[i].blank && !hasInk(state.pages[i])) continue
      const page = state.pages[i]
      // Target-size passes have their own DPI and quality. Never reuse them for Compact.
      const key = renderKey(i)
      let bytes = cache?.get(page, key)
      if (!bytes) {
        const c = await sheet(i, dpi)
        check()
        const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', quality))
        c.width = 1
        check()
        if (!blob) throw Error('Could not compress page ' + (i + 1))
        bytes = new Uint8Array(await blob.arrayBuffer())
        check()
        cache?.put(page, key, bytes)
      }
      const im = await doc.embedJpg(bytes)
      dest.drawImage(im, { x: 0, y: 0, width: w, height: h })
    }
    check()
    return doc.save()
  }
  async function output(ids, part) {
    const mode = val('qualityMode'),
      owner = generation
    if (mode === 'small') {
      const [a, b] = await Promise.all([cachedPDF(ids, 'original', true), cachedPDF(ids, 'small', true)])
      return b.length < a.length ? b : a
    }
    let best = await cachedPDF(ids, 'original', true)
    if (mode !== 'target') return best
    const limit = Math.floor(+val('limit') * 1e6)
    for (const [dpi, quality] of [
      [210, 0.88],
      [160, 0.79],
      [125, 0.7],
      [95, 0.6],
      [72, 0.5],
    ]) {
      if (best.length <= limit) break
      const bytes = await compressPDF(
        ids,
        dpi,
        quality,
        () => {
          if (owner !== generation) throw Error('Document changed')
        },
        (n) => {
          $('save').textContent = 'PDF ' + part + ' · ' + n + ' / ' + ids.length + ' · ' + dpi + ' dpi'
        },
      )
      if (bytes.length < best.length) best = bytes
    }
    return best
  }

  const currentJobs = () => generation

  return { currentJobs, cachedPDF, changeGeneration, output }
}
