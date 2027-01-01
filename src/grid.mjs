export function createGrid({
  renderKey,
  $,
  annotate,
  boxes,
  change,
  combined,
  dimensions,
  future,
  hasInk,
  history,
  isPhoto,
  message,
  move,
  picks,
  pictureDraw,
  saving,
  scheduleSizes,
  sheet,
  splitGroup,
  startEdit,
  state,
  suggest,
  total,
  updateOptions,
  val,
}) {
  function stats() {
    $('count').textContent = total() + ' page' + (total() === 1 ? '' : 's')
    $('hint').textContent =
      val('color') === 'Original'
        ? 'Photos keep their aspect ratio. PDF text stays selectable.'
        : 'Grayscale converts PDF pages to images. Text will no longer be searchable.'
    let low = []
    state.pages.forEach((p, i) => {
      if (p.blank || p.pdf) return
      let ppi = Math.min(...boxes(p).map((cell) => pictureDraw(cell, dimensions(p).h).ppi))
      if (ppi < 150) low.push('Page ' + (i + 1) + ' · ' + ppi + ' ppi')
    })
    $('quality').hidden = !low.length
    $('quality').textContent =
      low.join(' / ') +
      '. These photos may look soft. Choose “Limit size for sharpness” or use higher-resolution originals.'
  }
  let revision = 0,
    drag = -1
  async function show() {
    const id = ++revision
    $('side').textContent = 'Page ' + (state.pos + 1) + ' of ' + total()
    $('prev').disabled = !state.pos
    $('next').disabled = state.pos >= total() - 1
    try {
      let C = await sheet(state.pos, 105)
      if (id === revision) {
        C.id = 'paper'
        $('paper').replaceWith(C)
      }
    } catch (e) {
      message('Could not preview this page. ' + e.message)
    }
  }
  function render() {
    updateOptions()
    revision++
    $('redo').disabled = !future.length
    syncSelection()
    stats()
    suggest()
    saving()
    let empty = !state.pages.length
    $('num').textContent = state.pages.length
    $('undo').disabled = !history.length
    for (let key of ['save', 'look']) $(key).disabled = empty
    for (let key of ['add', 'tools']) $(key).hidden = empty
    $('drop').hidden = $('sample').hidden = !empty
    $('preview').hidden = !state.preview
    $('grid').hidden = empty || state.preview
    $('organize').classList.toggle('active', !state.preview)
    $('look').classList.toggle('active', state.preview)
    const grid = $('grid')
    const active = new Set(state.pages)
    for (const [page, entry] of tiles) {
      if (!active.has(page)) {
        entry.tile.remove()
        tiles.delete(page)
      }
    }
    if (state.preview) return show()
    state.pages.forEach((page, i) => {
      let entry = tiles.get(page)
      if (!entry) {
        entry = makeTile(page)
        tiles.set(page, entry)
      }
      const { tile, img, box, caption } = entry
      if (grid.children[i] !== tile) grid.insertBefore(tile, grid.children[i] || null)
      if (entry.index !== i) {
        entry.index = i
        box.value = i
        box.setAttribute('aria-label', 'Select page ' + (i + 1))
        caption.textContent = i + 1 + ' · ' + page.name
      }
      box.checked = picks.has(page)
      tile.classList.toggle('chosen', box.checked)
      tile.classList.toggle('current', i === focusIndex && picks.size < 2)
      const ink = hasInk(page),
        key = page.items || ink ? renderKey(i) : 'thumb'
      if (entry.key === key) return
      entry.key = key
      img.alt = page.name
      img.style.transform = ink
        ? 'none'
        : 'rotate(' + page.rot + 'deg) scale(' + (page.rot % 180 ? 0.8 : 1) + ')'
      if (key === 'thumb') img.src = page.thumb
      else
        sheet(i, 36, page)
          .then((C) => {
            if (entry.key === key && tiles.get(page) === entry) img.src = C.toDataURL()
          })
          .catch(() => {
            if (entry.key === key) img.alt = 'View PDF preview'
          })
    })
  }
  const tiles = new Map()
  function makeTile(page) {
    const tile = document.createElement('div')
    tile.className = 'tile'
    tile.draggable = true
    tile.innerHTML = '<img draggable="false"><p></p><div class="actions"></div>'
    const img = tile.firstChild,
      caption = tile.querySelector('p')
    const select = document.createElement('label'),
      box = document.createElement('input')
    // Events must use the current index even when the node has moved.
    const entry = { tile, img, caption, box }
    caption.title = page.name
    tile.tabIndex = 0
    tile.onclick = (e) => {
      if (!e.target.closest('label,input')) choosePage(entry.index)
    }
    tile.onkeydown = (e) => {
      if (e.target === tile && e.key === 'Enter') choosePage(entry.index)
    }
    img.ondblclick = () => $('enlarge').click()
    box.type = 'checkbox'
    box.className = 'pick'
    box.onchange = () => {
      if (box.checked) picks.add(page)
      else picks.delete(page)
      syncSelection()
    }
    select.append(box, page.items ? 'Group' : page.pdf ? 'PDF' : page.blank ? 'Blank' : 'Photo')
    tile.prepend(select)
    tile.ondragstart = (e) => {
      drag = entry.index
      e.dataTransfer.setData('text/plain', String(drag))
    }
    tile.ondragend = () => (drag = -1)
    tile.ondragover = (e) => {
      e.preventDefault()
      tile.classList.add('over')
    }
    tile.ondragleave = () => tile.classList.remove('over')
    tile.ondrop = (e) => {
      tile.classList.remove('over')
      if (drag >= 0) {
        e.preventDefault()
        e.stopPropagation()
        move(drag, entry.index)
        drag = -1
      }
    }
    return entry
  }
  function syncSelection() {
    if (val('scope') === 'picked') scheduleSizes()
    setFocus(
      picks.size === 1
        ? state.pages.indexOf([...picks][0])
        : state.pages.includes(focused)
          ? state.pages.indexOf(focused)
          : focusIndex,
    )
    let available = state.pages
    $('combineBar').hidden = state.preview || !available.length
    $('pickText').textContent = picks.size ? picks.size + ' selected' : 'Select pages'
    $('combine').hidden = state.pages.filter(isPhoto).length < 2
    $('combine').disabled = picks.size < 2 || ![...picks].every(isPhoto)
    for (let k of ['bulkDelete', 'bulkRotate', 'extract']) $(k).hidden = !picks.size
    $('all').textContent = picks.size === available.length ? 'Deselect all' : 'Select all'
    $('unpick').hidden = picks.size === 0 || picks.size === available.length
    document.querySelectorAll('.pick').forEach((check) => {
      check.checked = picks.has(state.pages[+check.value])
      check.closest('.tile').classList.toggle('chosen', check.checked)
    })
  }
  $('all').onclick = () => {
    let list = state.pages,
      all = list.length === picks.size
    picks.clear()
    if (!all) list.forEach((p) => picks.add(p))
    syncSelection()
  }
  $('unpick').onclick = () => {
    picks.clear()
    syncSelection()
  }
  let focused = null,
    focusIndex = 0
  function setFocus(i) {
    focusIndex = Math.max(0, Math.min(i, state.pages.length - 1))
    focused = state.pages[focusIndex]
    $('strip').hidden = state.preview || !focused || picks.size > 1
    document
      .querySelectorAll('#grid .tile')
      .forEach((t, k) => t.classList.toggle('current', k === focusIndex && picks.size < 2))
    if (!focused) return
    $('currentLabel').textContent = 'Page ' + (focusIndex + 1) + ' / ' + total()
    $('editCurrent').hidden = !isPhoto(focused)
    $('splitCurrent').hidden = !focused.items
    $('earlier').disabled = !focusIndex
    $('later').disabled = focusIndex === total() - 1
  }
  function choosePage(i) {
    picks.clear()
    setFocus(i)
    syncSelection()
  }
  $('editCurrent').onclick = () => startEdit(focusIndex)
  $('signCurrent').onclick = () => annotate(focusIndex)
  $('splitCurrent').onclick = () => splitGroup(focusIndex)
  $('duplicatePage').onclick = () => {
    let next = state.pages.slice()
    next.splice(focusIndex + 1, 0, { ...focused })
    change(next)
  }
  $('removePage').onclick = () => change(state.pages.filter((p) => p !== focused))
  $('turnPage').onclick = () => {
    let p = focused
    change(
      state.pages.map((q) =>
        q !== p
          ? q
          : q.items
            ? {
                ...combined(q.items.map((pic) => ({ ...pic, rot: (pic.rot + 90) % 360 }))),
                marks: q.marks,
              }
            : { ...q, rot: (q.rot + 90) % 360 },
      ),
    )
  }
  $('earlier').onclick = () => move(focusIndex, focusIndex - 1)
  $('later').onclick = () => move(focusIndex, focusIndex + 1)

  return { render, show, syncSelection, getFocusIndex: () => focusIndex, setFocus }
}
