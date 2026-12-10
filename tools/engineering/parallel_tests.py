#!/usr/bin/env python3
"""Run Node test files in small parallel shards and aggregate TAP totals."""
import argparse
import ast
import concurrent.futures
import re
import subprocess
import sys
import time
from pathlib import Path

TOTAL = re.compile(r"^# (tests|pass|fail|cancelled|skipped|todo) (\d+)$", re.M)
SUBTEST = re.compile(r"^# Subtest: (.+?)\s*$", re.M)
FAILURE = re.compile(r"^(not ok \d+ - .*?)(?=^# Subtest:|^1\.\.|^# tests )", re.M | re.S)
NODE_TEST = ("node", "--test", "--test-reporter=tap")
TEST_CALL = re.compile(r"^[ \t]*test(?:\.(?:only|skip|todo))?\s*\(", re.M)
TEST_NAME = re.compile(r"""\s*((['"])(?:\\.|(?!\2)[^\\\r\n])*\2)\s*,""")


def discover_test_names(repo, file):
    source = (repo / file).read_text(encoding="utf-8")
    names = []
    for call in TEST_CALL.finditer(source):
        match = TEST_NAME.match(source, call.end())
        if not match:
            raise ValueError(f"{file} has a non-literal test name; keep this file as one test run")
        names.append(ast.literal_eval(match.group(1)))
    if not names or len(names) != len(set(names)):
        raise ValueError(f"{file} needs unique literal test names for name sharding")
    return names



def run(command, cwd, timeout):
    started = time.monotonic()
    try:
        result = subprocess.run(command, cwd=cwd, text=True, encoding="utf-8", errors="replace", capture_output=True, timeout=timeout)
        output = result.stdout + result.stderr
        code = result.returncode
    except subprocess.TimeoutExpired as error:
        output = (error.stdout or "") + (error.stderr or "") if isinstance(error.stdout or "", str) else "shard timed out"
        code = 124
    counts = {key: 0 for key in ("tests", "pass", "fail", "cancelled", "skipped", "todo")}
    for key, value in TOTAL.findall(output):
        counts[key] = int(value)
    if code == 0 and (not counts["tests"] or ("--test-name-pattern" in command and SUBTEST.findall(output) == [command[-1]])):
        code = 96
    return code, counts, output, time.monotonic() - started


def exact_pattern(names):
    # Node uses JavaScript regular expressions. Do not escape literal spaces.
    return "^(?:" + "|".join(re.escape(name).replace(r"\ ", " ") for name in names) + ")$"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+", help="test files relative to --repo")
    parser.add_argument("--repo", required=True)
    parser.add_argument("--jobs", type=int, default=2)
    parser.add_argument("--shard-size", type=int, default=8, help="tests per name shard, or files per file shard")
    parser.add_argument("--split-names", action="store_true", help="discover and split top-level tests in one large file")
    parser.add_argument("--timeout", type=int, default=300, help="seconds per shard")
    args = parser.parse_args()
    repo = Path(args.repo).resolve()
    if args.jobs < 1 or args.shard_size < 1:
        parser.error("--jobs and --shard-size must be positive")
    jobs = []
    if args.split_names:
        if len(args.files) != 1:
            parser.error("--split-names accepts exactly one test file")
        file = args.files[0]
        try:
            names = discover_test_names(repo, file)
        except (OSError, ValueError, SyntaxError) as error:
            parser.error(str(error))
        for offset in range(0, len(names), args.shard_size):
            selected = names[offset:offset + args.shard_size]
            jobs.append((f"{file} names {offset + 1}-{offset + len(selected)}/{len(names)}", [*NODE_TEST, "--test-name-pattern", exact_pattern(selected), file]))
    else:
        for offset in range(0, len(args.files), args.shard_size):
            files = args.files[offset:offset + args.shard_size]
            jobs.append((" ".join(files), [*NODE_TEST, *files]))
    totals = {key: 0 for key in ("tests", "pass", "fail", "cancelled", "skipped", "todo")}
    failed = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.jobs) as pool:
        futures = {pool.submit(run, command, repo, args.timeout): label for label, command in jobs}
        for future in concurrent.futures.as_completed(futures):
            label = futures[future]
            code, counts, output, elapsed = future.result()
            if counts["tests"] != sum(counts[key] for key in ("pass", "fail", "cancelled", "skipped", "todo")):
                code = 98
            for key in totals:
                totals[key] += counts[key]
            print(f"{'ok' if code == 0 else 'FAIL'} {label}: pass={counts['pass']} fail={counts['fail']} cancelled={counts['cancelled']} skipped={counts['skipped']} seconds={elapsed:.1f}", flush=True)
            if code or counts["fail"] or counts["cancelled"]:
                failed.append((label, output))
    print("TOTAL " + " ".join(f"{key}={value}" for key, value in totals.items()))
    if totals["tests"] != sum(totals[key] for key in ("pass", "fail", "cancelled", "skipped", "todo")):
        print("TAP total identity failed", file=sys.stderr)
        return 2
    for label, output in failed:
        failures = FAILURE.findall(output)
        excerpt = "\n".join(failures) if failures else output[-8000:]
        print(f"\nFAILED SHARD: {label}\n{excerpt}", file=sys.stderr)
    return 1 if failed or totals["fail"] or totals["cancelled"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
