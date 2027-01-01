export function createPhotos({ $, canvas, change, combined, paint, photos, state, val }) {
  let editIndex,
    photoIndex,
    sourceImage,
    handle,
    anchor,
    area,
    loadToken = 0
  const knobs = ['light', 'contrast', 'tilt']
  function adjusted(bitmap, angle, settings, region, limit) {
    const turn = angle % 180,
      W = turn ? bitmap.height : bitmap.width,
      H = turn ? bitmap.width : bitmap.height
    const s = Math.min(1, limit / Math.max(W, H)),
      w = W * s,
      h = H * s
    let c = canvas(Math.max(1, w * region.w), Math.max(1, h * region.h)),
      g = c.getContext('2d')
    g.fillStyle = 'white'
    g.fillRect(0, 0, c.width, c.height)
    let r = (settings.tilt * Math.PI) / 180,
      k = Math.cos(r) + Math.abs(Math.sin(r)) * Math.max(W / H, H / W)
    g.translate(w * (0.5 - region.x), h * (0.5 - region.y))
    g.rotate((angle * Math.PI) / 180 + r)
    g.imageSmoothingQuality = 'high'
    g.drawImage(
      bitmap,
      (-bitmap.width * s * k) / 2,
      (-bitmap.height * s * k) / 2,
      bitmap.width * s * k,
      bitmap.height * s * k,
    )
    g.resetTransform()
    let data = g.getImageData(0, 0, c.width, c.height),
      a = data.data,
      gray = settings.mode !== 'colour',
      scan = settings.mode === 'notes'
    let bg
    if (scan) {
      let small = canvas(
        Math.max(2, (c.width * 30) / Math.max(c.width, c.height)),
        Math.max(2, (c.height * 30) / Math.max(c.width, c.height)),
      )
      small.getContext('2d').drawImage(c, 0, 0, small.width, small.height)
      g.drawImage(small, 0, 0, c.width, c.height)
      bg = g.getImageData(0, 0, c.width, c.height).data
    }
    for (let i = 0; i < a.length; i += 4) {
      let v = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2]
      if (scan) v = 255 - 1.6 * (255 - Math.min(255, (260 * v) / Math.max(90, bg[i + 1])))
      for (let j = 0; j < 3; j++)
        a[i + j] =
          ((gray ? v : a[i + j]) - 128) * (1 + settings.contrast / 100) + 128 + settings.light * 2
    }
    g.putImageData(data, 0, 0)
    return c
  }
  function resetEditor() {
    knobs.forEach((id) => ($(id).value = 0))
    $('mode').value = 'colour'
    uncrop()
    redraw()
  }
  function uncrop() {
    area = { x: 0, y: 0, w: 1, h: 1 }
    anchor = null
  }
  function settings() {
    return { mode: val('mode'), light: +val('light'), contrast: +val('contrast'), tilt: +val('tilt') }
  }
  function redraw() {
    if (!sourceImage) return
    knobs.forEach((id) => ($(id + 'Num').textContent = val(id) + (id === 'tilt' ? '°' : '')))
    let p = photos(state.pages[editIndex])[photoIndex],
      c = adjusted(sourceImage, p.rot, settings(), { x: 0, y: 0, w: 1, h: 1 }, 960)
    c.id = 'picture'
    $('picture').replaceWith(c)
    overlay()
  }
  function overlay() {
    let f = $('cropFrame')
    Object.assign(f.style, {
      left: area.x * 100 + '%',
      top: area.y * 100 + '%',
      width: area.w * 100 + '%',
      height: area.h * 100 + '%',
    })
  }
  function point(e) {
    let r = $('stage').getBoundingClientRect()
    return ['X', 'Y'].map((axis, i) =>
      Math.max(0, Math.min(1, (e['client' + axis] - (i ? r.top : r.left)) / (i ? r.height : r.width))),
    )
  }
  $('stage').onpointerdown = (e) => {
    if (!sourceImage) return
    anchor = point(e)
    $('stage').setPointerCapture(e.pointerId)
  }
  $('stage').onpointermove = (e) => {
    if (!anchor) return
    let [x, y] = point(e),
      [u, v] = anchor
    area = { x: Math.min(x, u), y: Math.min(y, v), w: Math.abs(x - u), h: Math.abs(y - v) }
    overlay()
  }
  $('stage').onpointerup = $('stage').onpointercancel = () => {
    anchor = null
    if (area.w < 0.04 || area.h < 0.04) {
      uncrop()
      overlay()
    }
  }
  $('clearCrop').onclick = () => {
    uncrop()
    overlay()
  }
  $('resetPhoto').onclick = resetEditor
  for (let id of [...knobs, 'mode'])
    $(id).oninput = () => {
      cancelAnimationFrame(handle)
      handle = requestAnimationFrame(redraw)
    }
  async function startEdit(i, j = 0) {
    let n = ++loadToken
    editIndex = i
    photoIndex = j
    let parts = photos(state.pages[i])
    $('which').hidden = parts.length === 1
    $('which').replaceChildren(...parts.map((q, k) => new Option(k + 1 + ' · ' + q.name, k)))
    $('which').value = j
    $('apply').disabled = true
    $('editError').textContent = 'Opening photo…'
    if (!$('editor').open) $('editor').showModal()
    sourceImage?.close()
    sourceImage = null
    try {
      let b = await createImageBitmap(parts[j].file)
      if (n !== loadToken) {
        b.close()
        return
      }
      sourceImage = b
      resetEditor()
      $('editError').textContent = ''
      $('apply').disabled = false
    } catch {
      $('editError').textContent = 'This photo could not be decoded.'
    }
  }
  $('which').onchange = () => startEdit(editIndex, +val('which'))
  $('editor').onclose = () => {
    loadToken++
    sourceImage?.close()
    sourceImage = null
    cancelAnimationFrame(handle)
  }
  $('apply').onclick = async () => {
    let n = loadToken,
      i = editIndex,
      j = photoIndex,
      p = state.pages[i],
      parts = photos(p).slice(),
      old = parts[j]
    $('apply').disabled = true
    $('editError').textContent = 'Applying changes…'
    try {
      let c = adjusted(sourceImage, old.rot, settings(), area, Infinity)
      let blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'))
      if (!blob) throw Error('encode')
      let file = new File([blob], old.name, { type: 'image/png' }),
        t = canvas(260, 330)
      let pic = { name: old.name, file, obj: { file, width: c.width, height: c.height }, rot: 0 }
      await paint(pic, t.getContext('2d'), 0, 0, 260, 330)
      if (n !== loadToken || !$('editor').open) return
      pic.thumb = t.toDataURL()
      parts[j] = pic
      let next = state.pages.slice()
      next[i] = { ...(p.items ? combined(parts) : pic), marks: p.marks }
      $('editor').close()
      change(next)
    } catch {
      $('editError').textContent = 'Could not apply this edit. Try a smaller photo.'
    } finally {
      $('apply').disabled = false
    }
  }
  // Detect a brighter sheet against a darker desk. Leave ambiguous images untouched.
  function detectPaper(c) {
    const w = c.width,
      h = c.height,
      g = c.getContext('2d'),
      pixels = g.getImageData(0, 0, w, h).data
    const lum = (x, y) => {
      const i = 4 * (w * y + x)
      return 0.3 * pixels[i] + 0.59 * pixels[i + 1] + 0.11 * pixels[i + 2]
    }
    let edge = [],
      middle = []
    for (let y = 0; y < h; y += 3)
      for (let x = 0; x < w; x += 3) {
        if (x < 0.04 * w || x > 0.96 * w || y < 0.04 * h || y > 0.96 * h) edge.push(lum(x, y))
        if (x > 0.28 * w && x < 0.72 * w && y > 0.28 * h && y < 0.72 * h) middle.push(lum(x, y))
      }
    const median = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)]
    const dark = median(edge),
      light = median(middle)
    if (!(light - dark > 32)) return null
    let cols = new Uint32Array(w),
      rows = new Uint32Array(h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (lum(x, y) > (light + dark) / 2) {
          cols[x]++
          rows[y]++
        }
    const span = (a, n) => [a.findIndex((v) => v > n * 0.18), a.findLastIndex((v) => v > n * 0.18)]
    let [l, r] = span(cols, h),
      [t, b] = span(rows, w)
    if (r - l < 0.32 * w || b - t < 0.32 * h || l < 1 || t < 1 || r >= w - 1 || b >= h - 1) return null
    const x = Math.max(0, l / w - 0.009),
      y = Math.max(0, t / h - 0.009)
    return { x, y, w: Math.min(1, (r + 1) / w + 0.009) - x, h: Math.min(1, (b + 1) / h + 0.009) - y }
  }
  $('scanPage').onclick = () => {
    if (!sourceImage) return
    let page = photos(state.pages[editIndex])[photoIndex]
    const base = adjusted(
      sourceImage,
      page.rot,
      { ...settings(), mode: 'colour', light: 0, contrast: 0 },
      { x: 0, y: 0, w: 1, h: 1 },
      750,
    )
    const rect = detectPaper(base)
    if (rect) area = rect
    $('mode').value = 'notes'
    redraw()
    $('editError').textContent = rect
      ? 'Check the crop before applying.'
      : 'No clear paper edge. Drag to crop manually.'
  }

  return { startEdit }
}
