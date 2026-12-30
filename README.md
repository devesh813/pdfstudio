# PDF Studio

An offline PDF editor for combining PDFs, photos and camera scans. Organize pages, sign documents and compare export sizes locally. PaperDrop adds optional encrypted sharing by temporary link or QR code.

## Get started

Download [PDF Studio](dist/PDF-Studio-v0.98.html) using GitHub’s **Download raw file** button, then open the saved HTML file in a modern desktop browser. The [laptop package](dist/PDF-Studio-Laptop-v0.98.zip) includes a loopback launcher for Windows and macOS. Extract it first. The launcher requires Python 3.8 or newer.

## Share a document

Choose **Share PDF**, set an expiry and create the link. The PDF and name are encrypted on the device. Anyone with the full link or QR code can download a copy after accepting the prompt. Rich text destinations can display **📄 PaperDrop — Download PDF**. Plain text destinations receive the URL.

The service accepts single PDFs up to 10 MB. Keep the editor open to revoke a link early. Links expire after 10 minutes, an hour or a day. Expired documents become inaccessible and are cleaned up on access or later uploads. Revocation does not erase downloaded copies.

## Development

Run `python3 build.py` from the checkout to regenerate both files in `dist/`. Run `node tests/share.cjs` with Node 22 or later to test the clipboard and recipient flow offline.

- `app.html` contains the editor source and QR generator.
- `worker.js` runs offline OCR. The vendored dependencies in `package/` and `ocr/` support offline builds.
- `paperdrop/index.js` contains the hosted download page and worker API. It requires an R2 binding named `BUCKET`. Publishing that service is separate from building the local editor. If you host it yourself, update the editor host and its content security policy together.

PDF.js and Tesseract use Apache 2.0. pdf-lib and qrcode-generator use MIT. See the included licenses and inline notices.
