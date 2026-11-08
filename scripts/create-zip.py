#!/usr/bin/env python3
"""Create public/noor-app.zip for the landing "Download ZIP" button.

Safety rules (do not relax):
  - NEVER include .env* files (except .env.example). The zip is served publicly
    from public/noor-app.zip via /api/download-zip, so a stray .env leaks every
    secret in it.
  - NEVER include SQLite files (*.db) — they historically leaked password
    hashes into git.
  - Paths are derived from this script's location, so it works on any machine.
"""
import os
import sys
import zipfile
from pathlib import Path

PROJECT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_ZIP = PROJECT_DIR / "public" / "noor-app.zip"

EXCLUDE_DIRS = {
    'node_modules', '.next', '.git', '.zscripts', 'db',
    'upload', 'tool-results', 'mini-services', 'examples',
    'skills', '.turbo', '__pycache__', 'coverage', '.tmp-test',
    '.claude', '.idea', '.vscode',
}

EXCLUDE_FILES = {
    'bun.lock', 'dev.log', 'server.log', 'noor-app.zip',
    'next-env.d.ts', '.DS_Store',
    # One-off local debug scripts that embed a real email/password. Tracked in
    # git history, but they must never ship in the public archive.
    'debug-pwd.ts', 'check-current.ts',
}

# Exact allowlist entry for env templates; everything else .env* is excluded.
ENV_TEMPLATE = '.env.example'

EXCLUDE_SUFFIXES = (
    '.db', '.db-journal', '.log', '.bak', '.bak2', '.tsbuildinfo', '.zip',
)


def is_env_secret(path: Path) -> bool:
    name = path.name
    # Match `.env`, `.env.local`, `.env-anchor.txt`, `.env.production`, … —
    # anything starting with `.env` except the public template. The previous
    # check missed non-dot-suffixed names such as `.env-anchor.txt`.
    if not name.startswith('.env'):
        return False
    return name != ENV_TEMPLATE


def should_exclude(path: Path) -> bool:
    if is_env_secret(path):
        return True
    if path.name in EXCLUDE_FILES:
        return True
    if path.name.endswith(EXCLUDE_SUFFIXES):
        return True
    return False


def main() -> int:
    if not PROJECT_DIR.is_dir():
        print(f"Project directory not found: {PROJECT_DIR}", file=sys.stderr)
        return 1

    OUTPUT_ZIP.parent.mkdir(parents=True, exist_ok=True)
    print(f"Creating {OUTPUT_ZIP}...")

    file_count = 0
    excluded_env = 0
    with zipfile.ZipFile(OUTPUT_ZIP, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for root, dirs, files in os.walk(PROJECT_DIR):
            dirs[:] = [d for d in dirs if d not in EXCLUDE_DIRS]
            for filename in files:
                filepath = Path(root) / filename
                relpath = filepath.relative_to(PROJECT_DIR)
                if relpath.as_posix() == 'public/noor-app.zip':
                    continue
                if should_exclude(filepath):
                    if is_env_secret(filepath):
                        excluded_env += 1
                    continue
                zf.write(filepath, relpath.as_posix())
                file_count += 1

    # Hard guarantee: verify no secret env file slipped into the archive.
    with zipfile.ZipFile(OUTPUT_ZIP) as zf:
        leaked = [n for n in zf.namelist()
                  if Path(n).name == '.env' or
                  (Path(n).name.startswith('.env.') and Path(n).name != ENV_TEMPLATE)]
    if leaked:
        OUTPUT_ZIP.unlink(missing_ok=True)
        print(f"REFUSING: archive contained env files: {leaked}", file=sys.stderr)
        return 2

    size_mb = OUTPUT_ZIP.stat().st_size / (1024 * 1024)
    print(f"OK: created {OUTPUT_ZIP.name} with {file_count} files ({size_mb:.1f} MB); "
          f"excluded {excluded_env} env secret file(s)")
    return 0


if __name__ == '__main__':
    sys.exit(main())
