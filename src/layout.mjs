export function createLayout({ val }) {
  const sizes = {
    A3: [297, 420],
    A4: [210, 297],
    A5: [148, 210],
    A6: [105, 148],
    'B5 (ISO)': [176, 250],
    Letter: [215.9, 279.4],
    Legal: [215.9, 355.6],
    Tabloid: [279.4, 431.8],
  }
  function dimensions(page) {
    if (page.pdf && val('format') === 'keep') {
      let v = page.obj.getViewport({ scale: 1, rotation: (page.obj.rotate + page.rot) % 360 })
      return { w: v.width, h: v.height }
    }
    let [w, h] = (sizes[val('format')] || sizes.A4).map((v) => (v * 72) / 25.4)
    if (page.blank && page.rot % 180) return { w: h, h: w }
    return { w, h }
  }
  function placement(w, h, a, W, H, photo, sharp = false) {
    let m = photo ? 16 : 0,
      turn = a % 180,
      scale = Math.min((W - 2 * m) / (turn ? h : w), (H - 2 * m) / (turn ? w : h))
    if (photo && sharp) scale = Math.min(scale, 72 / 200)
    let width = w * scale,
      height = h * scale,
      rad = (a * Math.PI) / 180
    return {
      width,
      height,
      x: (W - width * Math.cos(rad) - height * Math.sin(rad)) / 2,
      y: (H + width * Math.sin(rad) - height * Math.cos(rad)) / 2,
      rotate: PDFLib.degrees(-a),
      ppi: Math.round(72 / scale),
    }
  }
  const photos = (p) => p.items || [p],
    isPhoto = (p) => !p.pdf && !p.blank
  function boxes(p) {
    const items = photos(p),
      n = items.length,
      { w: W, h: H } = dimensions(p),
      m = 16,
      g = Math.min(9, Math.min(W, H) / (n + 1) / 2)
    let best = -Infinity,
      result = []
    // Compare balanced rows, reserving more height for rows with tall photos.
    for (let rows = 1; rows <= n; rows++) {
      let count = Math.floor(n / rows),
        extra = n % rows,
        base = Array.from({ length: rows }, (_, i) => count + (i < extra ? 1 : 0))
      for (let counts of [base, [...base].reverse()]) {
        let start = 0
        const bands = counts.map((k) => {
          let list = items.slice(start, start + k)
          start += k
          let ratios = list.map((t) =>
            t.rot % 180 ? t.obj.height / t.obj.width : t.obj.width / t.obj.height,
          )
          let sum = ratios.reduce((a, b) => a + b),
            maxHeight = (W - 2 * m - g * (k - 1)) / sum
          return { list, ratios, sum, maxHeight }
        })
        let free = H - 2 * m - g * (rows - 1),
          cap = free / rows
        for (let h of bands
          .map((b) => b.maxHeight)
          .sort((a, b) => a - b)
          .entries()) {
          let [i, v] = h
          if (v >= cap) break
          free -= v
          if (rows > i + 1) cap = free / (rows - i - 1)
        }
        let heights = bands.map((b) => Math.min(cap, b.maxHeight))
        let y = (H - heights.reduce((a, b) => a + b) - g * (rows - 1)) / 2,
          cells = [],
          score = 0
        bands.forEach((band, r) => {
          let h = heights[r],
            x = (W - band.sum * h - g * (band.list.length - 1)) / 2
          band.list.forEach((photo, j) => {
            let w = band.ratios[j] * h
            cells.push({ photo, x, y, w, h })
            score += Math.log(w * h)
            x += w + g
          })
          y += h + g
        })
        if (score > best) {
          best = score
          result = cells
        }
      }
    }
    return result
  }
  function pictureDraw(cell, H) {
    let { photo: p, x, y, w, h } = cell
    let opts = placement(p.obj.width, p.obj.height, p.rot, w + 32, h + 32, true, val('fit') === 'sharp')
    opts.x += x - 16
    opts.y += H - y - h - 16
    return opts
  }
  function combined(items) {
    return { items, name: items.length + ' photos · one page', rot: 0 }
  }

  return { boxes, dimensions, photos, combined, placement, pictureDraw, isPhoto }
}
