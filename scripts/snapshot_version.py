#!/usr/bin/env python3
"""
scripts/snapshot_version.py - 为指定游戏保存可玩版本快照并注册进 games/manifest.json
用法：
  python3 scripts/snapshot_version.py --game frog-star-blaster --version 1.1.0 --label "v1.1.0 草莓炮版" --note "新增草莓泡泡炮"
"""
import argparse
import datetime
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = ROOT / "games" / "manifest.json"


def normalize_version(raw: str) -> str:
    return raw.strip().lstrip("vV")


def main() -> int:
    parser = argparse.ArgumentParser(description="Save playable snapshot for a game")
    parser.add_argument("--game", required=True, help="Game ID inside games/")
    parser.add_argument("--version", required=True, help="Version string, e.g. 1.0.0")
    parser.add_argument("--label", default="", help="Display label, e.g. 'v1.0.0 首发版'")
    parser.add_argument("--note", default="", help="Short release note")
    args = parser.parse_args()

    game_id = args.game.strip()
    ver = normalize_version(args.version)
    if not ver:
        raise SystemExit("Invalid empty version")

    game_dir = ROOT / "games" / game_id
    if not game_dir.is_dir():
        raise SystemExit(f"Game directory not found: {game_dir}")

    snap_dir = game_dir / "snapshots" / f"v{ver}"
    if snap_dir.exists():
        shutil.rmtree(snap_dir)
    snap_dir.mkdir(parents=True, exist_ok=True)

    for item in game_dir.iterdir():
        if item.name == "snapshots" or item.name.startswith("."):
            continue
        dest = snap_dir / item.name
        if item.is_dir():
            shutil.copytree(item, dest)
        else:
            shutil.copy2(item, dest)

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    target_game = None
    for g in manifest.get("games", []):
        if g.get("id") == game_id:
            target_game = g
            break

    if target_game is None:
        raise SystemExit(f"Game '{game_id}' is not registered in games/manifest.json")

    now_iso = datetime.datetime.now().astimezone().isoformat(timespec="seconds")
    entry_rel = f"games/{game_id}/snapshots/v{ver}/index.html"
    label = args.label.strip() or f"v{ver}"
    note = args.note.strip() or f"{game_id} v{ver} 快照"

    versions = [v for v in target_game.get("versions", []) if v.get("version") != ver]
    versions.insert(0, {
        "version": ver,
        "label": label,
        "note": note,
        "entry": entry_rel,
        "createdAt": now_iso,
    })
    target_game["versions"] = versions
    target_game["activeVersion"] = ver

    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"✅ Snapshot saved: {entry_rel}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
