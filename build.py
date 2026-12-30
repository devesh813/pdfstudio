"""Build the standalone editor and optional laptop launcher without a network connection."""
import os, zipfile
from pathlib import Path
os.chdir(Path(__file__).resolve().parent)
Path("dist").mkdir(exist_ok=True)
import pathlib,base64
p=pathlib.Path
s=p('app.html').read_text()
for key,path in [('LIB','dist/pdf-lib.min.js'),('PDF','build/pdf.min.mjs'),('WORKER','build/pdf.worker.min.mjs')]:
 b=p('package/'+path).read_bytes()
 s=s.replace('__'+key+'__',b.decode().replace('</script','<\\/script') if key=='LIB' else base64.b64encode(b).decode())
s+='\n<!-- '+(p('package/LICENSE').read_text()+p('package/LICENSE.md').read_text()).replace('--','- -')+' -->'
p('dist/PDF-Studio-v0.98.html').write_text(s)
from pathlib import Path as p
import base64
out=p('dist/PDF-Studio-v0.98.html')
s=out.read_text()
for k,v in [('OCR',p('ocr/package/tesseract-core-lstm.wasm.js').read_bytes()+b'\n'+p('worker.js').read_bytes()),('LANG',p('ocr/package/4.0.0_best_int/eng.traineddata.gz').read_bytes())]:
 s=s.replace('__'+k+'__',base64.b64encode(v).decode())
out.write_text(s+'\n<!-- Tesseract.js-core 5.1.1 and Tesseract English traineddata, Apache License 2.0\n'+p('ocr/package/LICENSE').read_text().replace('--','- -')+' -->')

with zipfile.ZipFile('dist/PDF-Studio-Laptop-v0.98.zip','w',zipfile.ZIP_DEFLATED) as bundle:
    bundle.write(out,out.name)
    for name in ['README.txt','Start-Mac.command','Start-Windows.cmd','start.py']:
        bundle.write(Path('launcher')/name,name)
