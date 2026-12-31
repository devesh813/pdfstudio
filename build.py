"""Build local-only and optional online-sharing editions using vendored assets."""
import base64
import os
import zipfile
from pathlib import Path

os.chdir(Path(__file__).resolve().parent)
dist = Path("dist")
dist.mkdir(exist_ok=True)
source = Path("app.html").read_text(encoding="utf8")
vendor = Path("package")
ocr = Path("ocr/package")

def offline(html):
    for start, end in [('<button id="share">','</aside>'),
                       ('<dialog id="transfer">','</dialog>'),
                       ("const host='https://paperdrop.",'\nrender()\ninitLocal()')]:
        i = html.index(start)
        j = html.index(end, i)
        if end == '</dialog>':
            j += len(end)
        html = html[:i]+html[j:]
    return (html.replace('connect-src https://paperdrop.orangemagpie512.chatgpt.site',"connect-src 'none'; form-action 'none'; base-uri 'none'")
            .replace('Uploads only when you create a share link','Local edition · No uploads')
            .replace('Offline · v1.0','Local only · v1.0'))

def bundle(html, name):
    assets = dict(PDF=(vendor/'build/pdf.min.mjs').read_bytes(),
                  WORKER=(vendor/'build/pdf.worker.min.mjs').read_bytes(),
                  OCR=(ocr/'tesseract-core-lstm.wasm.js').read_bytes()+b'\n'+Path('worker.js').read_bytes(),
                  LANG=(ocr/'4.0.0_best_int/eng.traineddata.gz').read_bytes())
    for key, data in assets.items():
        html = html.replace('__'+key+'__',base64.b64encode(data).decode())
    html = html.replace('__LIB__',(vendor/'dist/pdf-lib.min.js').read_text(encoding='utf8').replace('</script',r'<\/script'))
    for path in (vendor/'LICENSE',vendor/'LICENSE.md',ocr/'LICENSE'):
        html += '\n<!-- '+path.read_text(encoding='utf8').replace('--','- -')+' -->'
    out = dist/name
    out.write_bytes(html.encode())
    return out

local = bundle(offline(source),'PDF-Studio-v1.0.html')
bundle(source,'PDF-Studio-PaperDrop-v1.0.html')
with zipfile.ZipFile(dist/'PDF-Studio-Laptop-v1.0.zip','w',zipfile.ZIP_DEFLATED) as z:
    z.write(local,local.name)
    for name in ['README.txt','Start-Mac.command','Start-Windows.cmd','start.py']:
        z.write(Path('launcher')/name,name)
