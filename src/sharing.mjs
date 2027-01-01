export function createSharing({
  copyLink,
  $,
  canvas,
  download,
  mb,
  output,
  sets,
  state,
  updateOptions,
  val,
}) {
  const host = 'https://paperdrop.orangemagpie512.chatgpt.site',
    links = []
  let sharing = false,
    liveLink = null
  const hex = (a) => Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('')
  async function send(path, body) {
    let r = await fetch(host + path, {
      method: 'POST',
      body,
      headers: { 'Content-Type': 'text/plain' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (r.status === 410) return { gone: true }
    let result = await r.json()
    if (!r.ok) throw Error(result.error || 'Service unavailable')
    return result
  }
  function codeFor(url) {
    let qr = qrcode(0, 'M')
    qr.addData(url)
    qr.make()
    let count = qr.getModuleCount(),
      unit = 10,
      c = canvas((count + 8) * unit, (count + 8) * unit),
      g = c.getContext('2d')
    g.fillStyle = 'white'
    g.fillRect(0, 0, c.width, c.height)
    g.fillStyle = 'black'
    for (let y = 0; y < count; y++)
      for (let x = 0; x < count; x++)
        if (qr.isDark(y, x)) g.fillRect((x + 4) * unit, (y + 4) * unit, unit, unit)
    return c
  }
  function sharingView(link = null) {
    if (sharing) return
    liveLink = link
    $('shareNote').textContent = ''
    $('consent').hidden = !!link
    $('linkPanel').hidden = !link
    $('recent').replaceChildren()
    if (link) {
      $('code').replaceChildren(codeFor(link.url))
      $('paperLink').href = link.url
      $('urlText').parentElement.open = false
      $('urlText').value = link.url
      $('copyLink').textContent = 'Copy link'
      $('expires').textContent =
        link.name +
        ' · expires ' +
        new Date(link.until).toLocaleString() +
        '. Keep this tab open if you want to revoke early.'
    } else {
      $('sendFile').disabled = true
      try {
        if (!state.pages.length) throw Error('Add pages first.')
        if (['each', 'split'].includes(val('scope')))
          throw Error('Select a single PDF export instead of ZIP to share by link.')
        let ids = sets()[0]
        $('summary').textContent =
          downloadName() +
          ' · ' +
          ids.length +
          ' page' +
          (ids.length === 1 ? '' : 's') +
          ' · current export settings'
        $('sendFile').disabled = false
      } catch (e) {
        $('summary').textContent = e.message
      }
      let available = links.filter((v) => v.until > Date.now())
      for (let entry of available) {
        let b = document.createElement('button')
        b.className = 'link'
        b.textContent = 'View link · ' + entry.name + ' · ' + new Date(entry.until).toLocaleTimeString()
        b.onclick = () => sharingView(entry)
        $('recent').append(b)
      }
    }
  }
  function downloadName() {
    return (
      (val('filename')
        .trim()
        .replace(/\.pdf$/i, '')
        .replace(/[\\/:*?"<>|]/g, '_') || 'Document') + '.pdf'
    )
  }
  $('share').onclick = () => {
    sharingView()
    $('transfer').showModal()
  }
  $('shut').onclick = () => $('transfer').close()
  $('transfer').oncancel = (e) => {
    if (sharing) e.preventDefault()
  }
  $('another').onclick = () => sharingView()
  $('sendFile').onclick = async () => {
    if (sharing) return
    sharing = true
    $('sendFile').disabled = $('shut').disabled = $('ttl').disabled = true
    try {
      if (!crypto.subtle)
        throw Error(
          'Encrypted sharing needs a secure browser window. Open the app directly or use the laptop launcher.',
        )
      if (val('qualityMode') === 'target' && !(+val('limit') >= 0.01))
        throw Error('Check the target size first.')
      $('shareNote').textContent = 'Building the PDF on your device…'
      let bytes = await output(sets()[0], 1)
      if (bytes.length > 10000000)
        throw Error('Your PDF exceeds 10 MB. Choose Compact or a smaller target and try again.')
      if (
        val('qualityMode') === 'target' &&
        bytes.length > +val('limit') * 1e6 &&
        !confirm('The PDF is above your target at ' + mb(bytes.length) + '. Share anyway?')
      )
        throw Error('Cancelled. No upload made.')
      let name = downloadName(),
        title = new TextEncoder().encode(name.slice(0, -4)),
        raw = new Uint8Array(2 + title.length + bytes.length)
      new DataView(raw.buffer).setUint16(0, title.length)
      raw.set(title, 2)
      raw.set(bytes, title.length + 2)
      let secret = crypto.getRandomValues(new Uint8Array(32)),
        iv = crypto.getRandomValues(new Uint8Array(12))
      let key = await crypto.subtle.importKey('raw', secret, 'AES-GCM', false, ['encrypt'])
      let encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, raw)
      $('shareNote').textContent = 'Uploading encrypted PDF…'
      let id = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', secret)).slice(0, 16))
      let reply = await send(
        '/create/' + val('ttl') + '/' + id,
        new Blob([iv, encrypted], { type: 'text/plain' }),
      )
      if (reply.id !== id || !reply.secret) throw Error('Could not create this link.')
      let link = {
        ...reply,
        name,
        url:
          host +
          '/#' +
          btoa(String.fromCharCode(...secret))
            .replaceAll('+', '-')
            .replaceAll('/', '_')
            .replaceAll('=', ''),
      }
      links.unshift(link)
      sharing = false
      sharingView(link)
    } catch (e) {
      $('shareNote').textContent = 'Could not share. ' + e.message + ' Check your connection if needed.'
    } finally {
      sharing = false
      $('sendFile').disabled = $('shut').disabled = $('ttl').disabled = false
      updateOptions()
    }
  }
  $('copyLink').onclick = () => copyLink(liveLink.url)
  $('qrDownload').onclick = () => codeFor(liveLink.url).toBlob((b) => download(b, 'PDF-QR.png'))
  $('endShare').onclick = async () => {
    if (sharing) return
    let l = liveLink
    $('endShare').disabled = true
    try {
      await send('/revoke/' + l.id, l.secret)
      l.until = 0
      if (l === liveLink) {
        sharingView()
        $('shareNote').textContent = 'Link revoked. The QR code also stopped working.'
      }
    } catch {
      $('shareNote').textContent = 'Could not confirm revocation. Reconnect and retry.'
    } finally {
      $('endShare').disabled = false
    }
  }
}
