export function createRender({ boxes, canvas, dimensions, overlayMarks, state, val }) {
  async function paint(page, ctx, x, y, w, h, decoded) {
    if (page.blank) {
      ctx.fillStyle = 'white'
      ctx.fillRect(x, y, w, h)
      return
    }
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    let obj = page.obj,
      src = page.pdf ? obj.getViewport({ scale: 1 }) : obj
    let turn = page.rot % 180,
      scale = Math.min((turn ? h : w) / src.width, (turn ? w : h) / src.height)
    if (!page.pdf && val('fit') === 'sharp' && ctx.outputScale)
      scale = Math.min(scale, (ctx.outputScale * 72) / 200)
    let sw = src.width * scale,
      sh = src.height * scale,
      tmp
    if (page.pdf) {
      let viewport = obj.getViewport({ scale })
      tmp = canvas(sw, sh)
      await obj.render({ canvasContext: tmp.getContext('2d'), viewport }).promise
    } else tmp = decoded || (await createImageBitmap(obj.file))
    ctx.save()
    ctx.translate(x + w / 2, y + h / 2)
    ctx.rotate((page.rot * Math.PI) / 180)
    ctx.drawImage(tmp, -sw / 2, -sh / 2, sw, sh)
    ctx.restore()
    if (!page.pdf) tmp.close()
    else tmp.width = 1
  }
  async function sheet(index, dpi, page = state.pages[index], include = true) {
    let { w, h } = dimensions(page),
      s = Math.min(dpi / 72, 4800 / Math.max(w, h)),
      C = canvas(w * s, h * s),
      ctx = C.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, C.width, C.height)
    ctx.outputScale = s
    let m = page.pdf ? 0 : 16 * s
    if (page.items) {
      for (let cell of boxes(page))
        await paint(cell.photo, ctx, cell.x * s, cell.y * s, cell.w * s, cell.h * s)
    } else await paint(page, ctx, m, m, C.width - 2 * m, C.height - 2 * m)
    if (val('color') === 'Grayscale') {
      let pixels = ctx.getImageData(0, 0, C.width, C.height),
        a = pixels.data
      for (let i = 0; i < a.length; i += 4)
        a[i] = a[i + 1] = a[i + 2] = a[i] * 0.299 + a[i + 1] * 0.587 + a[i + 2] * 0.114
      ctx.putImageData(pixels, 0, 0)
    }
    if (include) overlayMarks(C, page.marks, index)
    return C
  }

  return { paint, sheet }
}
