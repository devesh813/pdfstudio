# PDF Studio changes

Keep the current public release available while testing new work.

1. Start each change from up-to-date main. Create a new branch such as `feature/faster-local-exports`, `fix/camera-retry` or `docs/setup`.
2. Edit the source, then run `python3 build.py`. Commit the source and corresponding files under dist together. Keep personal files, generated test PDFs and credentials out of commits.
3. Push the feature branch and open a pull request against main. Describe the change, test procedure, privacy impact and any limitations. For timing changes, compare the same inputs in the same environment.
4. Check the offline tests, browser and desktop builds. Download the matching desktop artifact from the PR workflow and try a representative project. Report issues on the PR without attaching private documents.
5. After final review and approval, squash-merge the PR. Keep main unchanged until then. A release is a separate decision. Update version numbers and release notes before staging a new tag.

These are contribution guidelines. They do not impose GitHub repository rules or branch protection.

## Local checks

Use Node 22+ and Playwright with Chromium for the browser tests. Set CHROMIUM to your Chrome executable if using an existing installation.

```sh
python3 build.py
node tests/syntax.cjs
node tests/share.cjs
node tests/offline.cjs
node tests/invalidation.cjs
node tests/performance.cjs
```

The benchmark creates four single-page PDFs and four 1600 × 2000 images offline. Run it with an optional path to an older standalone HTML build for comparison. Time to both sizes includes import. Export time starts on clicking Download after sizing and ends when the browser download is available on disk. Timing varies by machine. Compare medians across multiple runs.
