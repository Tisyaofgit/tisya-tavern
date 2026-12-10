#!/usr/bin/env python3
"""Inspect, recover, check, or non-force-publish a Tisya working tree."""
import argparse
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

SECRET_PATTERNS = {
    "GitHub token": re.compile(r"\b(?:github_pat_[A-Za-z0-9_]+|gh[pousr]_[A-Za-z0-9]+)\b"),
    "authorization value": re.compile(r"(?i)authorization\s*[:=]\s*(?:bearer|basic)\s+\S+"),
    "private key": re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
}


def git(repo, *args, capture=True, timeout=240):
    try:
        return subprocess.run(["git", *args], cwd=repo, text=True, encoding="utf-8", errors="replace", capture_output=capture, timeout=timeout)
    except subprocess.TimeoutExpired as error:
        stdout = error.stdout or ""
        stderr = (error.stderr or "") + f"\ngit command timed out after {timeout}s"
        return subprocess.CompletedProcess(["git", *args], 124, stdout, stderr)


def require(result, message):
    if result.returncode:
        detail = (result.stderr or result.stdout or "").strip()
        raise RuntimeError(message + (": " + detail if detail else ""))
    return result.stdout.strip() if result.stdout is not None else ""


def safe_remote(value):
    parsed = urlsplit(value)
    if parsed.username or parsed.password or SECRET_PATTERNS["GitHub token"].search(value):
        raise RuntimeError("remote must not contain credentials; use a credential helper or askpass outside the repository")
    return urlunsplit((parsed.scheme, parsed.hostname or "", parsed.path, "", "")) if parsed.scheme else value


def status(repo):
    print("repo=" + str(repo))
    print("git_metadata=" + str((repo / ".git").is_dir()).lower())
    print("node_dependencies=" + str((repo / "node_modules").is_dir()).lower())
    if not (repo / ".git").is_dir():
        return 0
    print("branch=" + require(git(repo, "branch", "--show-current"), "cannot read branch"))
    dirty = require(git(repo, "status", "--short"), "cannot read status")
    print(dirty if dirty else "worktree=clean")
    remote = git(repo, "remote", "get-url", "origin")
    if remote.returncode == 0:
        print("origin=" + safe_remote(remote.stdout.strip()))
    upstream = git(repo, "rev-list", "--left-right", "--count", "HEAD...@{upstream}")
    if upstream.returncode == 0:
        ahead, behind = upstream.stdout.split()
        print(f"ahead={ahead} behind={behind}")
    return 0


def doctor(repo):
    issues = []
    git_dir = (repo / ".git").is_dir()
    dependencies = (repo / "node_modules" / "happy-dom").is_dir()
    print("git_metadata=" + str(git_dir).lower())
    print("happy_dom=" + str(dependencies).lower())
    if not git_dir:
        issues.append("missing .git metadata")
    if not dependencies:
        issues.append("missing happy-dom dependency")
    brotli = subprocess.run([sys.executable, "-c", "import brotli"], capture_output=True)
    print("python_brotli=" + str(brotli.returncode == 0).lower())
    if brotli.returncode:
        issues.append("missing Python brotli")
    for relative in ("runtime.js", "templates/tisya-extension-book.json", "templates/tisya-beauty-book.json"):
        present = (repo / relative).is_file()
        print(f"artifact:{relative}=" + str(present).lower())
        if not present:
            issues.append("missing artifact " + relative)
    if git_dir:
        for key in ("user.name", "user.email"):
            value = git(repo, "config", "--local", "--get", key)
            print(key + "=" + ("configured" if value.returncode == 0 and value.stdout.strip() else "missing"))
            if value.returncode or not value.stdout.strip():
                issues.append("missing repo-local " + key)
    if issues:
        print("doctor_issues=" + "; ".join(issues), file=sys.stderr)
        return 1
    print("doctor=ok")
    return 0


def recover(repo, remote):
    remote = safe_remote(remote)
    if not (repo / ".git").is_dir():
        require(git(repo, "init"), "git init failed")
    current = git(repo, "remote", "get-url", "origin")
    if current.returncode:
        require(git(repo, "remote", "add", "origin", remote), "cannot add origin")
    elif safe_remote(current.stdout.strip()) != remote:
        raise RuntimeError("origin differs from the requested credential-free remote; refusing to replace it")
    require(git(repo, "config", "http.version", "HTTP/1.1"), "cannot set HTTP/1.1")
    fetched = git(repo, "fetch", "--no-tags", "origin", "main")
    if fetched.returncode:
        print("full fetch failed; retrying once with a blobless shallow fetch", file=sys.stderr)
        fetched = git(repo, "fetch", "--no-tags", "--depth=1", "--filter=blob:none", "origin", "main")
    require(fetched, "fetch failed")
    require(git(repo, "rev-parse", "--verify", "origin/main"), "origin/main missing after fetch")
    # Restore only metadata and the index; never check out over local sources.
    require(git(repo, "symbolic-ref", "HEAD", "refs/heads/main"), "cannot select main")
    require(git(repo, "reset", "--mixed", "origin/main"), "mixed reset failed")
    require(git(repo, "branch", "--set-upstream-to=origin/main", "main"), "cannot set upstream")
    if not (repo / "node_modules").is_dir() and (repo / "package.json").is_file():
        result = subprocess.run(["npm", "install", "--no-audit", "--no-fund"], cwd=repo)
        if result.returncode:
            raise RuntimeError("dependency installation failed")
    return status(repo)


