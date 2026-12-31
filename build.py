"""Build local-only and optional online-sharing editions using vendored assets."""
import base64
import json, re
import os
import zipfile
from pathlib import Path

os.chdir(Path(__file__).resolve().parent)
dist = Path("dist")
dist.mkdir(exist_ok=True)
source = Path("app.html").read_text(encoding="utf8")
version = os.environ.get("STUDIO_VERSION", "0.0.0-dev")
build = os.environ.get("STUDIO_BUILD", "local")
if not re.fullmatch(r"\d+\.\d+\.\d+(-dev|-preview\.\d+)?", version) or not re.fullmatch(r"local|[a-f0-9]{8}", build):
    raise ValueError("Invalid build metadata")
label = "Development" if version == "0.0.0-dev" else "v" + version
source = source.replace("__VERSION__", label).replace("__BUILD__", build)
(dist/"build.json").write_text(json.dumps({"version": version, "build": build}) + "\n")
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
            .replace('Offline · ','Local only · '))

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

local = bundle(offline(source),'PDF-Studio.html')
bundle(source,'PDF-Studio-PaperDrop.html')
with zipfile.ZipFile(dist/'PDF-Studio-Laptop.zip','w',zipfile.ZIP_DEFLATED) as z:
    z.write(local,local.name)
    for name in ['README.txt','Start-Mac.command','Start-Windows.cmd','start.py']:
        if name == 'README.txt':
            text = (Path('launcher')/name).read_text(encoding='utf8')
            z.writestr(name, f"{label} · Build {build}\n" + text)
        else:
            z.write(Path('launcher')/name,name)
