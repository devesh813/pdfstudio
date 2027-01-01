export function createReader({ $, clamp, getFocusIndex, setFocus, sheet, show, state, total }) {
  // Full-window reader. Render a single page and discard stale results.
  let readingPage = 0,
    readerVersion = 0,
    magnification = 1,
    pan = null
  function fitReader() {
    const viewport = $('viewport'),
      paper = $('large')
    const fit = Math.min(
      (viewport.clientWidth - 36) / paper.width,
      (viewport.clientHeight - 36) / paper.height,
    )
    paper.style.width = Math.max(1, paper.width * fit * magnification) + 'px'
    $('fitZoom').textContent = Math.round(magnification * 100) + '%'
  }
  async function readPage(i) {
    if (i < 0 || i >= state.pages.length) return
    readingPage = i
    const n = ++readerVersion
    if (!$('zoom').open) {
      $('zoom').showModal()
      $('fitZoom').focus()
    }
    $('zPrev').disabled = i === 0
    $('zNext').disabled = i + 1 === state.pages.length
    $('zCount').textContent = i + 1 + ' / ' + total()
    $('large').hidden = true
    $('zState').textContent = 'Rendering…'
    try {
      const c = await sheet(i, 175)
      if (n !== readerVersion) return
      c.id = 'large'
      $('large').replaceWith(c)
      $('zState').textContent = ''
      fitReader()
      $('viewport').scrollTo(0, 0)
    } catch {
      if (n === readerVersion) $('zState').textContent = 'Could not render this page.'
    }
  }
  function zoomBy(factor) {
    const v = $('viewport'),
      x = (v.scrollLeft + v.clientWidth / 2) / v.scrollWidth,
      y = (v.scrollTop + v.clientHeight / 2) / v.scrollHeight
    magnification = factor ? clamp(magnification * factor, 1, 5) : 1
    fitReader()
    v.scrollTo(x * v.scrollWidth - v.clientWidth / 2, y * v.scrollHeight - v.clientHeight / 2)
  }
  $('viewport').onpointerdown = (e) => {
    if (e.pointerType === 'touch') return
    const v = $('viewport')
    v.setPointerCapture(e.pointerId)
    pan = [e.clientX + v.scrollLeft, e.clientY + v.scrollTop]
  }
  $('viewport').onpointermove = (e) => {
    if (pan) $('viewport').scrollTo(pan[0] - e.clientX, pan[1] - e.clientY)
  }
  $('viewport').onlostpointercapture = () => (pan = null)
  $('zoom').onclose = () => {
    readerVersion++
    magnification = 1
    $('large').width = 1
    if (state.preview) {
      state.pos = readingPage
      show()
    } else setFocus(readingPage)
  }
  $('zNext').onclick = () => readPage(readingPage + 1)
  $('zPrev').onclick = () => readPage(readingPage - 1)
  $('fitZoom').onclick = () => zoomBy(0)
  $('plusZoom').onclick = () => zoomBy(1.25)
  $('minusZoom').onclick = () => zoomBy(0.8)
  window.addEventListener('keydown', (e) => {
    if (!$('zoom').open) return
    const action = {
      ArrowRight: 'zNext',
      ArrowLeft: 'zPrev',
      '+': 'plusZoom',
      '=': 'plusZoom',
      '-': 'minusZoom',
      0: 'fitZoom',
    }[e.key]
    if (action) {
      e.preventDefault()
      $(action).click()
    }
  })
  window.addEventListener('resize', () => {
    if ($('zoom').open) fitReader()
  })
  $('enlarge').onclick = () => readPage(getFocusIndex())
  $('fullPreview').onclick = () => readPage(state.pos)
}
