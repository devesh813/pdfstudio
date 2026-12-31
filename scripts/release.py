"""Verify the exact tested artifacts, then publish a complete GitHub release."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
from zipfile import ZipFile

from version import plan

TARGETS = ("win32-x64", "linux-x64", "darwin-arm64", "darwin-x64")
FILES = ["PDF-Studio.html", "PDF-Studio-PaperDrop.html", "PDF-Studio-Laptop.zip"]
FILES.extend(f"PDF-Studio-{target}.zip" for target in TARGETS)
CHECKSUMS = "SHA256SUMS.txt"


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def digest(path):
    with path.open("rb") as src:
        return hashlib.file_digest(src, "sha256").hexdigest()


def verify(folder, version, build):
    names = {f.name for f in folder.iterdir()} - {CHECKSUMS}
    require(names == set(FILES), f"Unexpected or missing assets: {names ^ set(FILES)}")
    local = (folder / FILES[0]).read_bytes()
    online = (folder / FILES[1]).read_bytes()
    for html in (local, online):
        require(f'id="appVersion">v{version}<'.encode() in html and
                f'id="buildId">{build}<'.encode() in html, "Wrong HTML build")
    require(b"connect-src 'none'" in local and b'id="share"' not in local, "Wrong local edition")
    require(b'id="share"' in online, "Missing PaperDrop edition")
    with ZipFile(folder / FILES[2]) as z:
        require(z.read(FILES[0]) == local and FILES[0].encode() in z.read("start.py"), "Wrong launcher")
    for target in TARGETS:
        name = f"PDF-Studio-{target}.zip"
        root = "PDF-Studio/"
        mac = target.startswith("darwin")
        resources = "PDF Studio.app/Contents/Resources/" if mac else "resources/"
        editor = root + resources + "app/"
        with ZipFile(folder / name) as z:
            require(z.testzip() is None, f"Damaged {name}")
            require(z.read(editor + "index.html") == local, f"Editor mismatch in {name}")
            package = json.loads(z.read(editor + "package.json"))
            require(package["version"] == version and package["build"] == build, f"Wrong version in {name}")
    hashes = {name: digest(folder / name) for name in sorted(FILES)}
    sums = folder / CHECKSUMS
    sums.write_text("".join(f"{h}  {name}\n" for name,h in hashes.items()))
    hashes[CHECKSUMS] = digest(sums)
    print(f"Verified {len(FILES)} packages for v{version} ({build})")
    return hashes


def gh(*args):
    return subprocess.check_output(["gh", *args], text=True).strip()


def publish(folder, hashes, values):
    require(values["publish"] == "true", "Only a new main commit can publish")
    sha = os.environ["GITHUB_SHA"]
    tag = "v" + values["version"]
    repo = os.environ["GITHUB_REPOSITORY"]
    endpoint = f"repos/{repo}/releases"

    def matching_release():
        pages = json.loads(gh("api", endpoint, "--paginate", "--slurp"))
        return next((r for page in pages for r in page if r["tag_name"] == tag), None)

    release = matching_release()
    if not release:
        notes = [
            "Download the ZIP for your system, extract the whole folder and open PDF Studio. "
            "Windows uses win32-x64. Apple silicon uses darwin-arm64 and Intel Macs use darwin-x64. "
            "Desktop builds have no publisher signature or Apple notarization.\n\n"
            "The standalone PDF-Studio.html works offline. PaperDrop is the separate edition with optional uploads. "
            "Save your work before switching versions. Open Help & About to check the installed build."
        ]
        args = ["release","create",tag,"--repo",repo,"--draft","--target",sha,
                "--title",f"PDF Studio {values['version']}","--generate-notes","--notes",notes[0]]
        if values["previous"]:
            args.extend(["--notes-start-tag",values["previous"]])
        gh(*args)
        release = matching_release()
    require(release and release["draft"] and release["target_commitish"] == sha,
            "Refusing to overwrite a published version or another commit's draft")
    # Retry only the matching unpublished draft. Interruptions leave stable downloads intact.
    gh("release","upload",tag,"--repo",repo,"--clobber",*(str(folder/name) for name in hashes))
    url = endpoint + "/" + str(release["id"])
    staged = json.loads(gh("api",url))
    require(staged["draft"] and staged["target_commitish"] == sha, "Draft changed during upload")
    uploaded = {a["name"]:a.get("digest") for a in staged["assets"] if a["state"] == "uploaded"}
    require(len(staged["assets"]) == len(hashes) and uploaded == {n:"sha256:"+h for n,h in hashes.items()},
            "GitHub asset checksums did not match. Draft left unpublished.")
    result = json.loads(gh("api","-X","PATCH",url,"-F","draft=false","-f","make_latest=true"))
    require(not result["draft"] and result["tag_name"] == tag, "Publication not confirmed")
    print(result["html_url"])


if __name__ == "__main__":
    directory = Path("packages")
    version = os.environ["STUDIO_VERSION"]
    build = os.environ["STUDIO_BUILD"]
    hashes = verify(directory, version, build)
    if sys.argv[1:] == ["--publish"]:
        values = plan()
        require(values["version"] == version and values["build"] == build, "Version changed since build")
        publish(directory, hashes, values)
