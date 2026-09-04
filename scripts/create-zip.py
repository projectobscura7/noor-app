#!/usr/bin/env python3
"""Create noor-app.zip for download — excludes node_modules, .next, .git, etc."""
import os
import zipfile
from pathlib import Path

PROJECT_DIR = "/home/z/my-project"
OUTPUT_ZIP = os.path.join(PROJECT_DIR, "public", "noor-app.zip")

EXCLUDE_DIRS = {
    'node_modules', '.next', '.git', '.zscripts', 'db',
    'upload', 'tool-results', 'mini-services', 'examples',
    'skills', '.turbo', '__pycache__',
}

EXCLUDE_FILES = {
    'bun.lock', 'dev.log', 'server.log', 'noor-app.zip',
    'next-env.d.ts',
}

def should_exclude(path: Path) -> bool:
    parts = path.parts
    for part in parts:
        if part in EXCLUDE_DIRS:
            return True
    if path.name in EXCLUDE_FILES:
        return True
    if path.name.endswith('.db') or path.name.endswith('.db-journal'):
        return True
    return False

def main():
    print(f"Creating {OUTPUT_ZIP}...")
    file_count = 0
    with zipfile.ZipFile(OUTPUT_ZIP, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for root, dirs, files in os.walk(PROJECT_DIR):
            # Filter out excluded dirs in-place
            dirs[:] = [d for d in dirs if d not in EXCLUDE_DIRS]
            for filename in files:
                filepath = Path(root) / filename
                relpath = filepath.relative_to(PROJECT_DIR)
                if should_exclude(filepath):
                    continue
                # Skip the zip itself
                if str(relpath) == 'public/noor-app.zip':
                    continue
                zf.write(filepath, relpath)
                file_count += 1

    size_mb = os.path.getsize(OUTPUT_ZIP) / (1024 * 1024)
    print(f"✓ Created noor-app.zip with {file_count} files ({size_mb:.1f} MB)")

if __name__ == '__main__':
    main()
