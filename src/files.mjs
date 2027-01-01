export function createFiles({
  $,
  canvas,
  change,
  heading,
  jpeg,
  lock,
  message,
  paint,
  pdf,
  progress,
  state,
}) {
  async function load(files, capturing = false) {
    if (state.busy || !files.length || (!capturing && document.querySelector('dialog[open]'))) return
    lock(true)
    let fresh = [],
      errors = []
    for (let [fileNo, file] of files.entries()) {
      progress(fileNo, files.length)
      try {
        let group = []
        async function add(obj, isPdf, suffix = '', decoded) {
          let page = { obj, file, pdf: isPdf, name: file.name + suffix, rot: 0 },
            C = canvas(260, 330)
          if (isPdf)
            try {
              page.heading = heading((await obj.getTextContent()).items.map((x) => x.str).join('\n'))
            } catch {}
          await paint(page, C.getContext('2d'), 0, 0, 260, 330, decoded)
          page.thumb = C.toDataURL()
          group.push(page)
        }
        message('Reading ' + file.name)
        if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
          let doc = await pdf.getDocument({
            data: new Uint8Array(await file.arrayBuffer()),
            isEvalSupported: false,
            useSystemFonts: true,
          }).promise
          for (let i = 1; i <= doc.numPages; i++) {
            progress(fileNo + i / doc.numPages, files.length)
            message('Reading ' + file.name + ' · ' + i + ' / ' + doc.numPages)
            await add(await doc.getPage(i), true, ' · ' + i)
          }
        } else {
          let im = await createImageBitmap(file)
          await add({ file, width: im.width, height: im.height }, false, '', im)
        }
        fresh.push(...group)
      } catch (e) {
        errors.push(
          file.name +
            ': ' +
            (e.name === 'PasswordException' ? 'Unlock the PDF before adding it.' : e.message),
        )
      }
    }
    if (fresh.length) change([...state.pages, ...fresh])
    message(errors.join(' • '))
    lock(false)
  }
  $('choose').onclick = $('add').onclick = () => $('files').click()
  $('files').onchange = (e) => {
    load([...e.target.files])
    e.target.value = ''
  }
  window.ondragover = (e) => e.preventDefault()
  window.ondrop = (e) => {
    e.preventDefault()
    load([...e.dataTransfer.files])
  }
  window.onpaste = (e) => {
    if (e.clipboardData.files.length) load([...e.clipboardData.files])
  }
  $('demo').onclick = async () => {
    let pics = []
    for (let i = 0; i < 4; i++) {
      let C = canvas(i === 0 ? 1280 : 720, i === 0 ? 720 : 980),
        c = C.getContext('2d')
      c.fillStyle = ['#e9e8ff', '#e0f4ee', '#fff0ce', '#ffdfdd'][i]
      c.fillRect(0, 0, C.width, C.height)
      if (i === 0) c.setTransform(1.2, 0, 0, 1.2, 205, -40)
      c.fillStyle = '#222548'
      c.font = 'bold 24px sans-serif'
      c.fillText('EE   /   REVISION NOTES                                     0' + (i + 1), 55, 80)
      c.font = 'bold 56px sans-serif'
      c.fillText(['AC circuits', 'Signal basics', 'Waveforms', 'Phase shifts'][i], 55, 210)
      c.font = '30px sans-serif'
      c.fillText(['V = I × Z', 'T = 1 / f', 'v(t) = A sin(ωt)', 'φ = ω × Δt'][i], 55, 300)
      for (let j = 0; j < 14; j++) {
        c.fillStyle = '#25204926'
        c.fillRect(55, 390 + j * 36, 610, 2)
      }
      c.strokeStyle = '#4940bd'
      c.lineWidth = 6
      c.beginPath()
      for (let x = 0; x < 610; x++) c.lineTo(x + 55, 630 - 145 * Math.sin(x / 55 + i))
      c.stroke()
      let blob = await jpeg(C)
      pics.push(new File([blob], 'Photo ' + (i + 1) + '.jpg', { type: 'image/jpeg' }))
    }
    await load(pics)
  }

  return { load }
}
