export function createInk({ $, canvas }) {
  const sigCache = new Map()
  function paths(g, lines, x, y, w, h) {
    g.lineCap = g.lineJoin = 'round'
    for (let line of lines) {
      if (!line.length) continue
      g.beginPath()
      for (let [u, v] of line) g.lineTo(x + w * u, y + h * v)
      if (line.length === 1) g.lineTo(x + w * line[0][0] + 0.01, y + h * line[0][1])
      g.stroke()
    }
  }
  function overlayMarks(c, list, index, number = true) {
    let g = c.getContext('2d'),
      W = c.width,
      H = c.height
    for (let a of list || []) {
      let x = a.x * W,
        y = a.y * H,
        w = a.w * W,
        h = a.h * H
      g.save()
      g.fillStyle = g.strokeStyle = a.color
      g.lineWidth = Math.max(1, W * 0.0026)
      if (a.kind === 'image' && sigCache.has(a.image)) g.drawImage(sigCache.get(a.image), x, y, w, h)
      if (a.kind === 'highlight') {
        g.fillStyle = 'rgba(255,205,17,.40)'
        g.fillRect(x, y, w, h)
      }
      if (a.kind === 'box') g.strokeRect(x, y, w, h)
      if (a.kind === 'text') {
        let lines = a.text.split('\n'),
          size = h / lines.length / 1.24
        g.font = size + 'px Arial, sans-serif'
        g.textBaseline = 'top'
        lines.forEach((t, j) => g.fillText(t, x, y + j * size * 1.24, w))
      }
      if (a.lines) {
        if (a.kind === 'sign') g.lineWidth = Math.max(1, w * 0.008)
        paths(g, a.lines, x, y, w, h)
      }
      g.restore()
    }
    if (number && $('numbering').checked) {
      g.save()
      g.fillStyle = '#1c223b'
      g.font = 'bold ' + Math.min(W * 0.021, H * 0.019) + 'px Arial'
      g.textAlign = 'center'
      g.fillText(String(index + 1), W / 2, H * 0.989)
      g.restore()
    }
  }
  function hasInk(p) {
    return p.marks?.length || $('numbering').checked
  }
  async function inkLayer(p, index, w, h) {
    let scale = Math.min(3, 3200 / Math.max(w, h)),
      c = canvas(w * scale, h * scale)
    overlayMarks(c, p.marks, index)
    let blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'))
    c.width = 1
    if (!blob) throw Error('Unable to encode annotations')
    return blob
  }
  async function decodeSig(data) {
    if (!sigCache.has(data)) {
      let img = new Image()
      img.src = data
      await img.decode()
      sigCache.set(data, img)
    }
    return sigCache.get(data)
  }

  return { overlayMarks, decodeSig, paths, inkLayer, hasInk }
}
