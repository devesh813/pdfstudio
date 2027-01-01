export function createCamera({ $, canvas, jpeg, load, state }) {
  let stream = null,
    camSeq = 0,
    camTimer,
    frameTimer
  const video = $('cameraView'),
    cam = $('cam'),
    statusCam = (t) => ($('cameraStatus').textContent = t)
  function stopCam() {
    ++camSeq
    clearTimeout(camTimer)
    clearTimeout(frameTimer)
    let prior = stream
    stream = null
    if (prior) prior.getTracks().forEach((track) => track.stop())
    video.pause()
    video.srcObject = null
    video.hidden = true
    $('take').disabled = true
  }
  function endCam() {
    stopCam()
    if (cam.open) cam.close()
  }
  cam.onclose = () => {
    if (!cam.open) stopCam()
  }
  $('closeCam').onclick = endCam
  window.addEventListener('pagehide', endCam)
  function failure(code) {
    stopCam()
    const note = {
      NotAllowedError:
        'Camera access was blocked. Allow Camera in the browser’s site controls and check that your operating system allows this browser to use the camera. Then retry.',
      SecurityError:
        'This page cannot use the camera here. Open PDF Studio in a separate browser window or use the local launcher.',
      NotFoundError:
        'No webcam detected. Connect your camera or check that the built-in camera is enabled, then retry.',
      NotReadableError:
        'The camera could not start. Close other camera apps, check your webcam switch and retry.',
      AbortError: 'The webcam stopped starting. Close other camera apps or choose a different camera.',
      OverconstrainedError: 'This camera is unavailable. Retry with the default camera.',
      NoPreview:
        'The webcam opened but did not send video. Check your privacy shutter, then retry or pick another camera.',
      Playback: 'The video preview could not play. Retry in a normal browser tab.',
      Missing:
        'This window does not support live camera access. Open the downloaded app directly in Chrome or Edge, or use the local launcher.',
      Ended: 'Camera disconnected. Reconnect it and retry.',
    }
    statusCam(
      note[code] || 'Unable to start camera (' + code + '). Check your camera settings and retry.',
    )
    $('retry').hidden = false
    $('camTips').open = true
  }
  async function devices(n, track) {
    try {
      let inputs = (await navigator.mediaDevices.enumerateDevices()).filter(
        (d) => d.kind === 'videoinput' && d.deviceId,
      )
      if (n !== camSeq || !cam.open) return
      const list = $('webcams')
      list.replaceChildren(
        new Option('Default camera', ''),
        ...inputs.map((d, i) => new Option(d.label || 'Camera ' + (i + 1), d.deviceId)),
      )
      list.value = track.getSettings?.().deviceId || ''
      $('camPick').hidden = !inputs.length
    } catch {}
  }
  async function openCam(id = '') {
    stopCam()
    if (!cam.open) cam.showModal()
    let n = camSeq
    const current = () => n === camSeq && cam.open
    $('retry').hidden = true
    $('camTips').open = false
    statusCam('Waiting for your browser. Choose Allow when it asks to use the camera.')
    if (!navigator.mediaDevices?.getUserMedia || window.isSecureContext === false)
      return failure('Missing')
    let policy = document.permissionsPolicy || document.featurePolicy
    if (policy?.allowsFeature?.('camera') === false) return failure('SecurityError')
    camTimer = setTimeout(() => {
      if (current()) {
        statusCam('Still waiting for permission. Check the camera icon beside the address bar.')
        $('retry').hidden = false
        $('camTips').open = true
      }
    }, 12000)
    try {
      let live
      try {
        live = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: id ? { deviceId: { exact: id } } : true,
        })
      } catch (e) {
        if (!current()) return
        if (id && ['NotFoundError', 'OverconstrainedError'].includes(e.name))
          live = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
        else throw e
      }
      if (!current()) {
        live.getTracks().forEach((t) => t.stop())
        return
      }
      clearTimeout(camTimer)
      stream = live
      let track = live.getVideoTracks()[0]
      if (!track) return failure('NotFoundError')
      track.onended = () => {
        if (current()) failure('Ended')
      }
      devices(n, track)
      video.muted = true
      video.playsInline = true
      video.hidden = false
      video.srcObject = live
      statusCam('Starting video preview…')
      camTimer = setTimeout(() => {
        if (current()) failure('NoPreview')
      }, 12000)
      try {
        await video.play()
      } catch {
        if (current()) failure('Playback')
        return
      }
      if (!current()) return
      if (track.applyConstraints)
        track.applyConstraints({ width: { ideal: 1920 }, height: { ideal: 1080 } }).catch(() => {})
      function ready() {
        if (!current()) return
        if (!video.videoWidth || !video.videoHeight || video.readyState < 2 || track.muted) {
          frameTimer = setTimeout(ready, 80)
          return
        }
        clearTimeout(camTimer)
        $('take').disabled = false
        $('retry').hidden = true
        statusCam('Frame your page and choose Capture photo.')
      }
      ready()
    } catch (e) {
      if (current()) failure(e.name || 'Unknown error')
    }
  }
  $('camera').onclick = () => openCam()
  $('webcams').onchange = (e) => openCam(e.target.value)
  $('retry').onclick = () => openCam()
  $('take').onclick = async () => {
    if (!stream || $('take').disabled) return
    if (
      !video.videoWidth ||
      !video.videoHeight ||
      video.readyState < 2 ||
      stream.getVideoTracks()[0]?.muted
    )
      return failure('NoPreview')
    let n = camSeq
    $('take').disabled = true
    try {
      let C = canvas(video.videoWidth, video.videoHeight)
      C.getContext('2d').drawImage(video, 0, 0)
      let blob = await jpeg(C)
      if (!blob) throw Error('No photo')
      if (n !== camSeq || !cam.open) return
      const multiple = $('series').checked
      if (!multiple) endCam()
      const count = state.pages.length
      await load([new File([blob], 'Capture ' + (count + 1) + '.jpg', { type: 'image/jpeg' })], multiple)
      if (multiple && n === camSeq) {
        $('take').disabled = false
        statusCam(
          state.pages.length > count
            ? 'Added page ' + state.pages.length + '. Capture another or close to finish.'
            : 'Capture failed. Try again.',
        )
      }
    } catch {
      if (n === camSeq) {
        $('take').disabled = false
        statusCam('Could not save the frame. Try capturing again.')
      }
    }
  }
  $('fallback').onclick = () => {
    endCam()
    $('native').click()
  }
  $('native').onchange = (e) => {
    load([...e.target.files])
    e.target.value = ''
  }
}
