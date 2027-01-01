export function createDrafts({
  replaceWorkspace,
  $,
  canvas,
  decodeSig,
  lock,
  message,
  paint,
  pdf,
  render,
  state,
  val,
}) {
  let db,
    saveTimer,
    restoring = false,
    saveID = 0
  const fields = ['filename', 'format', 'color', 'fit', 'qualityMode', 'limit', 'ranges', 'scope']
  function theme(dark) {
    document.documentElement.classList.toggle('dark', dark)
    $('theme').textContent = dark ? '☀ Light' : '☾ Dark'
    try {
      localStorage.setItem('studio-theme', dark ? 'dark' : 'light')
    } catch {}
  }
  $('theme').onclick = () => theme(!document.documentElement.classList.contains('dark'))
  function snapshot() {
    const files = [],
      ix = new Map()
    function pageData(p) {
      let { name, rot, blank, marks, heading } = p,
        x = { name, rot, blank, marks, heading }
      if (p.items) x.items = p.items.map(pageData)
      else if (!p.blank) {
        if (!ix.has(p.file)) {
          ix.set(p.file, files.length)
          files.push(p.file)
        }
        x.id = ix.get(p.file)
        x.num = p.pdf ? p.obj.pageNumber : 0
      }
      return x
    }
    return {
      files,
      records: state.pages.map(pageData),
      prefs: Object.fromEntries(fields.map((k) => [k, val(k)])),
      numbers: $('numbering').checked,
      manual: state.manual,
    }
  }
  function transaction(action, data) {
    return new Promise((resolve, reject) => {
      let tx = db.transaction('work', action === 'get' ? 'readonly' : 'readwrite'),
        s = tx.objectStore('work')
      let r = action === 'get' ? s.get(1) : action === 'del' ? s.delete(1) : s.put(data, 1)
      tx.oncomplete = () => resolve(r.result)
      tx.onabort = () => reject(tx.error)
      tx.onerror = () => reject(tx.error)
    })
  }
  function saving() {
    if (restoring || !db || !$('autosave').checked) return
    let id = ++saveID
    clearTimeout(saveTimer)
    $('saved').textContent = 'Saving…'
    saveTimer = setTimeout(async () => {
      try {
        await transaction(state.pages.length ? 'put' : 'del', snapshot())
        if (id === saveID)
          $('saved').textContent = state.pages.length ? 'Draft saved locally' : 'No saved draft'
      } catch {
        if (id === saveID) $('saved').textContent = 'Save failed · export before closing'
      }
    }, 350)
  }
  async function recover(data) {
    restoring = true
    lock(true)
    try {
      let docs = new Map()
      async function hydrate(x) {
        for (let a of x.marks || []) if (a.kind === 'image') await decodeSig(a.image)
        if (x.items) {
          let items = []
          for (let child of x.items) items.push(await hydrate(child))
          return { ...x, items }
        }
        if (x.blank) return { ...x, thumb: canvas(100, 141).toDataURL() }
        let file = data.files[x.id],
          p = { ...x, file, pdf: !!x.num }
        if (x.num) {
          if (!docs.has(x.id))
            docs.set(
              x.id,
              await pdf.getDocument({
                data: new Uint8Array(await file.arrayBuffer()),
                isEvalSupported: false,
                useSystemFonts: true,
              }).promise,
            )
          p.obj = await docs.get(x.id).getPage(x.num)
        } else {
          let bitmap = await createImageBitmap(file)
          p.obj = { file, width: bitmap.width, height: bitmap.height }
          bitmap.close()
        }
        let c = canvas(260, 330)
        await paint({ ...p, rot: 0 }, c.getContext('2d'), 0, 0, 260, 330)
        p.thumb = c.toDataURL()
        return p
      }
      let next = []
      for (let item of data.records) {
        message('Restoring page ' + (next.length + 1) + ' of ' + data.records.length)
        next.push(await hydrate(item))
      }
      for (let k of fields) $(k).value = data.prefs[k]
      if (val('scope') === 'picked') $('scope').value = 'all'
      $('numbering').checked = data.numbers
      state.manual = true
      $('autosave').disabled = false
      $('autosave').checked = true
      $('saved').textContent = 'Draft restored'
      $('recovery').hidden = true
      $('resume').onclick = null
      replaceWorkspace(next)
    } catch {
      message('Could not restore the draft. The saved copy is still available.')
    } finally {
      restoring = false
      lock(false)
    }
  }
  async function initLocal() {
    try {
      theme(localStorage.getItem('studio-theme') === 'dark')
    } catch {}
    try {
      db = await new Promise((resolve, reject) => {
        let req = indexedDB.open('pdf-studio-09', 1)
        req.onupgradeneeded = () => req.result.createObjectStore('work')
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
      let draft = await transaction('get')
      $('autosave').disabled = false
      if (draft?.records?.length) {
        $('recovery').hidden = false
        $('restoreCount').textContent = 'Saved draft · ' + draft.records.length + ' pages'
        $('resume').onclick = () => {
          if (
            !state.busy &&
            (!state.pages.length || confirm('Replace the current workspace with the saved draft?'))
          )
            recover(draft)
        }
        $('autosave').disabled = true
      }
    } catch {
      $('saved').textContent = 'Local storage unavailable'
    }
  }
  async function forget() {
    clearTimeout(saveTimer)
    saveID++
    try {
      await transaction('del')
      $('recovery').hidden = true
      $('autosave').disabled = false
      $('autosave').checked = false
      $('saved').textContent = 'No saved draft'
      $('resume').onclick = null
    } catch {
      $('saved').textContent = 'Could not delete the saved draft'
    }
  }
  $('forget').onclick = () => {
    if (confirm('Delete the saved local draft?')) forget()
  }
  $('autosave').onchange = () => {
    if ($('autosave').checked) saving()
    else forget()
  }
  $('numbering').onchange = () => render()
  for (let k of fields) $(k).addEventListener('input', saving)

  return { saving, initLocal }
}
