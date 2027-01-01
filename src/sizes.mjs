export function createSizes({
  $,
  cachedPDF,
  changeGeneration,
  currentJobs,
  dimensions,
  hasInk,
  photos,
  picks,
  state,
  total,
  val,
}) {
  let sizeTimer,
    lastSizes = '',
    objectIds = new WeakMap(),
    serial = 0
  function sets() {
    let all = state.pages.map((p, i) => i),
      mode = val('scope')
    if (mode === 'each') return all.map((i) => [i])
    if (mode === 'picked') {
      let chosen = all.filter((i) => picks.has(state.pages[i]))
      if (!chosen.length) throw Error('Select pages using the checkboxes first.')
      return [chosen]
    }
    if (mode !== 'range' && mode !== 'split') return [all]
    let parts = val('ranges')
      .split(',')
      .map((t) => {
        let match = t.trim().match(/^(\d+)\s*(?:-\s*(\d+))?$/)
        if (!match) throw Error('Use page numbers and ranges like 1-3, 5.')
        let start = Number(match[1]),
          end = Number(match[2] || match[1])
        if (start < 1 || end < start || end > total())
          throw Error('Use increasing ranges between 1 and ' + total() + '.')
        return Array.from({ length: end - start + 1 }, (_, i) => i + start - 1)
      })
    return mode === 'range' ? [parts.flat()] : parts
  }
  function scheduleSizes(force = false) {
    const opts = $('qualityMode').options
    if (!opts) return
    let groups,
      zip = ['split', 'each'].includes(val('scope'))
    try {
      if (state.pages.length) groups = sets()
    } catch {}
    let key = groups
      ? JSON.stringify([
          zip,
          groups,
          groups.map((ids) =>
            ids.map((i) => {
              let page = state.pages[i]
              if (!objectIds.has(page)) objectIds.set(page, ++serial)
              return objectIds.get(page)
            }),
          ),
          val('format'),
          val('fit'),
          val('color'),
          $('numbering').checked,
        ])
      : ''
    if (key === lastSizes && !force) return
    clearTimeout(sizeTimer)
    lastSizes = key
    changeGeneration()
    const owner = currentJobs()
    let size = (n) =>
      n < 1e3 ? n + ' B' : n < 1e6 ? (n / 1e3).toFixed(1) + ' KB' : (n / 1e6).toFixed(2) + ' MB'
    function display(a, b) {
      opts[0].textContent = 'Original quality' + (a ? ' · ' + a : '')
      opts[1].textContent = 'Compact' + (b ? ' · ' + b : '')
      $('sizePair').hidden = !groups
      $('sizePair').textContent = groups
        ? (zip ? 'PDFs total · ' : '') + 'Original ' + a + '   /   Compact ' + b
        : ''
    }
    if (groups && groups.reduce((n, ids) => n + ids.length, 0) > 40) {
      display('on export', 'on export')
      $('sizePair').textContent = 'Large project · click to calculate sizes'
      $('sizePair').onclick = () => {
        scheduleSizes(true)
      }
      if (!force) return
    }
    $('sizePair').onclick = null
    if (!groups) return display('', '')
    display('…', '…')
    sizeTimer = setTimeout(async () => {
      let a = 0,
        b = 0,
        done = false
      try {
        for (const ids of groups) {
          if (owner !== currentJobs()) return
          const building = cachedPDF(ids, 'original')
          // Overlap worker assembly and preview rendering on modest projects only.
          // Defer high-resolution scans on memory-constrained devices.
          const overlap =
            groups.length === 1 &&
            ids.length <= 12 &&
            (navigator.deviceMemory ?? 4) >= 4 &&
            ids.every((i) => {
              const p = state.pages[i],
                { w, h } = dimensions(p)
              return (
                w * h < 1100000 &&
                !hasInk(p) &&
                (p.pdf || p.blank || photos(p).every((q) => q.obj.width * q.obj.height <= 12500000))
              )
            })
          const early = overlap ? cachedPDF(ids, 'small') : null
          early?.catch(() => {}) // Original may fail or this generation may be cancelled first.
          const original = await building
          if (owner !== currentJobs()) return
          a += original.length
          if (groups.length === 1) {
            display(size(a), '…')
            done = true
          }
          const compact = await (early || cachedPDF(ids, 'small'))
          if (owner !== currentJobs()) return
          b += Math.min(original.length, compact.length)
        }
        display(size(a), '≈ ' + size(b))
      } catch {
        if (owner === currentJobs()) {
          display(done ? size(a) : 'unavailable', 'unavailable')
          lastSizes = ''
        }
      }
    }, 140)
  }

  function updateOptions() {
    scheduleSizes()
    let mode = val('scope'),
      q = val('qualityMode')
    $('rangeBox').hidden = !['split', 'range'].includes(mode)
    $('rangeHint').textContent =
      mode === 'split'
        ? 'Each comma starts a new PDF. Only listed pages are included.'
        : 'One PDF in the order entered.'
    $('targetBox').hidden = q !== 'target'
    $('loss').hidden = q === 'original'
    $('save').textContent = ['split', 'each'].includes(mode) ? '↓  Download ZIP' : '↓  Download PDF'
    $('result').hidden = true
  }
  for (let k of ['scope', 'qualityMode', 'limit', 'ranges']) $(k).oninput = updateOptions

  return { updateOptions, sets, scheduleSizes }
}
