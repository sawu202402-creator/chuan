#!/usr/bin/env python3
"""
scripts/rollback.py - 《🐸 川川游戏造梦工坊》一键版本回退工具
用法：
  python3 scripts/rollback.py --list
  python3 scripts/rollback.py --game frog-star-blaster --to v1.0.0
  python3 scripts/rollback.py --game frog-star-blaster --git <commit-sha>
"""
import argparse
import datetime
import json
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = ROOT / "games" / "manifest.json"
VERSION_PATH = ROOT / "version.json"


def normalize_version(raw: str) -> str:
    return raw.strip().lstrip("vV")


def list_versions(game_filter: str = "") -> int:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    print("🎮 已注册游戏与时光机快照:")
    for g in manifest.get("games", []):
        gid = g.get("id", "")
        if game_filter and gid != game_filter:
            continue
        print(f"  - {g.get('icon', '🎮')} {gid} ({g.get('title', '')}) | 当前版本: v{g.get('activeVersion', '?')}")
        for v in g.get("versions", []):
            print(f"      • v{v.get('version')} [{v.get('label', '')}] -> {v.get('entry')}")
    print("\n📜 最近 Git 提交记录:")
    proc = subprocess.run(
        ["git", "-C", str(ROOT), "log", "--oneline", "-n", "15"],
        capture_output=True,
        text=True,
    )
    if proc.returncode == 0 and proc.stdout.strip():
        print(proc.stdout.strip())
    else:
        print("  (暂无 Git 提交历史)")
    return 0


def bump_version_json(game_id: str, new_ver: str, summary: str, announcement: str) -> None:
    ver_data = json.loads(VERSION_PATH.read_text(encoding="utf-8"))
    next_build = int(ver_data.get("build", 1)) + 1
    now_iso = datetime.datetime.now().astimezone().isoformat(timespec="seconds")

    ver_data["version"] = new_ver
    ver_data["build"] = next_build
    ver_data["activeGameId"] = game_id
    ver_data["updatedAt"] = now_iso
    ver_data["announcement"] = announcement

    history = ver_data.get("history", [])
    history.insert(0, {
        "version": new_ver,
        "build": next_build,
        "gameId": game_id,
        "summary": summary,
        "announcement": announcement,
        "updatedAt": now_iso,
    })
    ver_data["history"] = history[:20]
    VERSION_PATH.write_text(json.dumps(ver_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def rollback_to_snapshot(game_id: str, raw_ver: str) -> int:
    ver = normalize_version(raw_ver)
    game_dir = ROOT / "games" / game_id
    snap_dir = game_dir / "snapshots" / f"v{ver}"
    if not snap_dir.is_dir():
        raise SystemExit(f"Snapshot not found: {snap_dir}")

    for item in list(game_dir.iterdir()):
        if item.name == "snapshots" or item.name.startswith("."):
            continue
        if item.is_dir():
            shutil.rmtree(item)
        else:
            item.unlink()

    for item in snap_dir.iterdir():
        dest = game_dir / item.name
        if item.is_dir():
            shutil.copytree(item, dest)
        else:
            shutil.copy2(item, dest)

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    game_title = game_id
    for g in manifest.get("games", []):
        if g.get("id") == game_id:
            g["activeVersion"] = ver
            game_title = g.get("title", game_id)
            break
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    ver_data = json.loads(VERSION_PATH.read_text(encoding="utf-8"))
    next_build = int(ver_data.get("build", 1)) + 1
    rollback_tag = f"{ver}-r{next_build}"
    announcement = f"好啦川川！我们已经帮你把{game_title}稳稳恢复到之前的经典版本啦，快继续开心玩吧！"
    bump_version_json(game_id, rollback_tag, f"回退 {game_id} 至 v{ver}", announcement)
    print(f"✅ Rolled back {game_id} to snapshot v{ver} (version.json -> {rollback_tag}, build={next_build})")
    return 0


def rollback_to_git(game_id: str, commit_sha: str) -> int:
    rel_game = f"games/{game_id}"
    proc = subprocess.run(
        ["git", "-C", str(ROOT), "checkout", commit_sha, "--", rel_game],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        raise SystemExit(f"git checkout failed: {proc.stderr.strip()}")

    ver_data = json.loads(VERSION_PATH.read_text(encoding="utf-8"))
    next_build = int(ver_data.get("build", 1)) + 1
    short_sha = commit_sha[:7]
    rollback_tag = f"git-{short_sha}-b{next_build}"
    announcement = f"好啦川川！魔法时光机已经把游戏变回之前的样子啦，快看看是不是你想要的那一版吧！"
    bump_version_json(game_id, rollback_tag, f"Git 回退 {game_id} 至 {short_sha}", announcement)
    print(f"✅ Rolled back {game_id} from git commit {short_sha} (build={next_build})")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Rollback game version or list available snapshots")
    parser.add_argument("--list", action="store_true", help="List available snapshots and git history")
    parser.add_argument("--game", default="", help="Target game ID")
    parser.add_argument("--to", default="", help="Snapshot version to restore, e.g. v1.0.0")
    parser.add_argument("--git", default="", help="Git commit SHA to restore games/<game>/ from")
    args = parser.parse_args()

    if args.list or (not args.to and not args.git):
        return list_versions(args.game.strip())

    if not args.game.strip():
        raise SystemExit("--game is required when using --to or --git")

    if args.to:
        return rollback_to_snapshot(args.game.strip(), args.to.strip())
    return rollback_to_git(args.game.strip(), args.git.strip())


if __name__ == "__main__":
    raise SystemExit(main())
