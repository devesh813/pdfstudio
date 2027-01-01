# PDF Studio

**Build a PDF on your own computer.** Combine files, scan notes, arrange photos, sign pages and export a finished PDF without an account, a server or a connection.

![Latest stable version](https://img.shields.io/github/v/release/devesh813/pdfstudio?label=stable)

## Download PDF Studio

Choose your device below. Each link downloads the **latest stable version**. For a fully offline editor without a desktop installation, choose **Browser**.

| Device | Download | How to open |
| --- | --- | --- |
| Windows 10/11 (x64) | [Windows ZIP](https://github.com/devesh813/pdfstudio/releases/latest/download/PDF-Studio-win32-x64.zip) | Extract the entire ZIP and run **PDF Studio.exe**. |
| Mac (Apple silicon) | [Mac ARM64 ZIP](https://github.com/devesh813/pdfstudio/releases/latest/download/PDF-Studio-darwin-arm64.zip) | Extract and open **PDF Studio.app**. |
| Mac (Intel) | [Mac Intel ZIP](https://github.com/devesh813/pdfstudio/releases/latest/download/PDF-Studio-darwin-x64.zip) | Extract and open **PDF Studio.app**. |
| Linux (x64) | [Linux ZIP](https://github.com/devesh813/pdfstudio/releases/latest/download/PDF-Studio-linux-x64.zip) | Extract to a path without spaces. Run **pdf-studio** with Chromium sandbox support. |
| **Browser** | [Offline HTML](https://github.com/devesh813/pdfstudio/releases/latest/download/PDF-Studio.html) | Save the file and open it in Chrome or Edge. |
| Browser with optional online sharing | [PaperDrop HTML](https://github.com/devesh813/pdfstudio/releases/latest/download/PDF-Studio-PaperDrop.html) | Save and open in Chrome or Edge. Creating a sharing link requires internet access. |
| Windows or Mac with browser camera restrictions | [Optional launcher ZIP](https://github.com/devesh813/pdfstudio/releases/latest/download/PDF-Studio-Laptop.zip) | Extract and follow **README.txt**. This launcher requires Python 3.8 or newer. |

Desktop downloads include the Electron runtime. Keep the extracted folder together. No Python, npm, app store or local web server is needed. These builds have no publisher certificate or Apple notarization. If your system blocks a build, use the standalone HTML. Keep system security protections enabled.

## Check your version

Open **Help & About** to see your version. To update, save your work and download a fresh copy from the table above. For desktop builds, extract the new package to a fresh folder. Older copies do not update automatically.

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

The **PaperDrop edition** in the table above includes **Share PDF**. Only creating a link uploads an encrypted copy to the hosted service. Anyone with the complete link or QR can download it after accepting. Keep the editor tab open for early revocation. Expiry options are 10 minutes, 1 hour and 24 hours. The maximum PDF size is 10 MB. Encrypted objects are cleaned up on later access or uploads. Previously downloaded copies remain accessible.

## Build and test

Run `python3 build.py` to build both browser editions and the optional launcher from vendored dependencies, offline. Run `node tests/share.cjs` with Node 22+. For the offline browser test install Playwright and set `CHROMIUM` to a compatible Chrome executable before running `node tests/offline.cjs`.

`python3 desktop/pack.py win32-x64` packages the local edition from a Unix environment with zip/unzip. Targets also include linux-x64, darwin-x64 and darwin-arm64. Build Mac packages on macOS. The packager verifies official runtime checksums. For offline packaging, set RUNTIME_DIR to a folder containing the matching Electron archive.

The editor starts in [src/main.mjs](src/main.mjs). [app.html](app.html) contains the interface and [src/studio.css](src/studio.css) contains its styles. Run `python3 build.py` to bundle the modules and local assets into standalone HTML files. See the [development guide](CONTRIBUTING.md) for module boundaries and tests. worker.js runs OCR. paperdrop/index.js is the optional hosted service and requires an R2 BUCKET binding. Deploying it is separate from desktop builds.

PDF.js and Tesseract use Apache 2.0. pdf-lib and qrcode-generator use MIT. See the bundled licenses and inline notices.

## Feedback and development

Developed by [devesh813](https://github.com/devesh813). [Share feedback](https://github.com/devesh813/pdfstudio/issues/new) with steps to reproduce, app edition and operating system. GitHub issues are public. Leave out private files and signatures.

New changes go through [feature branches and pull requests](CONTRIBUTING.md). PR builds are for testing. For everyday use, choose a download from the table above.

[Release notes and previous versions](https://github.com/devesh813/pdfstudio/releases)
