export function createControls({
  $,
  canvas,
  change,
  combined,
  message,
  photos,
  picks,
  render,
  sheet,
  show,
  state,
  syncSelection,
  updateOptions,
  val,
}) {
  let draft
  $('combine').onclick = async () => {
    let selected = state.pages.filter((p) => picks.has(p))
    if (selected.length < 2) return
    if (selected.some((p) => p.marks?.length))
      return message('Combine photos before signing them. Remove marks first or undo the annotation.')
    draft = combined(selected.flatMap(photos))
    $('plan').textContent =
      draft.items.length +
      ' photos on ' +
      (val('format') === 'keep' ? 'A4' : val('format')) +
      ' · replaces the first selected page. Other pages stay in order.'
    $('confirmGroup').disabled = true
    $('draft').replaceChildren('Preparing preview…')
    $('groupDialog').showModal()
    try {
      let C = await sheet(0, 90, draft, false)
      $('draft').replaceChildren(C)
      $('confirmGroup').disabled = false
    } catch {
      $('draft').textContent = 'Preview failed. Cancel and try fewer photos.'
    }
  }
  $('cancelGroup').onclick = () => $('groupDialog').close()
  $('confirmGroup').onclick = () => {
    let next = [],
      added = false
    for (let p of state.pages) {
      if (!picks.has(p)) next.push(p)
      else if (!added) {
        next.push(draft)
        added = true
      }
    }
    $('groupDialog').close()
    change(next)
  }
  function splitGroup(i) {
    if (state.pages[i].marks?.length) return message('Remove marks on this group before separating it.')
    let a = state.pages.slice()
    a.splice(i, 1, ...a[i].items.map((p) => ({ ...p })))
    change(a)
  }
  window.addEventListener('keydown', (e) => {
    if (
      e.target.matches('input,textarea,select') ||
      document.querySelector('dialog[open]') ||
      state.busy
    )
      return
    if (e.ctrlKey || e.metaKey) {
      const action = { a: 'all', s: 'save', o: 'choose' }[e.key.toLowerCase()]
      if (action) {
        e.preventDefault()
        if (action === 'choose' || state.pages.length) $(action).click()
        return
      }
    }
    if (e.key === 'Delete' && !state.preview && state.pages.length) {
      e.preventDefault()
      $(picks.size ? 'bulkDelete' : 'removePage').click()
      return
    }
    if (e.key === 'Escape') {
      picks.clear()
      syncSelection()
    }
    if ((e.metaKey || e.ctrlKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
      e.preventDefault()
      ;(e.shiftKey || e.key.toLowerCase() === 'y' ? $('redo') : $('undo')).click()
    }
  })
  $('clear').onclick = () => change([])
  $('look').onclick = () => {
    state.preview = true
    render()
  }
  $('organize').onclick = () => {
    state.preview = false
    render()
  }
  $('prev').onclick = () => {
    state.pos--
    show()
  }
  $('next').onclick = () => {
    state.pos++
    show()
  }
  for (let id of ['format', 'color', 'fit']) $(id).onchange = () => render()
  $('help').onclick = () => $('info').showModal()
  $('blank').onclick = () => {
    let C = canvas(210, 297)
    change([...state.pages, { blank: true, rot: 0, name: 'Blank page', thumb: C.toDataURL() }])
    $('grid').lastElementChild?.scrollIntoView({ block: 'nearest' })
  }
  $('bulkDelete').onclick = () => change(state.pages.filter((p) => !picks.has(p)))
  $('bulkRotate').onclick = () =>
    change(
      state.pages.map((p) =>
        !picks.has(p)
          ? p
          : p.items
            ? { ...combined(p.items.map((t) => ({ ...t, rot: (t.rot + 90) % 360 }))), marks: p.marks }
            : { ...p, rot: (p.rot + 90) % 360 },
      ),
    )
  $('extract').onclick = () => {
    $('scope').value = 'picked'
    updateOptions()
    $('save').click()
  }

  return { splitGroup }
}
