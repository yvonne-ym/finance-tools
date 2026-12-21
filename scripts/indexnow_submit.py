#!/usr/bin/env python3
"""Submit added, updated, or deleted URLs to IndexNow.

Examples:
  # Submit all URLs listed in sitemap.xml
  python3 scripts/indexnow_submit.py --all

  # Submit URLs mapped from changed files
  python3 scripts/indexnow_submit.py --files index.html tools/salary-tax.html

  # Submit changes in a Git range (used by GitHub Actions)
  python3 scripts/indexnow_submit.py --git-range BEFORE..AFTER

  # Preview without sending a request
  python3 scripts/indexnow_submit.py --git-range HEAD~1..HEAD --dry-run
"""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from xml.etree import ElementTree as ET

DEFAULT_HOST = os.getenv("INDEXNOW_HOST", "crfmc.com.cn")
DEFAULT_KEY = os.getenv("INDEXNOW_KEY", "0e6eea39690c40759c5d6d21d4b447e1")
DEFAULT_ENDPOINT = os.getenv("INDEXNOW_ENDPOINT", "https://api.indexnow.org/indexnow")
DEFAULT_SITEMAP = "sitemap.xml"
USER_AGENT = "finance-tools-indexnow/1.0"
MAX_URLS_PER_REQUEST = 10_000

# 404 页面不应主动提交；docs/ 是 GitHub Pages 旧目录，不会同步到 OSS。
EXCLUDED_FILE_NAMES = {"404.html"}
EXCLUDED_PATH_PREFIXES = ("docs/", ".github/")
LOC_PATTERN = re.compile(r"<loc>\s*(.*?)\s*</loc>", re.IGNORECASE | re.DOTALL)


def log(message: str) -> None:
    print(message, file=sys.stderr)


def normalize_host(host: str) -> str:
    host = host.strip()
    if "://" in host:
        parsed = urllib.parse.urlsplit(host)
        host = parsed.hostname or ""
    return host.lower().rstrip("/")


def normalize_url(value: str, host: str) -> str | None:
    """Return an absolute https URL on the target host, or None."""
    value = html.unescape(value.strip())
    if not value:
        return None

    parsed = urllib.parse.urlsplit(value)
    if parsed.scheme not in ("http", "https"):
        return None
    if (parsed.hostname or "").lower() != host:
        return None

    path = parsed.path or "/"
    return urllib.parse.urlunsplit(("https", host, path, parsed.query, ""))


def file_path_to_url(path: str, host: str) -> str | None:
    """Map a deployed static file path to its public page URL."""
    path = path.replace("\\", "/").strip()

    if not path or path.startswith(EXCLUDED_PATH_PREFIXES):
        return None
    if not path.lower().endswith((".html", ".htm")):
        return None

    file_name = path.rsplit("/", 1)[-1]
    if file_name in EXCLUDED_FILE_NAMES:
        return None

    encoded_path = "/".join(urllib.parse.quote(part) for part in path.split("/") if part)

    if encoded_path == "index.html":
        url_path = "/"
    elif encoded_path.endswith("/index.html"):
        url_path = "/" + encoded_path[: -len("index.html")]
    else:
        url_path = "/" + encoded_path

    return f"https://{host}{url_path}"


def read_sitemap_urls(sitemap_path: Path, host: str) -> list[str]:
    if not sitemap_path.exists():
        raise FileNotFoundError(f"Sitemap not found: {sitemap_path}")

    tree = ET.parse(sitemap_path)
    urls: list[str] = []
    for element in tree.getroot().iter():
        if element.tag == "loc" or element.tag.endswith("}loc"):
            if element.text:
                url = normalize_url(element.text, host)
                if url:
                    urls.append(url)
    return urls


def git_name_status(diff_range: str) -> list[str]:
    """Return changed paths, including both old/new paths for renames."""
    output = subprocess.check_output(
        ["git", "diff", "--name-status", "--find-renames", diff_range],
        text=True,
        stderr=subprocess.PIPE,
    )

    paths: list[str] = []
    for line in output.splitlines():
        columns = line.split("\t")
        if len(columns) < 2:
            continue

        status = columns[0]
        if status.startswith(("R", "C")) and len(columns) >= 3:
            paths.extend(columns[1:3])
        else:
            paths.append(columns[1])

    return list(dict.fromkeys(paths))


def git_sitemap_urls(diff_range: str, host: str) -> list[str]:
    """Extract <loc> URLs added or removed in a sitemap.xml diff."""
    try:
        output = subprocess.check_output(
            ["git", "diff", "--unified=0", diff_range, "--", DEFAULT_SITEMAP],
            text=True,
            stderr=subprocess.PIPE,
        )
    except subprocess.CalledProcessError:
        return []

    urls: list[str] = []
    for line in output.splitlines():
        if not line.startswith(("+", "-")) or line.startswith(("+++", "---")):
            continue
        for raw_url in LOC_PATTERN.findall(line):
            url = normalize_url(raw_url, host)
            if url:
                urls.append(url)

    return urls


def git_range_urls(diff_range: str, host: str) -> list[str]:
    urls: list[str] = []

    for path in git_name_status(diff_range):
        url = file_path_to_url(path, host)
        if url:
            urls.append(url)

    # sitemap.xml 本身不是 HTML，但其中新增/删除的 loc 也是明确的变更信号。
    urls.extend(git_sitemap_urls(diff_range, host))
    return urls


