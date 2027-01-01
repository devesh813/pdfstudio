export function createDownloads({
  $,
  archive,
  lock,
  mb,
  message,
  output,
  sets,
  state,
  updateOptions,
  val,
}) {
  function download(blob, name) {
    let url = URL.createObjectURL(blob),
      a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }
  $('save').onclick = async () => {
    if (state.busy || !state.pages.length) return
    lock(true)
    message()
    let status = ''
    try {
      let groups = sets(),
        parts = [],
        over = [],
        target = val('qualityMode') === 'target'
      if (target && !(+val('limit') >= 0.01)) throw Error('Enter a limit of at least 0.01 MB.')
      for (let [i, ids] of groups.entries()) {
        let bytes = await output(ids, i + 1)
        if (target && bytes.length > +val('limit') * 1e6)
          over.push(i + 1 + ' (' + mb(bytes.length) + ')')
        parts.push(bytes)
      }
      let zip = ['each', 'split'].includes(val('scope')),
        blob = zip ? archive(parts) : new Blob(parts, { type: 'application/pdf' })
      let name =
        (val('filename')
          .trim()
          .replace(/\.pdf$/i, '')
          .replace(/[\\/:*?"<>|]/g, '_') || 'Document') + (zip ? '.zip' : '.pdf')
      status = (zip ? parts.length + ' PDFs in ZIP' : 'PDF') + ' · ' + mb(blob.size)
      if (over.length) {
        let note = 'Over the limit for PDF ' + over.join(', ') + '.'
        status = note + ' ' + status
        if (!confirm(note + ' Download anyway?')) {
          status = 'Cancelled. ' + status
          return
        }
      }
      download(blob, name)
      if (['all', 'each'].includes(val('scope'))) {
        exportedPages = state.pages
        exportSettings = documentSettings()
      }
    } catch (e) {
      status = 'Export failed. ' + e.message
    } finally {
      lock(false)
      updateOptions()
      $('result').hidden = false
      $('result').textContent = status
    }
  }
  let exportedPages = null,
    exportSettings = ''
  function documentSettings() {
    return JSON.stringify([val('format'), val('fit'), val('color'), $('numbering').checked])
  }
  window.addEventListener('beforeunload', (e) => {
    if (
      state.pages.length &&
      (state.busy || state.pages !== exportedPages || exportSettings !== documentSettings())
    ) {
      e.preventDefault()
      e.returnValue = true
    }
  })

  return { download }
}
