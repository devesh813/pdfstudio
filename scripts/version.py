"""Plan a patch release from Git tags. Does not write a tag or edit source."""
import os
import re
import subprocess


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def parse(tag):
    match = re.fullmatch(r"v(0|[1-9]\d*)\.(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?", tag)
    if match:
        return tuple(int(n or 0) for n in match.groups())


def next_patch(tags):
    candidates = [(parse(t), t) for t in tags if parse(t)]
    (major, minor, patch), previous = max(candidates, default=((1, 0, 0), ""))
    return f"{major}.{minor}.{patch+1}", previous


def plan():
    sha = git("rev-parse", "HEAD")
    version, previous = next_patch(git("tag", "--list", "v*").splitlines())
    publish = os.environ.get("GITHUB_EVENT_NAME") in ("push", "workflow_dispatch") and os.environ.get("GITHUB_REF") == "refs/heads/main"
    if publish:
        if sha != os.environ["GITHUB_SHA"]:
            raise RuntimeError("Checkout does not match the triggering commit")
        if previous:
            base = git("rev-list", "-1", previous)
            if base == sha or subprocess.run(["git", "merge-base", "--is-ancestor", base, sha]).returncode != 0:
                print(f"{sha} already released or behind {previous}. Skipping publication.")
                publish = False
    if not publish:
        version += "-preview." + os.environ.get("GITHUB_RUN_NUMBER", "0")
    return dict(version=version, previous=previous, build=sha[:8], publish=str(publish).lower())


if __name__ == "__main__":
    values = plan()
    print(values)
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as output:
            for key, value in values.items():
                print(f"{key}={value}", file=output)
