"""Package an official Electron archive with the local-only editor."""
import hashlib, os, sys, shutil, subprocess, tempfile, urllib.request, plistlib
from pathlib import Path

os.chdir(Path(__file__).resolve().parent.parent)
checksums = {
    'linux-x64':'274b637d90afc70e027efac2423161769b4ccc953c3af248d0287af6e6fe5d4c',
    'win32-x64':'ecd177071a451c969516cc945187ea1c9dcd5c95804c852081e8d36a994c7600',
    'darwin-arm64':'84f1ec67f762bcdefc201c230cbbf289259e9e095ff7327094f6a3c9776a9cb2',
    'darwin-x64':'f95e531c5e2c6ecc4f867b9b8f3e5d636115e4f4cd55b34acc74ff43e6119a5b',
}
target = sys.argv[1]
mac = target.startswith('darwin')
win = target.startswith('win32')
version = '45.8.3'
filename = f'electron-v{version}-{target}.zip'
archive = Path(os.environ.get('RUNTIME_DIR', 'build')) / filename
archive.parent.mkdir(exist_ok=True)
if not archive.exists():
    urllib.request.urlretrieve(f'https://github.com/electron/electron/releases/download/v{version}/{filename}', archive)
if hashlib.sha256(archive.read_bytes()).hexdigest() != checksums[target]:
    sys.exit('Unexpected Electron checksum')
folder = Path('build')/target/'PDF-Studio'
if folder.exists():
    shutil.rmtree(folder)
folder.mkdir(parents=True)
subprocess.run(['unzip','-q',archive,'-d',folder],check=True)
if mac:
    if sys.platform!='darwin':
        sys.exit('Use a Mac runner for ad hoc signing')
    app = folder/'PDF Studio.app'
    (folder/'Electron.app').rename(app)
    plist = app/'Contents/Info.plist'
    info = plistlib.loads(plist.read_bytes())
    info.update(CFBundleName='PDF Studio',CFBundleDisplayName='PDF Studio',CFBundleIdentifier='io.github.devesh813.pdfstudio',
                NSCameraUsageDescription='Capture a photo to add to your local PDF.')
    plist.write_bytes(plistlib.dumps(info))
    resources = app/'Contents/Resources'
else:
    resources = folder/'resources'
    (folder/('electron.exe' if win else 'electron')).rename(folder/('PDF Studio.exe' if win else 'pdf-studio'))
(resources/'default_app.asar').unlink(missing_ok=True)
dest = resources/'app'
dest.mkdir()
for name in ('main.cjs','package.json'):
    shutil.copy(Path('desktop')/name,dest)
shutil.copy('dist/PDF-Studio-v1.0.html',dest/'index.html')
if mac:
    subprocess.run(['codesign','--force','--deep','--sign','-',app],check=True)
    subprocess.run(['codesign','--verify','--deep',app],check=True)
out = Path(f'PDF-Studio-v1.0-{target}.zip').resolve()
out.unlink(missing_ok=True)
subprocess.run(['zip','-q','-1','-r','-y',out,folder.name],cwd=folder.parent,check=True)
