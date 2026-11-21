#!/usr/bin/env python3
"""Create or verify public/noor-app.zip for the landing "Download ZIP" button.

Safety rules (do not relax):
  - Source comes from the GIT INDEX only (`git ls-files -s` + `git cat-file`):
    untracked local files (including `.env`, logs and databases) can never enter
    the public archive, and line endings match the committed blobs rather than
    this machine's checkout.
  - NEVER include .env* files (except .env.example). The zip is served publicly
    from public/noor-app.zip via /api/download-zip, so a stray .env leaks every
    secret in it.
  - NEVER include SQLite files (*.db) — they historically leaked password
    hashes into git.

Usage:
  python scripts/create-zip.py           # regenerate the archive
  python scripts/create-zip.py --check   # exit 1 if the committed archive is stale

The archive is written with fixed timestamps and a stable path order. The
`--check` mode compares entry names, sizes and CRCs (not compressed bytes), so
it works across zlib versions. Stage changes (`git add`) before regenerating.
"""
from __future__ import annotations

import argparse
import io
import subprocess
import sys
import zipfile
import zlib
from pathlib import Path

PROJECT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_ZIP = PROJECT_DIR / "public" / "noor-app.zip"
ZIP_ARCNAME = "public/noor-app.zip"
FIXED_DATE_TIME = (1980, 1, 1, 0, 0, 0)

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


def run_git(*args: str, input_bytes: bytes | None = None) -> bytes:
    result = subprocess.run(
        ['git', '-C', str(PROJECT_DIR), *args],
        input=input_bytes,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=False,
    )
    if result.returncode != 0:
        message = result.stderr.decode('utf-8', 'replace').strip()
        raise RuntimeError(f"git {' '.join(args)} failed: {message}")
    return result.stdout


def is_env_secret(path: Path) -> bool:
    name = path.name
    # Match `.env`, `.env.local`, `.env-anchor.txt`, `.env.production`, … —
    # anything starting with `.env` except the public template.
    if not name.startswith('.env'):
        return False
    return name != ENV_TEMPLATE


def should_exclude(relpath: str) -> bool:
    path = Path(relpath)
    if any(part in EXCLUDE_DIRS for part in path.parts):
        return True
    if path.name in EXCLUDE_FILES:
        return True
    if path.name.endswith(EXCLUDE_SUFFIXES):
        return True
    if is_env_secret(path):
        return True
    return relpath == ZIP_ARCNAME


def index_entries() -> list[tuple[str, str, str]]:
    """Return sorted (mode, blob sha, repo path) entries for tracked files."""
    raw = run_git('ls-files', '-s', '-z')
    entries: list[tuple[str, str, str]] = []
    for record in raw.split(b'\0'):
        if not record:
            continue
        meta, _, path_bytes = record.partition(b'\t')
        fields = meta.decode('ascii', 'replace').split()
        if len(fields) != 3:
            continue
        mode, sha, stage = fields
        # Skip merge stages, symlinks and submodules; ship regular files only.
        if stage != '0' or mode not in ('100644', '100755'):
            continue
        relpath = path_bytes.decode('utf-8')
        if should_exclude(relpath):
            continue
        entries.append((mode, sha, relpath))
    entries.sort(key=lambda item: item[2])
    return entries


def load_blobs(entries: list[tuple[str, str, str]]) -> dict[str, bytes]:
    """Read every distinct blob through one `git cat-file --batch` process."""
    shas = sorted({sha for _, sha, _ in entries})
    if not shas:
        return {}
    payload = ''.join(f'{sha}\n' for sha in shas).encode('ascii')
    output = run_git('cat-file', '--batch', input_bytes=payload)

    blobs: dict[str, bytes] = {}
    position = 0
    for sha in shas:
        try:
            newline = output.index(b'\n', position)
        except ValueError as error:
            raise RuntimeError('Malformed response from git cat-file') from error
        header = output[position:newline].decode('ascii', 'replace')
        position = newline + 1
        parts = header.split()
        if len(parts) != 3 or parts[1] != 'blob':
            raise RuntimeError(f'Cannot read git blob {sha}: {header}')
        size = int(parts[2])
        blobs[sha] = output[position:position + size]
        position += size + 1  # blob content is followed by a newline
    return blobs


