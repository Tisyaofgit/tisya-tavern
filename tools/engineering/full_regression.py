#!/usr/bin/env python3
"""Run the complete Node suite with bounded shards and per-file TAP totals."""
import argparse
import concurrent.futures
import fnmatch
import sys
from collections import defaultdict
from pathlib import Path

from parallel_tests import FAILURE, SUBTEST, exact_pattern, run

KEYS = ("tests", "pass", "fail", "cancelled", "skipped", "todo")
DEFAULT_LARGE = ("shell.test.js",)
DEFAULT_ISOLATE = ()


def empty_counts():
    return {key: 0 for key in KEYS}


def discovery(repo, file, timeout):
    code, _, output, _ = run(["node", "--test", "--test-reporter=tap", "--test-name-pattern", "a^", file], repo, timeout)
    if code:
        raise RuntimeError(f"test discovery failed for {file}:\n{output[-6000:]}")
    names = SUBTEST.findall(output)
    if not names:
        raise RuntimeError(f"no top-level tests discovered in {file}")
    return names


def execute(repo, group, timeout):
    results = []
    for file, label, command in group:
        code, counts, output, elapsed = run(command, repo, timeout)
        if counts["tests"] != sum(counts[key] for key in KEYS[1:]):
            code = 98
        results.append({"file": file, "label": label, "code": code, "counts": counts, "output": output, "elapsed": elapsed})
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", required=True)
    parser.add_argument("--jobs", type=int, default=2)
    parser.add_argument("--shard-size", type=int, default=3, help="small files per worker group; each file still runs separately")
    parser.add_argument("--name-shard-size", type=int, default=8)
    parser.add_argument("--timeout", type=int, default=300)
    parser.add_argument("--large", action="append", default=list(DEFAULT_LARGE), help="large test basename split by exact top-level names")
    parser.add_argument("--isolate", action="append", default=list(DEFAULT_ISOLATE), help="heavy test basename run alone")
    parser.add_argument("--exclude", action="append", default=[], help="exclude test basename glob, e.g. *phone*.test.js")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    if min(args.jobs, args.shard_size, args.name_shard_size, args.timeout) < 1:
        parser.error("jobs, shard sizes and timeout must be positive")
    repo = Path(args.repo).resolve()
    files = sorted(path.relative_to(repo).as_posix() for path in (repo / "tests").glob("*.test.js"))
    files = [file for file in files if not any(fnmatch.fnmatch(Path(file).name, pattern) for pattern in args.exclude)]
    if not files:
        print("no test files discovered", file=sys.stderr)
        return 2
    large, isolated = set(args.large), set(args.isolate)
    unknown = {name for name in large | isolated if not any(Path(file).name == name for file in files)}
    if unknown:
        print("configured large/isolated files not found: " + ", ".join(sorted(unknown)), file=sys.stderr)
        return 2
    groups = []
    small = [file for file in files if Path(file).name not in large | isolated]
    for offset in range(0, len(small), args.shard_size):
        selected = small[offset:offset + args.shard_size]
        groups.append([(file, file, ["node", "--test", "--test-reporter=tap", file]) for file in selected])
    discovered = 0
    try:
        for file in files:
            if Path(file).name not in large:
                continue
            names = discovery(repo, file, args.timeout)
            discovered += len(names)
            for offset in range(0, len(names), args.name_shard_size):
                selected = names[offset:offset + args.name_shard_size]
                label = f"{file} names {offset + 1}-{offset + len(selected)}/{len(names)}"
                groups.append([(file, label, ["node", "--test", "--test-reporter=tap", "--test-name-pattern", exact_pattern(selected), file])])
    except RuntimeError as error:
        print(str(error), file=sys.stderr)
        return 2
    for file in files:
        if Path(file).name in isolated:
            groups.append([(file, file + " (isolated)", ["node", "--test", "--test-reporter=tap", file])])
    print(f"PLAN files={len(files)} small_files={len(small)} large_files={len(large)} isolated_files={len(isolated)} large_top_level_tests={discovered} worker_groups={len(groups)} jobs={args.jobs} excluded={args.exclude}")
    if args.dry_run:
        print(f"DRY_RUN small_groups={(len(small) + args.shard_size - 1) // args.shard_size} large_name_shards={sum(len(group) for group in groups if ' names ' in group[0][1])} isolated_shards={len(isolated)}")
        return 0
    totals = empty_counts()
    per_file = defaultdict(empty_counts)
    failures = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.jobs) as pool:
        futures = [pool.submit(execute, repo, group, args.timeout) for group in groups]
        for future in concurrent.futures.as_completed(futures):
            for result in future.result():
                counts, file = result["counts"], result["file"]
                for key in KEYS:
                    totals[key] += counts[key]
                    per_file[file][key] += counts[key]
                status = "ok" if result["code"] == 0 else "FAIL"
                print(f"{status} {result['label']}: pass={counts['pass']} fail={counts['fail']} cancelled={counts['cancelled']} skipped={counts['skipped']} seconds={result['elapsed']:.1f}", flush=True)
                if result["code"] or counts["fail"] or counts["cancelled"]:
                    failures.append(result)
    print(f"FILES {len(per_file)}")
    print("TOTAL " + " ".join(f"{key}={value}" for key, value in totals.items()))
    if totals["tests"] != sum(totals[key] for key in KEYS[1:]):
        print("TAP total identity failed", file=sys.stderr)
        return 2
    for result in failures:
        excerpts = FAILURE.findall(result["output"])
        excerpt = "\n".join(excerpts) if excerpts else result["output"][-8000:]
        print(f"\nFAILED SHARD: {result['label']}\n{excerpt}", file=sys.stderr)
    return 1 if failures or totals["fail"] or totals["cancelled"] else 0


if __name__ == "__main__":
    raise SystemExit(main())