def deduplicate(urls: list[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for url in urls:
        if url not in seen:
            seen.add(url)
            result.append(url)
    return result


def verify_key_file(host: str, key: str) -> None:
    key_url = f"https://{host}/{key}.txt"
    request = urllib.request.Request(key_url, headers={"User-Agent": USER_AGENT})

    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            body = response.read(4096).decode("utf-8", errors="ignore").strip()
    except Exception as exc:  # noqa: BLE001 - convert network error to actionable message
        raise SystemExit(f"IndexNow key file is not accessible at {key_url}: {exc}") from exc

    if key not in body:
        raise SystemExit(
            f"IndexNow key file content does not contain the key. "
            f"Please check {key_url}"
        )


def post_batch(
    endpoint: str,
    host: str,
    key: str,
    key_location: str,
    urls: list[str],
) -> int:
    payload = {
        "host": host,
        "key": key,
        "keyLocation": key_location,
        "urlList": urls,
    }
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    request = urllib.request.Request(
        endpoint,
        data=data,
        method="POST",
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "User-Agent": USER_AGENT,
        },
    )

    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            status_code = response.status
            response_body = response.read(4096).decode("utf-8", errors="ignore")
    except urllib.error.HTTPError as exc:
        status_code = exc.code
        response_body = exc.read(4096).decode("utf-8", errors="ignore")
    except Exception as exc:  # noqa: BLE001
        log(f"IndexNow request failed: {exc}")
        return 1

    if status_code in (200, 202):
        log(f"IndexNow accepted {len(urls)} URL(s), HTTP {status_code}.")
        if response_body.strip():
            log(response_body.strip())
        return 0

    log(f"IndexNow returned HTTP {status_code}: {response_body.strip()}")
    if status_code == 400:
        log("Hint: invalid request format. Check key, host, and URL encoding.")
    elif status_code == 403:
        log("Hint: key validation failed. Confirm the key file is public and contains the key.")
    elif status_code == 422:
        log("Hint: URLs do not match the host, or the payload does not follow the protocol.")
    elif status_code == 429:
        log("Hint: rate limited. Submit only meaningful changes and retry later.")
    return 1


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Submit changed URLs to IndexNow.")
    parser.add_argument("--all", action="store_true", help="submit every URL in sitemap.xml")
    parser.add_argument("--git-range", help="Git diff range, for example BEFORE..AFTER")
    parser.add_argument("--files", nargs="*", default=[], help="changed file paths")
    parser.add_argument("--url", action="append", default=[], help="explicit URL to submit")
    parser.add_argument(
        "--urls-file",
        help="read additional URLs from a text file, one URL per line",
    )
    parser.add_argument("--sitemap", default=DEFAULT_SITEMAP, help="path to sitemap.xml")
    parser.add_argument("--host", default=DEFAULT_HOST, help="site host, for example example.com")
    parser.add_argument("--key", default=DEFAULT_KEY, help="IndexNow API key")
    parser.add_argument("--endpoint", default=DEFAULT_ENDPOINT, help="IndexNow API endpoint")
    parser.add_argument("--dry-run", action="store_true", help="print full JSON payload without submitting")
    parser.add_argument("--list", action="store_true", help="print prepared URLs one per line and exit")
    parser.add_argument(
        "--skip-key-check",
        action="store_true",
        help="skip fetching and checking the public key file before submission",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    host = normalize_host(args.host)
    key = args.key.strip()
    key_location = f"https://{host}/{key}.txt"

    urls: list[str] = []

    if args.all:
        urls.extend(read_sitemap_urls(Path(args.sitemap), host))

    if args.git_range:
        try:
            urls.extend(git_range_urls(args.git_range, host))
        except subprocess.CalledProcessError as exc:
            log(f"Failed to read Git range {args.git_range}: {exc.stderr.strip()}")
            return 2

    for file_path in args.files:
        url = file_path_to_url(file_path, host)
        if url:
            urls.append(url)

    for raw_url in args.url:
        url = normalize_url(raw_url, host)
        if url:
            urls.append(url)
        else:
            log(f"Ignoring URL outside host {host}: {raw_url}")

    if args.urls_file:
        urls_file = Path(args.urls_file)
        if not urls_file.exists():
            raise SystemExit(f"URL list file not found: {urls_file}")
        for raw_url in urls_file.read_text(encoding="utf-8").splitlines():
            url = normalize_url(raw_url, host)
            if url:
                urls.append(url)
            elif raw_url.strip():
                log(f"Ignoring invalid or external URL: {raw_url}")

    urls = deduplicate(urls)

    if not urls:
        log("No eligible HTML/sitemap URLs to submit.")
        return 0

    log(f"Prepared {len(urls)} unique URL(s) for {host}.")
    for url in urls:
        log(f"  - {url}")

    if args.list:
        for url in urls:
            print(url)
        return 0

    if args.dry_run:
        print(
            json.dumps(
                {
                    "host": host,
                    "key": key,
                    "keyLocation": key_location,
                    "urlList": urls,
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return 0

    if not args.skip_key_check:
        verify_key_file(host, key)

    exit_code = 0
    for start in range(0, len(urls), MAX_URLS_PER_REQUEST):
        batch = urls[start : start + MAX_URLS_PER_REQUEST]
        exit_code = post_batch(args.endpoint, host, key, key_location, batch)
        if exit_code != 0:
            return exit_code

    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