def changed_files(repo):
    tracked = require(git(repo, "diff", "--name-only", "HEAD"), "cannot list changed files").splitlines()
    untracked = require(git(repo, "ls-files", "--others", "--exclude-standard"), "cannot list untracked files").splitlines()
    return sorted(set(tracked + untracked))


def check(repo):
    require(git(repo, "diff", "--check", "HEAD"), "whitespace validation failed")
    findings = []
    for relative in changed_files(repo):
        path = repo / relative
        if not path.is_file() or path.stat().st_size > 12_000_000:
            continue
        try:
            lines = path.read_text(encoding="utf-8").splitlines()
        except UnicodeDecodeError:
            continue
        for number, line in enumerate(lines, 1):
            for label, pattern in SECRET_PATTERNS.items():
                if pattern.search(line):
                    findings.append(f"{relative}:{number}: {label}")
    if findings:
        print("sensitive-content check failed:\n" + "\n".join(findings), file=sys.stderr)
        return 1
    print("diff_check=ok sensitive_content=clear")
    return 0


def verified_remote(repo):
    local = require(git(repo, "rev-parse", "HEAD"), "cannot read HEAD")
    readback = git(repo, "ls-remote", "origin", "refs/heads/main")
    remote = require(readback, "cannot read remote main; push result remains unknown").split()[0]
    if local != remote:
        print(f"remote readback does not match HEAD: local={local} remote={remote}", file=sys.stderr)
        return 3
    require(git(repo, "update-ref", "refs/remotes/origin/main", local), "cannot synchronize the verified remote tracking ref")
    counts = require(git(repo, "rev-list", "--left-right", "--count", "HEAD...origin/main"), "cannot compare with origin/main")
    if counts != "0\t0" and counts != "0 0":
        print("local and remote tracking refs are not synchronized: " + counts, file=sys.stderr)
        return 3
    dirty = require(git(repo, "status", "--porcelain"), "cannot read final worktree status")
    if dirty:
        print("remote matches HEAD but the worktree is not clean", file=sys.stderr)
        return 4
    print("remote_main_verified=" + remote)
    print("worktree=clean")
    return 0


def push(repo):
    if check(repo):
        return 1
    require(git(repo, "fetch", "origin", "main"), "fetch before push failed")
    counts = require(git(repo, "rev-list", "--left-right", "--count", "HEAD...origin/main"), "cannot compare with origin/main")
    ahead, behind = map(int, counts.split())
    if behind:
        print(f"remote advanced by {behind} commit(s); integrate it before pushing, no force push", file=sys.stderr)
        return 2
    if ahead:
        pushed = git(repo, "push", "origin", "main")
        if pushed.returncode:
            # The server may have accepted the commit before a transport error.
            readback = git(repo, "ls-remote", "origin", "refs/heads/main")
            local = require(git(repo, "rev-parse", "HEAD"), "cannot read HEAD")
            if readback.returncode == 0 and readback.stdout.split() and readback.stdout.split()[0] == local:
                print("push transport failed but remote readback already matches HEAD", file=sys.stderr)
            else:
                detail = (pushed.stderr or pushed.stdout or "").strip()
                raise RuntimeError("push failed; remote state was not accepted as verified" + (": " + detail if detail else ""))
    return verified_remote(repo)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("status", "doctor", "recover", "check", "push"))
    parser.add_argument("--repo", required=True)
    parser.add_argument("--remote", help="credential-free HTTPS remote, required by recover")
    args = parser.parse_args()
    repo = Path(args.repo).resolve()
    try:
        if args.command == "status":
            return status(repo)
        if args.command == "doctor":
            return doctor(repo)
        if args.command == "recover":
            if not args.remote:
                parser.error("recover requires --remote")
            return recover(repo, args.remote)
        if args.command == "check":
            return check(repo)
        return push(repo)
    except RuntimeError as error:
        print(str(error), file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
