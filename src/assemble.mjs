export function createAssemble({ placement }) {
  // Pure PDF assembly. Only structured-cloneable draw instructions and local
  // files cross the worker boundary. No editor state or network is needed.
  async function assemble(plan, report, remember) {
    const doc = await PDFLib.PDFDocument.create(),
      copied = new Map(),
      images = new Map()
    const { sheets, gray, keep } = plan
    for (const file of new Set(sheets.filter((p) => p.pdf).map((p) => p.file))) {
      const group = sheets.filter((p) => p.file === file)
      const src = await PDFLib.PDFDocument.load(await file.arrayBuffer())
      const copies = await doc.copyPages(
        src,
        group.map((p) => p.index),
      )
      group.forEach((p, i) => {
        const q = copies[i]
        q.setRotation(PDFLib.degrees((q.getRotation().angle + p.rot) % 360))
        copied.set(p, q)
      })
    }
    // Recreate the image reference in each document. No PDF objects cross the worker boundary.
    function rgbImage({ width, height, data }) {
      const stream = doc.context.stream(data, {
        Type: 'XObject',
        Subtype: 'Image',
        Width: width,
        Height: height,
        BitsPerComponent: 8,
        ColorSpace: 'DeviceRGB',
        Filter: 'FlateDecode',
      })
      return { rgbRef: doc.context.register(stream) }
    }
    async function embedPNG(bytes, index) {
      if (typeof CompressionStream !== 'function') return doc.embedPng(bytes)
      const png = await PDFLib.PngEmbedder.for(bytes)
      const { rgbChannel, width, height, bitsPerComponent, alphaChannel } = png.image
      // Only accelerate opaque 8-bit RGB. Leave masks and other formats to pdf-lib.
      if (!alphaChannel && bitsPerComponent === 8 && rgbChannel.length >= 256 * 1024) {
        let data
        try {
          const stream = new Blob([rgbChannel]).stream().pipeThrough(new CompressionStream('deflate'))
          data = new Uint8Array(await new Response(stream).arrayBuffer())
        } catch {
          /* Fall back to the library encoder below. */
        }
        if (data) {
          const packed = { width, height, data }
          if (data.byteLength <= plan.cacheLimit) remember(index, packed)
          return rgbImage(packed)
        }
      }
      const image = PDFLib.PDFImage.of(doc.context.nextRef(), doc, png)
      await image.embed()
      return image
    }
    const fileIds = new Map(plan.files.map((file, i) => [file, i]))
    async function embed(file) {
      const index = fileIds.get(file)
      if (plan.packed[index]) return rgbImage(plan.packed[index])
      if (!gray) {
        const bytes = new Uint8Array(await file.arrayBuffer())
        const exif = new TextDecoder('latin1').decode(bytes.subarray(0, 65536)).includes('Exif')
        if (!exif && bytes[0] === 255 && bytes[1] === 216) return doc.embedJpg(bytes)
        if (!exif && bytes[0] === 137 && bytes[1] === 80) return embedPNG(bytes, index)
      }
      const bitmap = await createImageBitmap(file)
      const { width, height } = bitmap
      const c =
        typeof OffscreenCanvas === 'function'
          ? new OffscreenCanvas(width, height)
          : Object.assign(document.createElement('canvas'), { width, height })
      const ctx = c.getContext('2d')
      if (gray) {
        ctx.fillStyle = 'white'
        ctx.fillRect(0, 0, width, height)
      }
      ctx.drawImage(bitmap, 0, 0)
      bitmap.close()
      if (gray) {
        const data = ctx.getImageData(0, 0, width, height),
          a = data.data
        for (let j = 0; j < a.length; j += 4)
          a[j] = a[j + 1] = a[j + 2] = a[j] * 0.299 + a[j + 1] * 0.587 + a[j + 2] * 0.114
        ctx.putImageData(data, 0, 0)
      }
      const png = c.convertToBlob ? await c.convertToBlob() : await new Promise((r) => c.toBlob(r))
      c.width = 1
      return doc.embedPng(await png.arrayBuffer())
    }
    for (const [i, p] of sheets.entries()) {
      report(i + 1)
      const { w, h } = p,
        q = copied.get(p)
      if (q && keep && !p.ink) {
        doc.addPage(q)
        continue
      }
      const dest = doc.addPage([w, h])
      if (q && q.node.Contents()) {
        const b = q.getCropBox()
        const form = await doc.embedPage(q, {
          left: b.x,
          bottom: b.y,
          right: b.x + b.width,
          top: b.y + b.height,
        })
        dest.drawPage(form, placement(b.width, b.height, q.getRotation().angle, w, h, false))
      }
      if (p.raster)
        dest.drawImage(await doc.embedJpg(await p.raster.arrayBuffer()), {
          x: 0,
          y: 0,
          width: w,
          height: h,
        })
      for (const { file, draw } of p.photos) {
        if (!images.has(file)) images.set(file, await embed(file))
        const image = images.get(file)
        if (image.rgbRef) {
          const name = dest.node.newXObject('Image', image.rgbRef)
          dest.pushOperators(
            ...PDFLib.drawImage(name, { ...draw, xSkew: PDFLib.degrees(0), ySkew: PDFLib.degrees(0) }),
          )
        } else dest.drawImage(image, draw)
      }
      if (p.ink)
        dest.drawImage(await doc.embedPng(await p.ink.arrayBuffer()), {
          x: 0,
          y: 0,
          width: w,
          height: h,
        })
    }
    return doc.save()
  }

  return { assemble }
}