def build_zip(entries: list[tuple[str, str, str]], blobs: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        for mode, sha, relpath in entries:
            data = blobs[sha]
            info = zipfile.ZipInfo(relpath, date_time=FIXED_DATE_TIME)
            permission = 0o755 if mode == '100755' else 0o644
            info.external_attr = (0o100000 | permission) << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(
                info,
                data,
                compress_type=zipfile.ZIP_DEFLATED,
                compresslevel=6,
            )
    return buffer.getvalue()


def expected_entries(entries: list[tuple[str, str, str]], blobs: dict[str, bytes]) -> dict[str, tuple[int, int]]:
    return {
        relpath: (len(blobs[sha]), zlib.crc32(blobs[sha]) & 0xFFFFFFFF)
        for _, sha, relpath in entries
    }


def verify_no_secrets(zip_bytes: bytes) -> None:
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as archive:
        leaked = [name for name in archive.namelist() if is_env_secret(Path(name))]
    if leaked:
        raise RuntimeError(f'refusing: archive contained env files: {leaked}')


def check(entries: list[tuple[str, str, str]], blobs: dict[str, bytes]) -> int:
    expected = expected_entries(entries, blobs)
    if not OUTPUT_ZIP.exists():
        print(f'STALE: {OUTPUT_ZIP} is missing; run python scripts/create-zip.py', file=sys.stderr)
        return 1

    with zipfile.ZipFile(OUTPUT_ZIP) as archive:
        actual = {
            info.filename: (info.file_size, info.CRC & 0xFFFFFFFF)
            for info in archive.infolist()
            if not info.is_dir()
        }

    missing = sorted(set(expected) - set(actual))
    extra = sorted(set(actual) - set(expected))
    changed = sorted(
        name for name in set(expected) & set(actual) if expected[name] != actual[name]
    )
    if missing or extra or changed:
        print(f'STALE: {OUTPUT_ZIP.name} does not match the git index.', file=sys.stderr)
        for label, values in (('missing', missing), ('extra', extra), ('changed', changed)):
            if values:
                preview = ', '.join(values[:10])
                suffix = '' if len(values) <= 10 else f' (+{len(values) - 10} more)'
                print(f'  {label}: {preview}{suffix}', file=sys.stderr)
        print('Run python scripts/create-zip.py and commit the result.', file=sys.stderr)
        return 1

    print(f'OK: {OUTPUT_ZIP.name} matches the git index ({len(expected)} files).')
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        '--check',
        action='store_true',
        help='verify the committed archive instead of writing it',
    )
    options = parser.parse_args()

    if not PROJECT_DIR.is_dir():
        print(f'Project directory not found: {PROJECT_DIR}', file=sys.stderr)
        return 1

    try:
        entries = index_entries()
        blobs = load_blobs(entries)
        if options.check:
            return check(entries, blobs)

        zip_bytes = build_zip(entries, blobs)
        verify_no_secrets(zip_bytes)

        OUTPUT_ZIP.parent.mkdir(parents=True, exist_ok=True)
        temporary = OUTPUT_ZIP.with_name(OUTPUT_ZIP.name + '.tmp')
        temporary.write_bytes(zip_bytes)
        temporary.replace(OUTPUT_ZIP)

        size_mb = OUTPUT_ZIP.stat().st_size / (1024 * 1024)
        print(f'OK: created {OUTPUT_ZIP.name} with {len(entries)} tracked files ({size_mb:.1f} MB)')
        return 0
    except (RuntimeError, zipfile.BadZipFile) as error:
        print(str(error), file=sys.stderr)
        return 2


if __name__ == '__main__':
    sys.exit(main())
