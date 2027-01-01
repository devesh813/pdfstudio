// Run against dist or a downloaded browser artifact. All inputs are synthetic.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
const { resolve } = require('node:path')
const fs = require('node:fs')
const { execFileSync } = require('node:child_process')
const { inflateSync } = require('node:zlib')
const { PDFDocument, PDFName } = require('../package/dist/pdf-lib.min.js')
const folder = (require.main === module && process.argv[2]) || 'dist'
const errors = []
const ready = (p) => p.waitForFunction(() => !!document.getElementById('demo').onclick)
const sized = (p) =>
  p.waitForFunction(() => document.getElementById('sizePair').textContent.includes('≈'))
async function open(browser, name = 'PDF-Studio.html') {
  const p = await browser.newPage({ offline: true, acceptDownloads: true })
  p.setDefaultTimeout(15000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url())
  })
  await p.goto(pathToFileURL(resolve(folder, name)).href)
  await ready(p)
  return p
}
async function download(p, button = '#save') {
  const [item] = await Promise.all([p.waitForEvent('download'), p.click(button)])
  return fs.readFileSync(await item.path())
}
async function draft(browser) {
  const p = await open(browser)
  await p.click('#demo')
  for (const i of [0, 1, 3]) await p.locator('.pick').nth(i).check()
  await p.click('#combine')
  await p.click('#cancelGroup')
  assert.equal(await p.locator('.tile').count(), 4)
  await p.click('#combine')
  await p.click('#confirmGroup')
  await p.click('#signCurrent')
  await p.click('#signOpen')
  const pad = await p.locator('#pad').boundingBox()
  await p.mouse.move(pad.x + 15, pad.y + 20)
  await p.mouse.down()
  await p.mouse.move(pad.x + 95, pad.y + 65, { steps: 8 })
  await p.mouse.up()
  await p.click('#place')
  await p.click('#applyMark')
  await p.fill('#filename', 'Signed draft')
  await p.check('#autosave')
  await p.waitForFunction(() => document.getElementById('saved').textContent === 'Draft saved locally')
  const original = await download(p)
  await p.reload()
  await ready(p)
  await p.waitForSelector('#resume')
  for (let i = 0; i < 3; i++) await p.click('#blank')
  await p.locator('.pick').last().check()
  await p.click('#look')
  await p.click('#next')
  await p.click('#next')
  p.once('dialog', (d) => d.accept())
  await p.click('#resume')
  await p.waitForFunction(() => document.getElementById('saved').textContent === 'Draft restored')
  const restored = await p.evaluate(() =>
    Object.fromEntries(
      ['preview', 'undo', 'redo', 'autosave', 'pickText', 'filename'].map((id) => {
        const el = document.getElementById(id)
        return [
          id,
          id === 'preview'
            ? el.hidden
            : id === 'filename'
              ? el.value
              : id === 'pickText'
                ? el.textContent
                : el.disabled,
        ]
      }),
    ),
  )
  assert.deepEqual(restored, {
    preview: true,
    undo: true,
    redo: true,
    autosave: false,
    pickText: 'Select pages',
    filename: 'Signed draft',
  })
  assert.equal(await p.locator('.tile').count(), 2)
  const before = await content(original)
  assert.deepEqual(
    before.map((page) => page[2].length),
    [4, 1],
  )
  assert.ok(
    before[0][2].some(([, mask]) => mask),
    'Expected signature transparency mask',
  )
  assert.deepEqual(await content(await download(p)), before)
  await p.close()
  console.log('Grouped photos, cancellation, trackpad signature and draft recovery passed')
}
// Compare PDF content streams including transparency masks without comparing metadata.
async function content(bytes) {
  const pdf = await PDFDocument.load(bytes)
  return pdf.getPages().map((page) => {
    const resources = page.node.Resources().lookup(PDFName.of('XObject'))
    const images = resources.entries().map(([, ref]) => {
      const image = pdf.context.lookup(ref)
      const mask = image.dict.lookup(PDFName.of('SMask'))
      return [image.getContents(), mask?.getContents()]
    })
    return [
      page.getSize(),
      page.node
        .Contents()
        .asArray()
        .map((ref) => pdf.context.lookup(ref).getContents()),
      images,
    ]
  })
}
async function mixed(browser) {
  const p = await open(browser)
  const input = await PDFDocument.create()
  for (const width of [301, 302, 303]) input.addPage([width, 400]).drawText('Page ' + width)
  await p.setInputFiles('#files', [
    { name: 'bad.pdf', mimeType: 'application/pdf', buffer: Buffer.from('bad') },
    { name: 'valid.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await input.save()) },
  ])
  await p.waitForSelector('.tile:nth-child(3)')
  assert.match(await p.textContent('#msg'), /bad.pdf/)
  await p.selectOption('#format', 'keep')
  const widths = async (bytes) =>
    (await PDFDocument.load(bytes)).getPages().map((page) => page.getWidth())
  await p.locator('.tile').first().dragTo(p.locator('.tile').last())
  assert.deepEqual(await widths(await download(p)), [302, 303, 301])
  await p.click('#undo')
  assert.deepEqual(await widths(await download(p)), [301, 302, 303])
  await p.click('#redo')
  await p.locator('.pick').first().check()
  await p.locator('.pick').last().check()
  assert.deepEqual(await widths(await download(p, '#extract')), [302, 301])
  await p.selectOption('#scope', 'split')
  await p.fill('#ranges', '5-2')
  await p.click('#save')
  assert.match(await p.textContent('#result'), /increasing ranges/)
  await p.fill('#ranges', '3, 1-2')
  const zip = await download(p)
  const parts = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        `
import base64,io,json,sys,zipfile
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as z:
 assert z.namelist()==['Part-001.pdf','Part-002.pdf']
 assert z.testzip() is None
 print(json.dumps([base64.b64encode(z.read(n)).decode() for n in z.namelist()]))`,
      ],
      { input: zip },
    ),
  )
  assert.deepEqual(await Promise.all(parts.map((part) => widths(Buffer.from(part, 'base64')))), [
    [301],
    [302, 303],
  ])
  await p.close()
  console.log('Malformed input, drag, undo, redo, extract and split ZIP passed')
}
async function pngs(browser) {
  const p = await open(browser)
  await p.evaluate(() => {
    const real = window.Worker
    window.reused = []
    window.Worker = class extends real {
      postMessage(message, ...rest) {
        if (message.sheets) window.reused.push(message.packed?.filter(Boolean).length)
        return super.postMessage(message, ...rest)
      }
    }
    const files = new DataTransfer()
    for (const color of ['#ff0000', '#0000ff', '#00800080']) {
      const c = document.createElement('canvas')
      c.width = 400
      c.height = 350
      const g = c.getContext('2d')
      g.fillStyle = color
      g.fillRect(0, 0, c.width, c.height)
      const raw = atob(c.toDataURL().split(',')[1])
      files.items.add(
        new File([Uint8Array.from(raw, (v) => v.charCodeAt(0))], 'same.png', { type: 'image/png' }),
      )
    }
    const input = document.getElementById('files')
    input.files = files.files
    input.dispatchEvent(new Event('change'))
  })
  await sized(p)
  async function pixels() {
    const doc = await PDFDocument.load(await download(p))
    return doc.getPages().map((page) => {
      const [[, ref]] = page.node.Resources().lookup(PDFName.of('XObject')).entries()
      const img = doc.context.lookup(ref)
      const alpha = img.dict.lookup(PDFName.of('SMask'))
      const data = inflateSync(img.getContents())
      assert.equal(data.length, 400 * 350 * 3)
      return [...data.subarray(0, 3), alpha ? inflateSync(alpha.getContents())[0] : 255]
    })
  }
  const red = [255, 0, 0, 255],
    blue = [0, 0, 255, 255],
    green = [0, 128, 0, 128]
  assert.deepEqual(await pixels(), [red, blue, green])
  await p.click('#later')
  await sized(p)
  assert.deepEqual(await pixels(), [blue, red, green])
  assert.equal(await p.evaluate(() => window.reused.at(-1)), 2)
  await p.selectOption('#color', 'Grayscale')
  await sized(p)
  const gray = await pixels()
  assert.ok(gray.every(([r, g, b]) => r === g && g === b))
  assert.equal(await p.evaluate(() => window.reused.at(-1)), 0)
  await p.selectOption('#color', 'Original')
  await p.selectOption('#format', 'A3')
  await p.click('#duplicatePage')
  assert.deepEqual(await pixels(), [blue, red, red, green])
  await p.close()
  console.log(
    'Opaque and transparent PNGs, duplicate filenames, cached reorder, grayscale and A3 passed',
  )
}
async function paperdrop(browser) {
  const p = await open(browser, 'PDF-Studio-PaperDrop.html')
  // Mock only the service boundary. No real account, PDF or upload is used.
  await p.evaluate(() => {
    window.calls = []
    window.fetch = async (url, opts) => {
      const path = new URL(url).pathname
      window.calls.push(path)
      if (opts.method !== 'POST') throw Error('Unexpected request')
      return Response.json({ id: path.split('/').pop(), until: Date.now() + 60000, secret: 'fixture' })
    }
  })
  await p.click('#blank')
  await p.click('#share')
  assert.deepEqual(await p.evaluate(() => window.calls), [])
  await p.click('#sendFile')
  await p.waitForSelector('#code canvas')
  assert.match(await p.inputValue('#urlText'), /^https:\/\/[^/]+\/#[-_A-Za-z0-9]{43}$/)
  const qr = await download(p, '#qrDownload')
  assert.equal(qr.subarray(1, 4).toString(), 'PNG')
  await p.click('#endShare')
  await p.waitForSelector('#linkPanel', { state: 'hidden' })
  const calls = await p.evaluate(() => window.calls)
  assert.equal(calls.length, 2)
  assert.match(calls[0], /^\/create\//)
  assert.equal(calls[1], '/revoke/' + calls[0].split('/').pop())
  await p.close()
  console.log('Offline mock of opt-in link, QR and revocation passed')
}
async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })
  try {
    await draft(browser)
    await mixed(browser)
    await pngs(browser)
    await paperdrop(browser)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
module.exports = main
if (require.main === module)
  main().catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
