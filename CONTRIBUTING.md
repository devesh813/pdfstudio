# PDF Studio changes

Keep the current public release available while testing new work.

1. Start each change from up-to-date main. Create a new branch such as `feature/faster-local-exports`, `fix/camera-retry` or `docs/setup`.
2. Edit the source, then run `python3 build.py`. Commit the source and corresponding files under dist together. Keep personal files, generated test PDFs and credentials out of commits.
3. Push the feature branch and open a pull request against main. Describe the change, test procedure, privacy impact and any limitations. For timing changes, compare the same inputs in the same environment.
4. Check the offline tests, browser and desktop builds. Download the matching desktop artifact from the PR workflow and try a representative project. Report issues on the PR without attaching private documents.
5. After final review and approval, squash-merge the PR. Keep main unchanged until then. For app changes, the resulting push to main triggers [automatic publication](#automatic-releases).

These are contribution guidelines. They do not impose GitHub repository rules or branch protection.

## Local checks

Use Node 22+ and Playwright with Chromium for the browser tests. Set CHROMIUM to your Chrome executable if using an existing installation.

```sh
python3 build.py
python3 -m unittest discover -s tests -p 'test_*.py'
node tests/syntax.cjs
node tests/share.cjs
node tests/offline.cjs
node tests/invalidation.cjs
node tests/performance.cjs
```

The benchmark creates four single-page PDFs and four 1600 × 2000 images offline. Run it with an optional path to an older standalone HTML build for comparison. Time to both sizes includes import. Export time starts on clicking Download after sizing and ends when the browser download is available on disk. Timing varies by machine. Compare medians across multiple runs.

## Automatic releases

- **Feature branch → PR** runs tests, builds all editions, launches Windows and Linux, and verifies the full download set. The Actions run contains preview artifacts. Each preview shows the proposed patch version, run number and test commit. The release job is skipped.
- **Merge → main** repeats checks on the merged commit. Pushes limited to README.md, CONTRIBUTING.md, CHANGELOG.md, docs/ or the packaging workflow skip automatic publication. PR checks still run. Including an app change in the same push triggers the normal release process. Workflow runs queue per ref. The highest stable Git tag supplies the next patch number, including the legacy v1.0 → v1.0.1 transition. Use descriptive PR titles for GitHub's generated notes.
- **Publish** uses a separate job with write access. The job rechecks artifacts, stages a draft, compares GitHub's upload digests to the local hashes, and makes it the latest public release only after all checks pass. The stable filenames keep the README links current without another commit. Checksums are in SHA256SUMS.txt.
- **Recovery** starts with the failed step in Actions → Package PDF Studio. Rerun failed jobs for a transient failure. A same-commit draft can resume. If a draft for another commit already holds the tag, inspect it before proceeding. Never reuse a published tag. A manual run from main can recover a missed release. Already published commits are skipped. Feature branch runs cannot publish.
- **Verify** at Releases → Latest. Check the tag, the seven downloads plus checksum file, and the installed Help & About build against the first eight characters of the merge commit. Running the older executable or HTML still runs older code.

Local builds show Development. CI sets STUDIO_VERSION and STUDIO_BUILD. Do not commit a release number to app.html or manually retag the dist files.
