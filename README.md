# PDF Studio

**Build a PDF on your own computer.** Combine files, scan notes, arrange photos, sign pages and export a finished PDF without an account, a server or a connection.

## [Download the latest stable release](https://github.com/devesh813/pdfstudio/releases/latest)

[![Latest release](https://img.shields.io/github/v/release/devesh813/pdfstudio?label=stable)](https://github.com/devesh813/pdfstudio/releases/latest) · [Release notes and previous versions](https://github.com/devesh813/pdfstudio/releases)

The buttons below follow the latest published build starting with v1.0.1. While the first automated build is pending, use the [v1.0 downloads](https://github.com/devesh813/pdfstudio/releases/tag/v1.0).

| Device | Download | Open |
| --- | --- | --- |
| Windows 10/11, x64 | [Windows portable ZIP](https://github.com/devesh813/pdfstudio/releases/latest/download/PDF-Studio-win32-x64.zip) | Extract everything, then run **PDF Studio.exe** |
| Mac, Apple silicon | [Mac ARM64 ZIP](https://github.com/devesh813/pdfstudio/releases/latest/download/PDF-Studio-darwin-arm64.zip) | Extract and open **PDF Studio.app** |
| Mac, Intel | [Mac Intel ZIP](https://github.com/devesh813/pdfstudio/releases/latest/download/PDF-Studio-darwin-x64.zip) | Extract and open **PDF Studio.app** |
| Linux, x64 | [Linux ZIP](https://github.com/devesh813/pdfstudio/releases/latest/download/PDF-Studio-linux-x64.zip) | Extract to a path without spaces. Run **pdf-studio** in a desktop session with Chromium sandbox support |
| Browser | [Standalone HTML](https://github.com/devesh813/pdfstudio/releases/latest/download/PDF-Studio.html) | Save locally and open in a recent Chrome or Edge browser |

Desktop downloads include the Electron runtime. Keep the extracted folder together. No Python, npm, app store or local web server is needed. These builds have no publisher certificate or Apple notarization. If your system blocks a build, use the standalone HTML. Keep system security protections enabled.

[Optional browser launcher](https://github.com/devesh813/pdfstudio/releases/latest/download/PDF-Studio-Laptop.zip) requires Python 3.8 or newer and uses only the loopback interface. **Code → Download ZIP** contains development files. For a versioned build, use Releases.

## Check your version

Open **Help & About** to see the version and short commit ID. **Check for updates** opens the latest stable release in your browser only when clicked. Older copies without this button can use the [same release page](https://github.com/devesh813/pdfstudio/releases/latest). Save your work, download and extract the new package in a fresh folder, and launch the new copy. No background update checks or automatic installation.

## Recent changes

- Faster export after size calculation, with local background PDF assembly and reuse of completed results.
- Creator and feedback links in the editor. GitHub issues are public, so omit private documents.
- Tested builds on pull requests, automatic patch releases on main and checksums with every release.

## First document

1. Add PDFs or photos. For several camera shots, check **Capture multiple pages**.
2. Click a thumbnail for editing tools. **Edit photo → Auto crop & clean notes** works best on a bright page against a dark desk. Check edges before applying. Drag to adjust the crop manually.
3. Drag pages to reorder, select photos to combine, or open **Sign & annotate**. Double-click a page for the full-window reader. Use arrows to navigate, + and − to zoom, 0 to fit, and Esc to close.
4. Select output pages, page size and quality. Press Ctrl+S or ⌘S to export. Confirm the file was saved before closing. The editor can warn about unexported changes, but a browser cannot confirm completion of a download.

Use unlocked PDFs. Interactive forms, existing annotations and certificate signatures may not survive editing. Compact output can rasterize text. Keep the original files. A drawn or imported signature is a visual mark.

## Privacy

- **Desktop and standalone local builds** omit the uploader and use a content policy that blocks network connections. Desktop also filters requests in its Electron session. English OCR, PDF rendering and export are packaged locally. Camera capture asks for video only.
- Autosave is off by default. If enabled, the editor stores a draft including signatures in local IndexedDB. Turn it off to delete the draft. Drafts are tied to the same app or browser profile. They are not separately encrypted.
- Use a private, non-synced folder for sensitive documents. The app cannot control OS backups, cloud-synced folders, clipboard history, browser extensions or other users with device access.

### Optional online sharing

The separate [PaperDrop edition](https://github.com/devesh813/pdfstudio/releases/latest/download/PDF-Studio-PaperDrop.html) includes **Share PDF**. Only creating a link uploads an encrypted copy to the hosted service. Anyone with the complete link or QR can download it after accepting. Keep the editor tab open for early revocation. Expiry options are 10 minutes, 1 hour and 24 hours. The maximum PDF size is 10 MB. Encrypted objects are cleaned up on later access or uploads. Previously downloaded copies remain accessible.

## Build and test

Run `python3 build.py` to build both browser editions and the optional launcher from vendored dependencies, offline. Run `node tests/share.cjs` with Node 22+. For the offline browser test install Playwright and set `CHROMIUM` to a compatible Chrome executable before running `node tests/offline.cjs`.

`python3 desktop/pack.py win32-x64` packages the local edition from a Unix environment with zip/unzip. Targets also include linux-x64, darwin-x64 and darwin-arm64. Build Mac packages on macOS. The packager verifies official runtime checksums. For offline packaging, set RUNTIME_DIR to a folder containing the matching Electron archive.

The editor source is in app.html. worker.js runs OCR. paperdrop/index.js is the optional hosted service and requires an R2 BUCKET binding. Deploying it is separate from desktop builds.

PDF.js and Tesseract use Apache 2.0. pdf-lib and qrcode-generator use MIT. See the bundled licenses and inline notices.

## Feedback and development

Developed by [devesh813](https://github.com/devesh813). [Share feedback](https://github.com/devesh813/pdfstudio/issues/new) with steps to reproduce, app edition and operating system. GitHub issues are public. Leave out private files and signatures.

New changes go through [feature branches and pull requests](CONTRIBUTING.md). PR builds are for testing. For everyday use, download the latest public release.
