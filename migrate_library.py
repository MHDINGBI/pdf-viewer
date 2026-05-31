"""Migrate old backend/cache/{hash}/ entries to BIBLIOTHEQUE/{name}/.

The old format used a 16-char sha256 hex hash as directory name.
The new format uses a human-readable slug derived from the original filename.

Usage:
    python migrate_library.py            # dry-run (shows what would happen)
    python migrate_library.py --execute  # actually copies files
    python migrate_library.py --move     # moves instead of copying (frees space)
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).parent
OLD_CACHE = ROOT / "backend" / "cache"
LIBRARY = ROOT / "BIBLIOTHEQUE"


def _sanitize_doc_id(filename: str) -> str:
    """Mirror of main.py::_sanitize_doc_id — must stay in sync."""
    stem = Path(filename).stem
    safe = re.sub(r"[^\w\-. ]", "_", stem).strip()
    return safe or "document"


def _find_source(entry: Path) -> Path | None:
    candidates = sorted(entry.glob("source.*"))
    return candidates[0] if candidates else None


def collect_entries(old_cache: Path) -> list[tuple[Path, str, str]]:
    """Return list of (entry_path, old_doc_id, new_doc_id) for each cache entry."""
    if not old_cache.exists():
        return []
    rows = []
    for entry in sorted(old_cache.iterdir()):
        if not entry.is_dir() or entry.name.startswith("."):
            continue
        result_path = entry / "result.json"
        if not result_path.exists():
            print(f"  [SKIP] {entry.name} — no result.json")
            continue
        try:
            with open(result_path, encoding="utf-8") as f:
                result = json.load(f)
        except Exception as e:
            print(f"  [SKIP] {entry.name} — can't read result.json: {e}")
            continue
        filename = result.get("filename", "")
        if not filename:
            src = _find_source(entry)
            filename = src.name if src else entry.name
        new_id = _sanitize_doc_id(filename)
        rows.append((entry, entry.name, new_id))
    return rows


def migrate(dry_run: bool = True, move: bool = False) -> None:
    verb = "Would copy" if dry_run else ("Move" if move else "Copy")
    entries = collect_entries(OLD_CACHE)

    if not entries:
        print(f"[OK] No entries found in {OLD_CACHE} — nothing to migrate.")
        return

    print(f"Found {len(entries)} entries in {OLD_CACHE}\n")
    LIBRARY.mkdir(exist_ok=True)

    migrated = skipped = 0
    for entry, old_id, new_id in entries:
        dest = LIBRARY / new_id
        if dest.exists():
            print(f"  [SKIP] {old_id} → {new_id}  (already in BIBLIOTHEQUE)")
            skipped += 1
            continue
        print(f"  [{verb[:4].upper()}] {old_id} → {new_id}")
        if not dry_run:
            if move:
                shutil.move(str(entry), str(dest))
            else:
                shutil.copytree(str(entry), str(dest))
            # Patch doc_id inside result.json
            result_path = dest / "result.json"
            if result_path.exists():
                try:
                    with open(result_path, encoding="utf-8") as f:
                        result = json.load(f)
                    result["doc_id"] = new_id
                    with open(result_path, "w", encoding="utf-8") as f:
                        json.dump(result, f, ensure_ascii=False, indent=2)
                except Exception as e:
                    print(f"    [WARN] Could not patch result.json: {e}")
        migrated += 1

    print(f"\n{'[DRY-RUN] ' if dry_run else ''}Done: {migrated} migrated, {skipped} skipped.")
    if not dry_run and migrated > 0 and not move:
        print(f"\nOld cache at {OLD_CACHE} is untouched.")
        print("Delete it manually once you've verified the migration.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--execute", action="store_true", help="Actually perform the migration (copy)")
    parser.add_argument("--move", action="store_true", help="Move instead of copy (frees old cache space)")
    args = parser.parse_args()

    if args.move and not args.execute:
        print("[!!] --move requires --execute", file=sys.stderr)
        sys.exit(1)

    migrate(dry_run=not args.execute, move=args.move)


if __name__ == "__main__":
    main()
