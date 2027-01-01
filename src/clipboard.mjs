export function createClipboard({ $, navigator, ClipboardItem }) {
  return async function copyLink(url) {
    try {
      try {
        let item = new ClipboardItem({
          'text/plain': new Blob([url], { type: 'text/plain' }),
          'text/html': new Blob(
            ['<a href="' + url + '"><strong>📄 PaperDrop — Download PDF</strong></a>'],
            { type: 'text/html' },
          ),
        })
        await navigator.clipboard.write([item])
      } catch {
        await navigator.clipboard.writeText(url)
      }
      $('copyLink').textContent = 'Copied'
    } catch {
      let box = $('urlText')
      box.parentElement.open = true
      box.focus()
      box.select()
      $('shareNote').textContent = 'Press Ctrl+C or ⌘C to copy the selected link.'
    }
  }
}
