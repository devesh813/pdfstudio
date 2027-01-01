export function createNaming({ $, blobURL, canvas, decodeBytes, jpeg, paint, photos, state }) {
  let lastPage,
    token = 0,
    reading
  function heading(text) {
    let lines = text
      .split(/\n/)
      .map((t) => t.replace(/\s+/g, ' ').trim())
      .filter(
        (t) =>
          t.length >= 4 &&
          t.length < 130 &&
          /\p{L}{3}/u.test(t) &&
          !/^([\d .-]+|page \d|https?:|www\.|name:|roll no|email:)/i.test(t) &&
          !t.includes('@'),
      )
    let first = lines[0] || ''
    return first
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .slice(0, 9)
      .join(' ')
      .slice(0, 72)
      .replace(/[ ._-]+$/, '')
  }
  async function recognize(page) {
    let src = page.pdf ? page.obj.getViewport({ scale: 1 }) : page.obj,
      s = Math.min(1.8, 1550 / Math.max(src.width, src.height)),
      C = canvas(
        (page.rot % 180 ? src.height : src.width) * s,
        (page.rot % 180 ? src.width : src.height) * s,
      )
    let ctx = C.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, C.width, C.height)
    await paint(page, ctx, 0, 0, C.width, C.height)
    let img = await (await jpeg(C)).arrayBuffer()
    let lang = await new Response(
      new Blob([decodeBytes('__LANG__')]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer()
    let url = blobURL('__OCR__')
    try {
      return await new Promise((resolve) => {
        let worker = new Worker(url),
          done = (text) => {
            clearTimeout(timer)
            worker.terminate()
            resolve(heading(text))
          }
        let timer = setTimeout(() => done(''), 20000)
        worker.onmessage = (e) => done(e.data)
        worker.onerror = () => done('')
        worker.postMessage({ lang, img }, [lang, img])
      })
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  async function suggest(force = false) {
    let leading = state.pages
        .filter((p) => !p.blank)
        .flatMap(photos)
        .slice(0, 3),
      page = leading[0]
    if (!state.pages.length) state.manual = false
    if (state.manual || (!force && lastPage === page && page)) return
    lastPage = page
    let n = ++token
    let fallback = page?.file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') || ''
    if (
      !fallback ||
      /^(img|dsc|pxl|camera|photo|image|screenshot|whatsapp|scan|capture|document|untitled)[ \d_()-]*/i.test(
        fallback,
      )
    )
      fallback = page
        ? (page.pdf ? 'Document' : 'Photos') + ' ' + new Date().toISOString().slice(0, 10)
        : state.pages.length
          ? 'Blank pages'
          : 'Document'
    $('filename').value = fallback
    $('source').textContent = page ? 'Reading the first page locally…' : ''
    if (!page) return
    let title = page.heading
    if (!title) {
      try {
        if (!page.reading || force) page.reading = recognize(page)
        title = await page.reading
      } catch {}
    }
    if (n !== token || state.manual) return
    title = title || leading.find((q) => q.heading)?.heading
    $('filename').value = title || fallback
    $('source').textContent = title
      ? 'Suggested from your document · editable'
      : 'No clear heading found · editable'
  }
  $('filename').oninput = () => {
    state.manual = true
    token++
    $('source').textContent = 'Custom name'
  }
  $('auto').onclick = () => {
    state.manual = false
    suggest(true)
  }

  return { heading, suggest }
}
