export function createOriginal({
  pngCache,
  $,
  assemble,
  boxes,
  dimensions,
  hasInk,
  inkLayer,
  jpeg,
  pictureDraw,
  placement,
  sheet,
  state,
  val,
}) {
  async function originalPDF(ids, job, report) {
    const sheets = [],
      gray = val('color') === 'Grayscale',
      keep = val('format') === 'keep'
    for (const index of ids) {
      job.check()
      const page = state.pages[index],
        { w, h } = dimensions(page),
        p = { w, h, photos: [] }
      if (page.pdf && !gray)
        Object.assign(p, { pdf: true, file: page.file, index: page.obj.pageNumber - 1, rot: page.rot })
      else if (page.pdf) {
        const c = await sheet(index, 300, page, false)
        p.raster = await jpeg(c)
        c.width = 1
        if (!p.raster) throw Error('Could not render page ' + (index + 1))
      } else if (!page.blank) {
        p.photos = boxes(page).map((cell) => ({ file: cell.photo.file, draw: pictureDraw(cell, h) }))
      }
      job.check()
      if (hasInk(page)) p.ink = await inkLayer(page, index, w, h)
      sheets.push(p)
    }
    job.check()
    // A PNG's original pixels depend only on its immutable file. Use plan-local
    // indices because structured cloning changes file object identity.
    const files = [...new Set(sheets.flatMap((s) => s.photos.map((photo) => photo.file)))]
    const packed = files.map((file) => (gray ? null : pngCache.get(file, 'rgb')))
    const plan = { sheets, gray, keep, files, packed, cacheLimit: pngCache.limit }
    function remember(index, packed) {
      job.check()
      pngCache.put(files[index], 'rgb', packed, packed.data.byteLength)
    }
    if (!globalThis.Worker || !globalThis.OffscreenCanvas) return assemble(plan, report, remember)
    // A short-lived worker releases its PDF buffers on completion or cancellation.
    const script = new Blob(
      [
        $('pdfLib').textContent,
        '\n',
        placement.toString(),
        '\n',
        assemble.toString(),
        `
 self.onmessage=async e=>{
  try{
   const bytes=await assemble(e.data,n=>postMessage({n}),(index,packed)=>postMessage({index,packed}))
   postMessage({bytes},[bytes.buffer])
  }catch(error){postMessage({error:error.message||'Unable to build PDF'})}
 }`,
      ],
      { type: 'text/javascript' },
    )
    const url = URL.createObjectURL(script)
    let worker
    try {
      worker = new Worker(url)
      return await new Promise((resolve, reject) => {
        job.cancel = () => reject(new Error('Document changed'))
        worker.onmessage = ({ data }) => {
          if (data.n) {
            try {
              report(data.n)
            } catch (error) {
              reject(error)
            }
          } else if (data.packed) {
            try {
              remember(data.index, data.packed)
            } catch (error) {
              reject(error)
            }
          } else if (data.error) reject(new Error(data.error))
          else resolve(data.bytes)
        }
        worker.onerror = (e) => reject(new Error(e.message || 'PDF worker unavailable'))
        worker.onmessageerror = () => reject(new Error('PDF worker returned an unreadable file'))
        worker.postMessage(plan)
      })
    } finally {
      job.cancel = null
      worker?.terminate()
      URL.revokeObjectURL(url)
    }
  }

  return { originalPDF }
}
