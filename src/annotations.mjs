export function createAnnotations({
  $,
  change,
  clamp,
  decodeSig,
  lock,
  message,
  overlayMarks,
  paths,
  sheet,
  state,
  val,
}) {
  const board = $('board'),
    pad = $('pad')
  let marks = [],
    past = [],
    again = [],
    active = -1,
    basePage,
    markIndex,
    tool = 'move',
    gesture = null,
    strokes = [],
    writing = null
  const cloneMarks = () => structuredClone(marks)
  function saveStep(snapshot = cloneMarks()) {
    past.push(snapshot)
    if (past.length > 60) past.shift()
    again = []
  }
  function coords(c, e) {
    let r = c.getBoundingClientRect()
    return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]
  }
  function paintBoard() {
    if (!basePage) return
    let g = board.getContext('2d'),
      W = board.width,
      H = board.height
    g.drawImage(basePage, 0, 0)
    overlayMarks(board, marks, markIndex)
    let a = marks[active]
    if (a && !gesture) {
      g.save()
      g.setLineDash([9, 6])
      g.strokeStyle = '#6046ea'
      g.lineWidth = 2
      g.strokeRect(a.x * W - 4, a.y * H - 4, a.w * W + 8, a.h * H + 8)
      g.restore()
    }
    for (let id of ['removeMark', 'smaller', 'bigger']) $(id).disabled = !a
    $('backMark').disabled = !past.length
    $('forwardMark').disabled = !again.length
  }
  function choosePen(t) {
    tool = t
    gesture = null
    if (t !== 'move') active = -1
    document.querySelectorAll('[data-pen]').forEach((b) => b.classList.toggle('on', b.dataset.pen === t))
    board.style.cursor = t === 'move' ? 'move' : 'crosshair'
    $('markHint').textContent =
      t === 'move'
        ? 'Drag to position. Use − and + to resize.'
        : t === 'ink'
          ? 'Hold and drag to draw.'
          : 'Drag across the page to mark an area.'
    paintBoard()
  }
  document.querySelectorAll('[data-pen]').forEach((b) => (b.onclick = () => choosePen(b.dataset.pen)))
  async function annotate(i) {
    if (state.busy) return
    lock(true)
    try {
      markIndex = i
      active = -1
      past = []
      again = []
      marks = structuredClone(state.pages[i].marks || [])
      basePage = await sheet(i, 135, state.pages[i], false)
      board.width = basePage.width
      board.height = basePage.height
      $('pageTitle').textContent = 'Page ' + (i + 1) + ' · Sign & annotate'
      choosePen('move')
      $('markup').showModal()
    } catch (e) {
      message('Could not open the page. ' + e.message)
    } finally {
      lock(false)
    }
  }
  function shape(lines, kind, color) {
    let l = 1,
      t = 1,
      r = 0,
      b = 0
    for (let line of lines)
      for (let [x, y] of line) {
        l = Math.min(l, x)
        r = Math.max(r, x)
        t = Math.min(t, y)
        b = Math.max(b, y)
      }
    let w = Math.max(0.002, r - l),
      h = Math.max(0.002, b - t)
    return {
      kind,
      color,
      x: l,
      y: t,
      w,
      h,
      lines: lines.map((line) => line.map(([x, y]) => [(x - l) / w, (y - t) / h])),
    }
  }
  function center(a) {
    a.x = (1 - a.w) / 2
    a.y = (1 - a.h) / 2
    saveStep()
    active = marks.push(a) - 1
    choosePen('move')
  }
  function position(a, x, y) {
    a.x = clamp(x, 0, 1 - a.w)
    a.y = clamp(y, 0, 1 - a.h)
  }
  board.onpointerdown = (e) => {
    if (gesture || e.button !== 0) return
    let [x, y] = coords(board, e)
    board.setPointerCapture(e.pointerId)
    if (tool === 'move') {
      active = marks.findLastIndex(
        (a) => x >= a.x - 0.01 && x <= a.x + a.w + 0.01 && y >= a.y - 0.01 && y <= a.y + a.h + 0.01,
      )
      if (active < 0) return paintBoard()
    }
    gesture = { x, y, id: e.pointerId, old: cloneMarks(), line: [[x, y]], color: val('inkColor') }
    if (tool !== 'move') active = marks.length
  }
  board.onpointermove = (e) => {
    let s = gesture
    if (!s || s.id !== e.pointerId) return
    let [x, y] = coords(board, e),
      a = s.old[active]
    if (tool === 'move') position(marks[active], a.x + x - s.x, a.y + y - s.y)
    else if (tool === 'ink' || tool === 'line') {
      if (tool === 'ink') s.line.push([x, y])
      else s.line[1] = [x, y]
      marks[active] = shape([s.line], tool, s.color)
    } else
      marks[active] = {
        kind: tool,
        x: Math.min(s.x, x),
        y: Math.min(s.y, y),
        w: Math.abs(x - s.x),
        h: Math.abs(y - s.y),
        color: s.color,
      }
    paintBoard()
  }
  board.onpointerup = (e) => {
    if (!gesture || gesture.id !== e.pointerId) return
    let s = gesture
    gesture = null
    if (marks[active]) saveStep(s.old)
    else active = -1
    paintBoard()
  }
  board.onpointercancel = () => {
    if (gesture) marks = gesture.old
    gesture = null
    active = -1
    paintBoard()
  }
  function resizeMark(f) {
    let a = marks[active]
    if (!a) return
    saveStep()
    let x = a.x + a.w / 2,
      y = a.y + a.h / 2,
      k = clamp(f, 0.018 / Math.max(0.02, a.w, a.h), 0.98 / Math.max(0.02, a.w, a.h))
    a.w *= k
    a.h *= k
    position(a, x - a.w / 2, y - a.h / 2)
    paintBoard()
  }
  $('smaller').onclick = () => resizeMark(0.85)
  $('bigger').onclick = () => resizeMark(1.17)
  $('removeMark').onclick = () => {
    if (active >= 0) {
      saveStep()
      marks.splice(active, 1)
      active = -1
      paintBoard()
    }
  }
  function rewind(a, b) {
    if (a.length) {
      b.push(cloneMarks())
      marks = a.pop()
      active = -1
      paintBoard()
    }
  }
  $('backMark').onclick = () => rewind(past, again)
  $('forwardMark').onclick = () => rewind(again, past)
  $('discardMark').onclick = () => $('markup').close()
  $('applyMark').onclick = () => {
    let a = state.pages.slice()
    a[markIndex] = { ...a[markIndex], marks: cloneMarks() }
    $('markup').close()
    change(a)
  }
  $('markup').onclose = () => {
    basePage = null
    marks = []
    past = []
    again = []
  }
  $('textOpen').onclick = () => {
    $('words').value = ''
    $('typeBox').showModal()
    $('words').focus()
  }
  $('exitType').onclick = () => $('typeBox').close()
  $('placeType').onclick = () => {
    let text = val('words').trim()
    if (!text) return
    let lines = text.split('\n'),
      g = board.getContext('2d')
    g.font = '100px Arial, sans-serif'
    let widest = Math.max(...lines.map((l) => g.measureText(l).width)),
      ratio = board.width / board.height
    let k = Math.min(0.028, (0.94 * 100) / widest, 0.9 / (lines.length * 1.24 * ratio))
    center({
      kind: 'text',
      text,
      w: (widest * k) / 100,
      h: k * lines.length * 1.24 * ratio,
      color: val('inkColor'),
    })
    $('typeBox').close()
  }
  function paintPad() {
    let g = pad.getContext('2d')
    g.clearRect(0, 0, pad.width, pad.height)
    g.lineWidth = 5
    g.strokeStyle = val('inkColor')
    paths(g, strokes, 0, 0, pad.width, pad.height)
    $('strokeUndo').disabled = $('place').disabled = !strokes.some((line) => line.length > 1)
  }
  $('signOpen').onclick = () => {
    strokes = []
    writing = null
    paintPad()
    $('signature').showModal()
  }
  $('signature').onclose = () => {
    strokes = []
    writing = null
    paintPad()
  }
  pad.onpointerdown = (e) => {
    if (writing !== null || e.button !== 0) return
    writing = e.pointerId
    pad.setPointerCapture(writing)
    strokes.push([coords(pad, e)])
    paintPad()
  }
  pad.onpointermove = (e) => {
    if (e.pointerId !== writing) return
    let list = e.getCoalescedEvents?.() || []
    for (let event of list.length ? list : [e]) strokes.at(-1).push(coords(pad, event))
    paintPad()
  }
  pad.onpointercancel = pad.onpointerup = () => {
    writing = null
  }
  $('wipe').onclick = () => {
    strokes = []
    paintPad()
  }
  $('strokeUndo').onclick = () => {
    strokes.pop()
    paintPad()
  }
  $('exitPad').onclick = () => $('signature').close()
  $('place').onclick = () => {
    let a = shape(strokes, 'sign', val('inkColor'))
    let ratio = (((pad.height * a.h) / (pad.width * a.w)) * board.width) / board.height
    a.w = Math.min(0.3, 0.3 / ratio)
    a.h = a.w * ratio
    center(a)
    $('signature').close()
  }
  let sigOriginal = null
  function sigPreview() {
    if (!sigOriginal) return
    let c = $('sigPreview'),
      g = c.getContext('2d'),
      im = sigOriginal,
      k = Math.min(1, 1750 / Math.max(im.width, im.height))
    c.width = Math.max(1, Math.round(im.width * k))
    c.height = Math.max(1, Math.round(im.height * k))
    g.drawImage(im, 0, 0, c.width, c.height)
    let a = g.getImageData(0, 0, c.width, c.height),
      pixels = a.data,
      left = c.width,
      top = c.height,
      right = -1,
      bottom = -1
    for (let i = 0; i < pixels.length; i += 4) {
      if ($('paperOff').checked) {
        let shade = Math.min(pixels[i], pixels[i + 1], pixels[i + 2])
        pixels[i + 3] *= Math.max(0, Math.min(1, (230 - shade) / 95))
      }
      if (pixels[i + 3] > 15) {
        let x = (i / 4) % c.width,
          y = Math.floor(i / 4 / c.width)
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    }
    $('useImage').disabled = right < 0
    $('sigError').textContent = right < 0 ? 'No ink detected. Try keeping the background.' : ''
    if (right < 0) return
    let w = right - left + 1,
      h = bottom - top + 1
    c.width = w
    c.height = h
    g.putImageData(a, -left, -top)
  }
  $('pickSig').onclick = () => $('sigFile').click()
  $('paperOff').onchange = sigPreview
  $('sigFile').onchange = async (e) => {
    let f = e.target.files[0]
    e.target.value = ''
    if (!f) return
    try {
      sigOriginal?.close()
      sigOriginal = await createImageBitmap(f)
      $('paperOff').checked = true
      sigPreview()
      $('importDialog').showModal()
    } catch {
      $('sigMsg').textContent = 'Unable to read that image. Choose a PNG, JPG or WebP file.'
    }
  }
  $('importDialog').onclose = () => {
    sigOriginal?.close()
    sigOriginal = null
    $('sigPreview').width = 1
  }
  $('useImage').onclick = async () => {
    let c = $('sigPreview'),
      image = c.toDataURL(),
      ratio = ((c.height / c.width) * board.width) / board.height
    await decodeSig(image)
    let w = Math.min(0.31, 0.3 / ratio)
    center({ kind: 'image', w, h: w * ratio, image, color: '#000' })
    $('importDialog').close()
    $('signature').close()
  }

  return { annotate }
}
