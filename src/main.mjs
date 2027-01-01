import { createPageCache } from './pageCache.mjs'
import { createLayout } from './layout.mjs'
import { createDocument } from './document.mjs'
import { createInk } from './ink.mjs'
import { createRender } from './render.mjs'
import { createNaming } from './naming.mjs'
import { createFiles } from './files.mjs'
import { createCamera } from './camera.mjs'
import { createPhotos } from './photos.mjs'
import { createAnnotations } from './annotations.mjs'
import { createDrafts } from './drafts.mjs'
import { createAssemble } from './assemble.mjs'
import { createOriginal } from './original.mjs'
import { createArchive } from './archive.mjs'
import { createExportJobs } from './exportJobs.mjs'
import { createSizes } from './sizes.mjs'
import { createDownloads } from './downloads.mjs'
import { createControls } from './controls.mjs'
import { createGrid } from './grid.mjs'
import { createReader } from './reader.mjs'
// online:start
import { createClipboard } from './clipboard.mjs'
import { createSharing } from './sharing.mjs'
// online:end
const $ = (id) => document.getElementById(id),
  { PDFDocument } = PDFLib
function decodeBytes(data) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(data)
  const binary = atob(data),
    out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}
const blobURL = (data) => URL.createObjectURL(new Blob([decodeBytes(data)], { type: 'text/javascript' }))
let pdf
try {
  await import(blobURL('__WORKER__'))
  pdf = await import(blobURL('__PDF__'))
} catch (e) {
  $('msg').hidden = false
  $('msg').textContent = 'PDF reading unavailable. Please open in a recent Chrome or Edge browser.'
}
const val = (id) => $(id).value,
  total = () => state.pages.length,
  canvas = (w, h) =>
    Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) })
function message(t = '') {
  $('msg').hidden = !t
  $('msg').textContent = t
}
function progress(n, max) {
  $('meter').max = max
  $('meter').value = n
}
function lock(y) {
  $('meter').hidden = !y
  $('meter').removeAttribute('value')
  state.busy = y
  document.body.classList.toggle('busy', y)
  document.querySelector('main').inert = y
}
const picks = new Set(),
  future = []
const jpeg = (C) => new Promise((resolve) => C.toBlob(resolve, 'image/jpeg', 0.94))
const mb = (b) => (b / 1e6).toFixed(3) + ' MB'
const clamp = (x, l, h) => Math.min(h, Math.max(l, x)),
  history = [],
  state = { pages: [], pos: 0, preview: false, busy: false, manual: false }
const { boxes, dimensions, photos, combined, placement, pictureDraw, isPhoto } = createLayout({ val })
const { change, move, replaceWorkspace } = createDocument({
  $,
  future,
  history,
  message,
  picks,
  render: (...args) => render(...args),
  state,
})
const { overlayMarks, decodeSig, paths, inkLayer, hasInk } = createInk({ $, canvas })
const { paint, sheet } = createRender({ boxes, canvas, dimensions, overlayMarks, state, val })
const { heading, suggest } = createNaming({
  $,
  blobURL,
  canvas,
  decodeBytes,
  jpeg,
  paint,
  photos,
  state,
})
const { load } = createFiles({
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
})
createCamera({ $, canvas, jpeg, load, state })
const { startEdit } = createPhotos({ $, canvas, change, combined, paint, photos, state, val })
const { annotate } = createAnnotations({
  $,
  change,
  clamp,
  decodeSig,
  lock,
  message,
  overlayMarks,
  paths,
  sheet,
  state,
  val,
})
const { saving, initLocal } = createDrafts({
  replaceWorkspace,
  $,
  canvas,
  decodeSig,
  lock,
  message,
  paint,
  pdf,
  render: (...args) => render(...args),
  state,
  val,
})
const { assemble } = createAssemble({ placement })
const pngCache = createPageCache({ limit: 8 * 1024 * 1024 })
const { originalPDF } = createOriginal({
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
})
const { archive } = createArchive({})
const compactPages = createPageCache({ limit: 16 * 1024 * 1024 })
function renderKey(index) {
  return JSON.stringify([val('format'), val('fit'), val('color'), $('numbering').checked ? index : null])
}
const { currentJobs, cachedPDF, changeGeneration, output } = createExportJobs({
  pngCache,
  photos,
  compactPages,
  renderKey,
  $,
  PDFDocument,
  dimensions,
  hasInk,
  originalPDF,
  progress,
  sheet,
  state,
  val,
})
const { updateOptions, sets, scheduleSizes } = createSizes({
  $,
  cachedPDF,
  changeGeneration,
  currentJobs,
  dimensions,
  hasInk,
  photos,
  picks,
  state,
  total,
  val,
})
const { download } = createDownloads({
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
})
const { splitGroup } = createControls({
  $,
  canvas,
  change,
  combined,
  message,
  photos,
  picks,
  render: (...args) => render(...args),
  sheet,
  show: (...args) => show(...args),
  state,
  syncSelection: (...args) => syncSelection(...args),
  updateOptions,
  val,
})
const { render, show, syncSelection, getFocusIndex, setFocus } = createGrid({
  renderKey,
  $,
  annotate,
  boxes,
  change,
  combined,
  dimensions,
  future,
  hasInk,
  history,
  isPhoto,
  message,
  move,
  picks,
  pictureDraw,
  saving,
  scheduleSizes,
  sheet,
  splitGroup,
  startEdit,
  state,
  suggest,
  total,
  updateOptions,
  val,
})
createReader({ $, clamp, getFocusIndex, setFocus, sheet, show, state, total })
// online:start
const copyLink = createClipboard({ $, navigator, ClipboardItem: globalThis.ClipboardItem })
createSharing({ copyLink, $, canvas, download, mb, output, sets, state, updateOptions, val })
// online:end
render()
initLocal()
