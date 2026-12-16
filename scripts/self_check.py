#!/usr/bin/env python3
"""
scripts/self_check.py - 《🐸 川川游戏造梦工坊》全自动无头浏览器自检脚本
验证项目：
1. 核心配置与 JSON 完整性（GEMINI.md, wrangler.jsonc, worker.js, edgeTtsMod.js, version.json, games/manifest.json 等）
2. 所有 JS 文件语法检查（node --check）
3. iPad 分屏 (560x820) 视口：零 console.error / pageerror / HTTP>=400，无水平溢出，游戏可玩，摇杆/大按钮交互与像素渲染正常，卡带架与时光机切换正常
4. 每 3 秒热更新轮询 + /api/tts 真人语音播报触发测试
5. 全 iPad 横屏 (1180x820) 下已注册全部游戏直访零报错验证
"""
import base64
import functools
import http.server
import json
import mimetypes
import socketserver
import struct
import subprocess
import sys
import threading
import time
import urllib.parse
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
mimetypes.add_type("image/webp", ".webp")


def make_silent_wav_base64() -> str:
    """Generate a valid minimal 0.1s mono 16kHz PCM WAV encoded as base64."""
    sample_rate = 16000
    num_samples = 1600
    data_size = num_samples * 2
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF",
        36 + data_size,
        b"WAVE",
        b"fmt ",
        16,
        1,
        1,
        sample_rate,
        sample_rate * 2,
        2,
        16,
        b"data",
        data_size,
    )
    return base64.b64encode(header + (b"\x00" * data_size)).decode("ascii")


SILENT_WAV_B64 = make_silent_wav_base64()


def check_static_and_syntax() -> dict:
    required_files = [
        "GEMINI.md",
        "wrangler.jsonc",
        "worker.js",
        "edgeTtsMod.js",
        "sw.js",
        "_headers",
        ".assetsignore",
        "index.html",
        "site.webmanifest",
        "apple-touch-icon.png",
        "icon-512.png",
        "icon-192.png",
        "favicon-32x32.png",
        "favicon-16x16.png",
        "version.json",
        "games/manifest.json",
        "shared/studio.css",
        "shared/studio.js",
        "shared/magicMailbox.js",
        "shared/chuanGameKit.js",
        "shared/assets/magician_avatar.png",
        "shared/assets/magician_avatar.webp",
        "shared/assets/vfx_shield.webp",
        "shared/assets/vfx_explosion.webp",
        "scripts/dev_server.mjs",
        "scripts/mailbox_cli.mjs",
        "scripts/optimize_assets.py",
        "scripts/cutout_sprite.py",
        "scripts/snapshot_version.py",
        "scripts/rollback.py",
        "games/frog-star-blaster/assets/cover.png",
        "games/frog-star-blaster/assets/cover.webp",
        "games/frog-star-blaster/assets/bg_space.jpg",
        "games/frog-star-blaster/assets/bg_space.webp",
        "games/frog-star-blaster/assets/ship_frog.png",
        "games/frog-star-blaster/assets/ufo_boss.png",
        "games/frog-star-blaster/assets/meteor_normal.png",
        "games/frog-star-blaster/assets/meteor_giant.png",
        "games/frog-star-blaster/assets/meteor_crystal.png",
        "games/frog-star-blaster/assets/pickup_star.png",
        "games/frog-star-blaster/assets/pickup_triple.png",
        "games/frog-star-blaster/assets/pickup_heart.png",
        "games/frog-star-blaster/assets/pickup_magnet.png",
        "games/frog-star-blaster/assets/vfx_bullet_green.png",
        "games/frog-star-blaster/assets/vfx_bullet_gold.png",
        "games/frog-star-blaster/assets/vfx_enemy_orb.png",
        "games/frog-star-blaster/assets/vfx_explosion.png",
        "games/frog-star-blaster/assets/vfx_shield.png",
        "games/blackhole-voyage/assets/cover.png",
        "games/blackhole-voyage/assets/cover.webp",
        "games/blackhole-voyage/assets/bg_cosmos.jpg",
        "games/blackhole-voyage/assets/bg_cosmos.webp",
        "games/blackhole-voyage/assets/blackhole_portal.png",
        "games/blackhole-voyage/assets/ship_explorer.png",
        "games/blackhole-voyage/assets/planet_ringed.png",
        "games/blackhole-voyage/assets/planet_lava.png",
        "games/blackhole-voyage/assets/planet_ice.png",
        "games/blackhole-voyage/assets/asteroid_drifter.png",
        "games/blackhole-voyage/assets/star_collectible.png",
        "games/blackhole-voyage/assets/alien_scout.png",
        "games/blackhole-voyage/assets/comet_fire.png",
        "games/blackhole-voyage/assets/vfx_alien_bolt.png",
        "games/blackhole-voyage/assets/vfx_boost.png",
        "games/blackhole-voyage/assets/vfx_shield.png",
        "games/blackhole-voyage/assets/vfx_explosion.png",
        "games/frog-kart-race/assets/cover.png",
        "games/frog-kart-race/assets/cover.webp",
        "games/frog-kart-race/assets/bg_meadow.jpg",
        "games/frog-kart-race/assets/bg_meadow.webp",
        "games/frog-kart-race/assets/track_road.jpg",
        "games/frog-kart-race/assets/track_road.webp",
        "games/frog-kart-race/assets/finish_line.png",
        "games/frog-kart-race/assets/kart_frog.png",
        "games/frog-kart-race/assets/kart_rabbit.png",
        "games/frog-kart-race/assets/kart_mouse.png",
        "games/frog-kart-race/assets/prop_tree.png",
        "games/frog-kart-race/assets/prop_flowers.png",
        "games/frog-kart-race/assets/obs_cone.png",
        "games/frog-kart-race/assets/obs_banana.png",
        "games/frog-kart-race/assets/obs_puddle.png",
        "games/frog-kart-race/assets/item_coin.png",
        "games/frog-kart-race/assets/item_nitro.png",
        "games/frog-kart-race/assets/item_boost_pad.png",
        "games/frog-kart-race/assets/vfx_nitro_flame.png",
        "games/frog-kart-race/assets/bg_sky_forest.jpg",
        "games/frog-kart-race/assets/bg_sky_forest.webp",
        "games/frog-kart-race/assets/kart_frog_rear.png",
        "games/frog-kart-race/assets/kart_rabbit_rear.png",
        "games/frog-kart-race/assets/kart_mouse_rear.png",
        "games/frog-kart-race/assets/prop_tree_3d.png",
        "games/frog-kart-race/assets/prop_bush_3d.png",
        "games/frog-kart-race/assets/prop_arch_3d.png",
        "games/frog-kart-race/assets/obs_cone_3d.png",
        "games/frog-kart-race/assets/obs_boulder_3d.png",
        "games/frog-kart-race/assets/obs_banana_3d.png",
        "games/frog-kart-race/assets/kart_squirrel_rear.png",
        "games/frog-kart-race/assets/prop_magic_door.png",
        "games/frog-forest-maze/index.html",
        "games/frog-forest-maze/game.js",
        "games/frog-forest-maze/assets/cover.webp",
        "games/frog-forest-maze/assets/bg_floor.webp",
        "games/frog-forest-maze/assets/tile_hedge.png",
        "games/frog-forest-maze/assets/frog_explorer.png",
        "games/frog-forest-maze/assets/item_key.png",
        "games/frog-forest-maze/assets/item_berry.png",
        "games/frog-forest-maze/assets/prop_door_locked.png",
        "games/frog-forest-maze/assets/prop_door_open.png",
        "games/frog-forest-maze/assets/prop_mushroom_pad.png",
        "games/frog-forest-maze/assets/enemy_hedgehog.png",
        "games/frog-lilypad-hop/index.html",
        "games/frog-lilypad-hop/game.js",
        "games/frog-lilypad-hop/assets/cover.webp",
        "games/frog-lilypad-hop/assets/bg_pond.webp",
        "games/frog-lilypad-hop/assets/frog_jumper.png",
        "games/frog-lilypad-hop/assets/pad_lily.png",
        "games/frog-lilypad-hop/assets/pad_lotus_bounce.png",
        "games/frog-lilypad-hop/assets/item_dew_star.png",
        "games/frog-lilypad-hop/assets/enemy_turtle.png",
        "games/frog-lilypad-hop/assets/prop_pond_goal.png",
        "games/frog-fruit-catch/index.html",
        "games/frog-fruit-catch/game.js",
        "games/frog-fruit-catch/assets/cover.webp",
        "games/frog-fruit-catch/assets/bg_orchard.webp",
        "games/frog-fruit-catch/assets/frog_basket.png",
        "games/frog-fruit-catch/assets/fruit_strawberry.png",
        "games/frog-fruit-catch/assets/fruit_mango.png",
        "games/frog-fruit-catch/assets/fruit_watermelon.png",
        "games/frog-fruit-catch/assets/fruit_cake.png",
        "games/frog-fruit-catch/assets/hazard_bee.png",
        "games/frog-ocean-treasure/index.html",
        "games/frog-ocean-treasure/game.js",
        "games/frog-ocean-treasure/assets/cover.webp",
        "games/frog-ocean-treasure/assets/bg_ocean.webp",
        "games/frog-ocean-treasure/assets/frog_diver.png",
        "games/frog-ocean-treasure/assets/item_chest.png",
        "games/frog-ocean-treasure/assets/item_pearl.png",
        "games/frog-ocean-treasure/assets/item_starfish.png",
        "games/frog-ocean-treasure/assets/enemy_jellyfish.png",
        "games/frog-ocean-treasure/assets/enemy_puffer.png",
        "games/frog-monster-quest/index.html",
        "games/frog-monster-quest/game.js",
        "games/frog-monster-quest/assets/cover.webp",
        "games/frog-monster-quest/assets/bg_meadow_arena.webp",
        "games/frog-monster-quest/assets/frog_knight.png",
        "games/frog-monster-quest/assets/enemy_slime.png",
        "games/frog-monster-quest/assets/enemy_imp.png",
        "games/frog-monster-quest/assets/boss_shroom.png",
        "games/frog-monster-quest/assets/item_gem.png",
        "games/frog-monster-quest/assets/vfx_magic_orb.png",
        "games/frog-meteor-shower/index.html",
        "games/frog-meteor-shower/game.js",
        "games/frog-meteor-shower/assets/cover.webp",
        "games/frog-meteor-shower/assets/bg_starry.webp",
        "games/frog-meteor-shower/assets/frog_star_rider.png",
        "games/frog-meteor-shower/assets/meteor_gold.png",
        "games/frog-meteor-shower/assets/meteor_rainbow.png",
        "games/frog-meteor-shower/assets/meteor_cyan.png",
        "games/frog-meteor-shower/assets/item_wish_jar.png",
        "games/frog-meteor-shower/assets/hazard_cloud_rock.png",
        "games/pvz2-garden/index.html",
        "games/pvz2-garden/game.js",
        "games/pvz2-garden/assets/cover.webp",
        "games/pvz2-garden/assets/bg_lawn.webp",
        "games/pvz2-garden/assets/plant_sunflower.png",
        "games/pvz2-garden/assets/plant_peashooter.png",
        "games/pvz2-garden/assets/plant_snowpea.png",
        "games/pvz2-garden/assets/plant_snapdragon.png",
        "games/pvz2-garden/assets/plant_wallnut.png",
        "games/pvz2-garden/assets/zombie_basic.png",
        "games/pvz2-garden/assets/zombie_cone.png",
        "games/pvz2-garden/assets/zombie_egypt.png",
        "games/pvz2-garden/assets/zombie_pirate.png",
        "games/pvz2-garden/assets/item_sun.png",
        "games/pvz2-garden/assets/item_plantfood.png",
        "games/pvz2-garden/assets/prop_mower.png",
        "games/pvz2-garden/assets/proj_pea.png",
        "games/pvz2-garden/assets/proj_ice.png",
        "games/pvz2-garden/assets/plant_repeater.png",
        "games/pvz2-garden/assets/plant_melonpult.png",
        "games/pvz2-garden/assets/plant_lightningreed.png",
        "games/pvz2-garden/assets/plant_chomper.png",
        "games/pvz2-garden/assets/plant_potatomine.png",
        "games/pvz2-garden/assets/proj_melon.png",
        "games/pvz2-garden/assets/plant_twinsunflower.png",
        "games/pvz2-garden/assets/plant_laserbean.png",
        "games/pvz2-garden/assets/plant_bloomerang.png",
        "games/pvz2-garden/assets/plant_iceberg.png",
        "games/pvz2-garden/assets/plant_spikeweed.png",
        "games/pvz2-garden/assets/proj_boomerang.png",
        "games/pvz2-garden/assets/zombie_bucket.png",
        "games/pvz2-garden/assets/zombie_balloon.png",
        "games/pvz2-garden/assets/zombie_football.png",
        "games/pvz2-garden/assets/zombie_mech.png",
        "games/pvz2-garden/assets/boss_zomboss.png",
        "games/pvz2-garden/assets/proj_boss_orb.png",
        "games/pvz2-garden/assets/plant_firelotus.png",
        "games/pvz2-garden/assets/plant_threepeater.png",
        "games/pvz2-garden/assets/plant_wintermelon.png",
        "games/pvz2-garden/assets/plant_coconutcannon.png",
        "games/pvz2-garden/assets/plant_bonkchoy.png",
        "games/pvz2-garden/assets/proj_fireball.png",
        "games/pvz2-garden/assets/proj_wintermelon.png",
        "games/pvz2-garden/assets/proj_coconut.png",
        "games/frog-bug-feast/assets/cover.webp",
        "games/frog-bug-feast/assets/bg_pond.webp",
        "games/frog-bug-feast/assets/frog_hero.png",
        "games/frog-bug-feast/assets/bug_fly.png",
        "games/frog-bug-feast/assets/bug_butterfly.png",
        "games/frog-bug-feast/assets/bug_firefly.png",
        "games/frog-bug-feast/assets/bug_ladybug.png",
        "games/frog-bug-feast/assets/hazard_crab.png",
        "games/frog-bug-feast/assets/frog_boomerang_ally.png",
        "games/frog-bug-feast/assets/proj_frog_boomerang.png",
        "games/pvz2-garden/assets/plant_bloomerang_v2.png",
        "games/pvz2-garden/assets/plant_starfruit.png",
        "games/pvz2-garden/assets/plant_kernelpult.png",
        "games/pvz2-garden/assets/plant_gatlingpea.png",
        "games/pvz2-garden/assets/plant_cactus.png",
        "games/pvz2-garden/assets/plant_jalapeno.png",
        "games/pvz2-garden/assets/plant_tallnut.png",
        "games/pvz2-garden/assets/zombie_cowboy.png",
        "games/pvz2-garden/assets/zombie_polevaulter.png",
        "games/pvz2-garden/assets/zombie_wizard.png",
        "games/pvz2-garden/assets/zombie_gargantuar.png",
        "games/pvz2-garden/assets/proj_star.png",
        "games/pvz2-garden/assets/proj_butter.png",
        "games/pvz2-garden/assets/proj_thorn.png",
        "games/frog-fire-rescue/index.html",
        "games/frog-fire-rescue/game.js",
        "games/frog-fire-rescue/assets/cover.webp",
        "games/frog-fire-rescue/assets/bg_town.webp",
        "games/frog-fire-rescue/assets/frog_firefighter.png",
        "games/frog-fire-rescue/assets/fire_imp.png",
        "games/frog-fire-rescue/assets/fire_big.png",
        "games/frog-fire-rescue/assets/boss_dragon.png",
        "games/frog-fire-rescue/assets/duckling.png",
        "games/frog-fire-rescue/assets/water_drop.png",
        "games/frog-fire-rescue/assets/proj_water.png",
        "games/frog-fire-rescue/assets/proj_spark.png",
    ]
    for rel in required_files:
        p = ROOT / rel
        assert p.is_file(), f"Missing required file: {rel}"

    webmanifest = json.loads((ROOT / "site.webmanifest").read_text(encoding="utf-8"))
    for key in ("name", "short_name", "icons"):
        assert key in webmanifest, f"site.webmanifest missing key: {key}"
    assert isinstance(webmanifest["icons"], list) and len(webmanifest["icons"]) >= 1, "site.webmanifest icons invalid"

    version_data = json.loads((ROOT / "version.json").read_text(encoding="utf-8"))
    for key in ("version", "build", "activeGameId", "announcement", "updatedAt"):
        assert key in version_data, f"version.json missing key: {key}"

    manifest = json.loads((ROOT / "games" / "manifest.json").read_text(encoding="utf-8"))
    games = manifest.get("games", [])
    assert isinstance(games, list) and len(games) >= 1, "games/manifest.json must contain at least 1 game"

    js_targets = [
        ROOT / "worker.js",
        ROOT / "edgeTtsMod.js",
        ROOT / "sw.js",
        ROOT / "shared" / "studio.js",
        ROOT / "shared" / "magicMailbox.js",
        ROOT / "shared" / "chuanGameKit.js",
        ROOT / "scripts" / "dev_server.mjs",
        ROOT / "scripts" / "mailbox_cli.mjs",
    ]

    for g in games:
        entry = ROOT / g["entry"]
        assert entry.is_file(), f"Missing game entry: {g['entry']}"
        game_js = entry.parent / "game.js"
        if game_js.is_file():
            js_targets.append(game_js)
        for snap in g.get("versions", []):
            snap_entry = ROOT / snap["entry"]
            assert snap_entry.is_file(), f"Missing snapshot entry: {snap['entry']}"

    for js_file in js_targets:
        proc = subprocess.run(["node", "--check", str(js_file)], capture_output=True, text=True)
        assert proc.returncode == 0, f"JS syntax error in {js_file}: {proc.stderr}"

    print(f"[1/5] Static assets, manifest ({len(games)} games), and JS syntax checks PASSED.")
    return {"version": version_data, "manifest": manifest}


class MockStudioState:
    def __init__(self, initial_version: dict):
        self.lock = threading.Lock()
        self.version_override = None
        self.initial_version = initial_version
        self.tts_calls = []
        self.mailbox_wishes = []
        self.mailbox_replies = []
        self.guard_enabled = False
        self.guard_updated_by = "default"
        self.presence_events = []

    def get_guard_state(self) -> dict:
        with self.lock:
            return {
                "enabled": self.guard_enabled,
                "updatedAt": int(time.time() * 1000),
                "updatedBy": self.guard_updated_by,
            }

    def set_guard(self, enabled: bool, updated_by: str = "web") -> dict:
        with self.lock:
            self.guard_enabled = bool(enabled)
            self.guard_updated_by = str(updated_by or "web")
            if self.guard_enabled:
                self.presence_events.append({"active": True, "source": "guard"})
            return {
                "enabled": self.guard_enabled,
                "updatedAt": int(time.time() * 1000),
                "updatedBy": self.guard_updated_by,
            }

    def record_presence(self, body: dict) -> dict:
        with self.lock:
            self.presence_events.append(dict(body))
            active_now = any(ev.get("active") is True for ev in self.presence_events[-5:])
            return {
                "isOnline": active_now,
                "activeCount": 1 if active_now else 0,
                "lastSeenAt": int(time.time() * 1000),
                "activeGameId": str(body.get("gameId", "")),
                "viewName": str(body.get("view", "shelf")),
            }

    def get_presence_summary(self) -> dict:
        with self.lock:
            active_now = any(ev.get("active") is True for ev in self.presence_events[-5:])
            return {
                "isOnline": active_now,
                "activeCount": 1 if active_now else 0,
                "lastSeenAt": int(time.time() * 1000) if active_now else 0,
                "activeGameId": "",
                "viewName": "shelf",
            }

    def set_version_override(self, data: dict):
        with self.lock:
            self.version_override = data

    def get_version_bytes(self) -> bytes:
        with self.lock:
            if self.version_override is not None:
                return json.dumps(self.version_override, ensure_ascii=False).encode("utf-8")
            return (ROOT / "version.json").read_bytes()

    def record_tts(self, text: str, role: str):
        with self.lock:
            self.tts_calls.append({"text": text, "role": role})

    def add_wish(self, body: dict) -> dict:
        with self.lock:
            reply_text = f"太棒啦川川！魔法姐姐已经把你的点子记下来啦，马上帮你变进游戏里！"
            entry = {
                **body,
                "instantReplyKey": "ai_live",
                "instantReplyText": reply_text,
                "status": "pending",
            }
            if not any(w.get("id") == entry.get("id") for w in self.mailbox_wishes):
                self.mailbox_wishes.append(entry)
            if not self.guard_enabled:
                self.guard_enabled = True
                self.guard_updated_by = "chat_auto"
                self.presence_events.append({"active": True, "source": "chat_auto"})
            return {
                "ok": True,
                "aiGenerated": True,
                "replyKey": "ai_live",
                "replyText": reply_text,
                "audioBase64": "",
                "guard": {
                    "enabled": self.guard_enabled,
                    "updatedAt": int(time.time() * 1000),
                    "updatedBy": self.guard_updated_by,
                },
                "wishes": list(self.mailbox_wishes),
                "replies": list(self.mailbox_replies),
            }

    def add_reply(self, body: dict) -> dict:
        with self.lock:
            entry = {
                "id": str(body.get("id", f"reply_{int(time.time() * 1000)}")),
                "replyToId": str(body.get("replyToId", "")),
                "badgeTitle": str(body.get("badgeTitle", "🎉 愿望已实现！")),
                "text": str(body.get("text", "")),
                "createdAt": int(body.get("createdAt", int(time.time() * 1000))),
                "createdStr": str(body.get("createdStr", "11/27 19:15")),
            }
            if not any(r.get("id") == entry["id"] for r in self.mailbox_replies):
                self.mailbox_replies.append(entry)
            return {"ok": True, "wishes": list(self.mailbox_wishes), "replies": list(self.mailbox_replies)}


class QuietThreadedHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address):
        import sys as _sys
        exc = _sys.exc_info()[1]
        if isinstance(exc, (BrokenPipeError, ConnectionResetError)):
            return
        super().handle_error(request, client_address)


def make_handler(studio_state: MockStudioState):
    class Handler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(ROOT), **kwargs)

        def log_message(self, format, *args):
            pass

        def end_headers(self):
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
            super().end_headers()

        def do_GET(self):
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path == "/version.json":
                payload = studio_state.get_version_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return
            if parsed.path == "/api/health":
                payload = json.dumps({"ok": True}).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return
            if parsed.path == "/api/mailbox":
                guard_state = studio_state.get_guard_state()
                presence_state = studio_state.get_presence_summary()
                with studio_state.lock:
                    payload = json.dumps({
                        "ok": True,
                        "wishes": studio_state.mailbox_wishes,
                        "replies": studio_state.mailbox_replies,
                        "guard": guard_state,
                        "presence": presence_state,
                    }, ensure_ascii=False).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return
            if parsed.path in ("/api/mailbox/guard", "/api/mailbox/presence"):
                guard_state = studio_state.get_guard_state()
                presence_state = studio_state.get_presence_summary()
                with studio_state.lock:
                    pending = [w for w in studio_state.mailbox_wishes if w.get("status", "pending") == "pending"]
                payload = json.dumps({
                    "ok": True,
                    "guard": guard_state,
                    "presence": presence_state,
                    "pendingCount": len(pending),
                    "pendingWishes": pending,
                }, ensure_ascii=False).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return
            super().do_GET()

        def do_POST(self):
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path == "/api/tts":
                length = int(self.headers.get("Content-Length", "0") or "0")
                raw = self.rfile.read(length) if length > 0 else b"{}"
                try:
                    body = json.loads(raw.decode("utf-8"))
                except Exception:
                    body = {}
                text = str(body.get("text", ""))
                role = str(body.get("role", "magician"))
                studio_state.record_tts(text, role)
                payload = json.dumps({"ok": True, "audioBase64": SILENT_WAV_B64, "role": role}).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return
            if parsed.path == "/api/mailbox/wish":
                length = int(self.headers.get("Content-Length", "0") or "0")
                raw = self.rfile.read(length) if length > 0 else b"{}"
                try:
                    body = json.loads(raw.decode("utf-8"))
                except Exception:
                    body = {}
                res = studio_state.add_wish(body)
                payload = json.dumps(res, ensure_ascii=False).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return
            if parsed.path == "/api/mailbox/sync":
                length = int(self.headers.get("Content-Length", "0") or "0")
                raw = self.rfile.read(length) if length > 0 else b"{}"
                try:
                    body = json.loads(raw.decode("utf-8"))
                except Exception:
                    body = {}
                with studio_state.lock:
                    for w in body.get("wishes", []):
                        if isinstance(w, dict) and w.get("id") and not any(x.get("id") == w.get("id") for x in studio_state.mailbox_wishes):
                            studio_state.mailbox_wishes.append(w)
                    payload = json.dumps({
                        "ok": True,
                        "wishes": studio_state.mailbox_wishes,
                        "replies": studio_state.mailbox_replies,
                    }, ensure_ascii=False).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return
            if parsed.path == "/api/mailbox/reply":
                length = int(self.headers.get("Content-Length", "0") or "0")
                raw = self.rfile.read(length) if length > 0 else b"{}"
                try:
                    body = json.loads(raw.decode("utf-8"))
                except Exception:
                    body = {}
                res = studio_state.add_reply(body)
                payload = json.dumps(res, ensure_ascii=False).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return
            if parsed.path == "/api/mailbox/guard":
                length = int(self.headers.get("Content-Length", "0") or "0")
                raw = self.rfile.read(length) if length > 0 else b"{}"
                try:
                    body = json.loads(raw.decode("utf-8"))
                except Exception:
                    body = {}
                guard_state = studio_state.set_guard(bool(body.get("enabled")), str(body.get("updatedBy", "web")))
                presence_state = studio_state.get_presence_summary()
                payload = json.dumps({
                    "ok": True,
                    "guard": guard_state,
                    "presence": presence_state,
                }, ensure_ascii=False).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return
            if parsed.path == "/api/mailbox/presence":
                length = int(self.headers.get("Content-Length", "0") or "0")
                raw = self.rfile.read(length) if length > 0 else b"{}"
                try:
                    body = json.loads(raw.decode("utf-8"))
                except Exception:
                    body = {}
                presence_state = studio_state.record_presence(body)
                payload = json.dumps({
                    "ok": True,
                    "presence": presence_state,
                }, ensure_ascii=False).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return
            self.send_response(404)
            self.end_headers()

    return Handler


def run_browser_checks(static_info: dict):
    studio_state = MockStudioState(static_info["version"])
    server = QuietThreadedHTTPServer(("127.0.0.1", 0), make_handler(studio_state))
    port = server.server_address[1]
    base_url = f"http://127.0.0.1:{port}"
    srv_thread = threading.Thread(target=server.serve_forever, daemon=True)
    srv_thread.start()

    console_errors = []
    page_errors = []
    http_errors = []

    def attach_error_listeners(page):
        page.on(
            "console",
            lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
        )
        page.on("pageerror", lambda err: page_errors.append(str(err)))
        page.on(
            "response",
            lambda resp: http_errors.append(f"{resp.status} {resp.url}") if resp.status >= 400 else None,
        )

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            # ---- Test A: iPad 分屏 (560x820) 大厅分类菜单 + 安全区传声屋 + 游玩交互 ----
            context = browser.new_context(viewport={"width": 560, "height": 820}, has_touch=True)
            page = context.new_page()
            # 加速测试时的轮询周期为 500ms 以便快速而真实地测出自动热刷新 + TTS 播报，并记录顶层页面真实播放次数
            page.add_init_script(
                """(() => {
                    window.__CHUAN_POLL_INTERVAL_MS = 500;
                    if (window !== window.top) return;
                    window.__TEST_AUDIO_STARTS__ = [];
                    const origStart = AudioBufferSourceNode.prototype.start;
                    AudioBufferSourceNode.prototype.start = function(...args) {
                        const len = this.buffer ? this.buffer.length : 0;
                        if (len > 1) {
                            window.__TEST_AUDIO_STARTS__.push({ kind: "webaudio", len, ts: Date.now() });
                        }
                        return origStart.apply(this, args);
                    };
                    const origPlay = HTMLMediaElement.prototype.play;
                    HTMLMediaElement.prototype.play = function(...args) {
                        const src = String(this.src || "");
                        if (src && !src.includes("UklGRigAAABXQVZF")) {
                            window.__TEST_AUDIO_STARTS__.push({ kind: "htmlaudio", len: src.length, ts: Date.now() });
                        }
                        return origPlay.apply(this, args);
                    };
                    if (window.speechSynthesis && typeof window.speechSynthesis.speak === "function") {
                        const origSpeak = window.speechSynthesis.speak.bind(window.speechSynthesis);
                        window.speechSynthesis.speak = function(utt) {
                            window.__TEST_AUDIO_STARTS__.push({ kind: "speechSynthesis", ts: Date.now() });
                            return origSpeak(utt);
                        };
                    }
                })();"""
            )
            attach_error_listeners(page)

            page.goto(base_url + "/", wait_until="networkidle")
            page.wait_for_selector("#studioTopBar")
            page.wait_for_selector("#gameMenuView")
            assert page.locator("#studioApp").get_attribute("data-view") == "shelf"

            logo_ok = page.evaluate(
                "() => { const img = document.querySelector('.studio-logo-img'); return Boolean(img && img.complete && img.naturalWidth > 0); }"
            )
            assert logo_ok, "Studio logo image /apple-touch-icon.png failed to load"

            icon_check = page.evaluate(
                """async () => {
                    const urls = ['/site.webmanifest', '/sw.js', '/apple-touch-icon.png', '/icon-192.png', '/icon-512.png', '/favicon-32x32.png', '/favicon-16x16.png'];
                    const statuses = [];
                    for (const u of urls) {
                        const r = await fetch(u);
                        statuses.push({ url: u, status: r.status });
                    }
                    return statuses;
                }"""
            )
            for item in icon_check:
                assert item["status"] == 200, f"PWA icon/manifest failed: {item}"

            topbar_box = page.locator("#studioTopBar").bounding_box()
            assert topbar_box and topbar_box["height"] <= 72, f"TopBar too tall: {topbar_box}"

            scroll_w = page.evaluate("document.documentElement.scrollWidth")
            assert scroll_w <= 560, f"Horizontal overflow detected at 560px split width: {scroll_w}"

            # 测试分类菜单筛选
            page.locator("#categoryMenuBar .category-tab[data-category='shooter']").click()
            assert page.locator(".game-menu-card[data-game-id='frog-fire-rescue']").is_visible()
            assert page.locator(".game-menu-card[data-game-id='frog-monster-quest']").is_visible()
            assert page.locator(".game-menu-card[data-game-id='frog-star-blaster']").is_visible()
            page.locator("#categoryMenuBar .category-tab[data-category='adventure']").click()
            assert page.locator(".game-menu-card[data-game-id='frog-meteor-shower']").is_visible()
            assert page.locator(".game-menu-card[data-game-id='frog-lilypad-hop']").is_visible()
            assert page.locator(".game-menu-card[data-game-id='frog-ocean-treasure']").is_visible()
            assert page.locator(".game-menu-card[data-game-id='blackhole-voyage']").is_visible()
            page.locator("#categoryMenuBar .category-tab[data-category='puzzle']").click()
            assert page.locator(".game-menu-card[data-game-id='pvz2-garden']").is_visible()
            assert page.locator(".game-menu-card[data-game-id='frog-forest-maze']").is_visible()
            page.locator("#categoryMenuBar .category-tab[data-category='creative']").click()
            assert page.locator(".game-menu-card[data-game-id='frog-bug-feast']").is_visible()
            assert page.locator(".game-menu-card[data-game-id='frog-fruit-catch']").is_visible()
            assert page.locator(".game-menu-card[data-game-id='frog-kart-race']").is_visible()
            page.locator("#categoryMenuBar .category-tab[data-category='all']").click()
            for expected_gid in (
                "frog-fire-rescue",
                "frog-bug-feast",
                "pvz2-garden",
                "frog-meteor-shower",
                "frog-lilypad-hop",
                "frog-fruit-catch",
                "frog-ocean-treasure",
                "frog-monster-quest",
                "frog-forest-maze",
                "frog-kart-race",
                "blackhole-voyage",
                "frog-star-blaster",
            ):
                assert page.locator(f".game-menu-card[data-game-id='{expected_gid}']").is_visible(), (
                    f"Missing menu card in 'all' view: {expected_gid}"
                )
            page.wait_for_function(
                "() => { const img = document.querySelector('.game-cover-img'); return Boolean(img && img.complete && img.naturalWidth > 0); }",
                timeout=4000,
            )
            print("[2/5] iPad split-screen (560x820) Game Menu Hall & category filter PASSED.")

            # 测试手动魔法值守开关（默认休眠零打扰 -> 开启值守并同步状态）
            guard_btn = page.locator("#guardToggleBtn")
            assert guard_btn.is_visible(), "#guardToggleBtn should be visible in game menu"
            assert guard_btn.get_attribute("aria-pressed") == "false", "Guard toggle should default to false (sleeping)"
            guard_btn.click()
            page.wait_for_function(
                "() => { const b = document.getElementById('guardToggleBtn'); return b && b.getAttribute('aria-pressed') === 'true' && !b.disabled; }",
                timeout=4000,
            )
            assert studio_state.guard_enabled is True, "Expected backend guard_enabled=True after clicking switch"
            assert any(ev.get("active") is True for ev in studio_state.presence_events), (
                f"Expected online presence reported on guard enable, got {studio_state.presence_events}"
            )

            # ---- Test D: Standalone 主屏幕顶部安全区防遮挡 + 魔法传声屋交互 ----
            page.evaluate("document.documentElement.classList.add('is-standalone')")
            page.wait_for_timeout(80)
            mailbox_btn_box = page.locator("#mailboxToggleBtn").bounding_box()
            assert mailbox_btn_box and mailbox_btn_box["y"] >= 32, (
                f"Standalone #mailboxToggleBtn too close to top status bar: {mailbox_btn_box}"
            )
            assert page.evaluate("document.documentElement.scrollWidth") <= 560

            page.locator("#menuOpenMailboxBtn").click()
            page.locator("#mailboxDrawer").wait_for(state="visible", timeout=5000)
            avatar_ok = page.evaluate(
                "() => { const img = document.querySelector('.mailbox-avatar'); return Boolean(img && img.complete && img.naturalWidth > 0); }"
            )
            assert avatar_ok, "Magician avatar image /shared/assets/magician_avatar.png failed to load"

            # 测试传声屋内值守开关与大厅开关双向联动（OFF -> ON，保证后续热更新测试在值守开启态执行）
            drawer_guard_btn = page.locator("#mailboxGuardToggleBtn")
            assert drawer_guard_btn.get_attribute("aria-pressed") == "true", "Drawer guard switch should reflect ON state"
            drawer_guard_btn.click()
            page.wait_for_function(
                "() => { const b = document.getElementById('mailboxGuardToggleBtn'); return b && b.getAttribute('aria-pressed') === 'false' && !b.disabled; }",
                timeout=4000,
            )
            assert studio_state.guard_enabled is False
            assert guard_btn.get_attribute("aria-pressed") == "false"
            drawer_guard_btn.click()
            page.wait_for_function(
                "() => { const b = document.getElementById('mailboxGuardToggleBtn'); return b && b.getAttribute('aria-pressed') === 'true' && !b.disabled; }",
                timeout=4000,
            )
            assert studio_state.guard_enabled is True

            # 模拟 iPad 弹出屏幕键盘（视口变矮为 560x520），确保语音和发送按钮完全可见可点
            page.set_viewport_size({"width": 560, "height": 520})
            page.wait_for_timeout(80)
            mic_box = page.locator("#mailboxMicBtn").bounding_box()
            send_box = page.locator("#mailboxSendBtn").bounding_box()
            assert mic_box and mic_box["y"] >= 0 and mic_box["y"] + mic_box["height"] <= 520, f"Mic btn clipped: {mic_box}"
            assert send_box and send_box["y"] >= 0 and send_box["y"] + send_box["height"] <= 520, f"Send btn clipped: {send_box}"
            page.set_viewport_size({"width": 560, "height": 820})

            # 先手动关闭值守开关，再发送聊天愿望，验证开始聊天时会自动点亮值守开关
            drawer_guard_btn.click()
            page.wait_for_function(
                "() => { const b = document.getElementById('mailboxGuardToggleBtn'); return b && b.getAttribute('aria-pressed') === 'false' && !b.disabled; }",
                timeout=4000,
            )
            assert studio_state.guard_enabled is False

            tts_before_wish = len(studio_state.tts_calls)
            starts_before_wish = page.evaluate("window.__TEST_AUDIO_STARTS__.length")
            page.locator("#mailboxChips .mailbox-chip").first.click()
            page.locator("#mailboxInput").fill("我想给青蛙飞船加超级草莓激光炮")
            page.locator("#mailboxSendBtn").click()
            page.wait_for_function(
                "() => document.getElementById('mailboxTimeline').innerText.includes('我想给青蛙飞船加超级草莓激光炮') && document.getElementById('mailboxTimeline').innerText.includes('魔法姐姐已经')",
                timeout=6000,
            )
            page.wait_for_function(
                "() => document.getElementById('mailboxGuardToggleBtn')?.getAttribute('aria-pressed') === 'true' && document.getElementById('guardToggleBtn')?.getAttribute('aria-pressed') === 'true'",
                timeout=4000,
            )
            assert studio_state.guard_enabled is True, "Sending chat message should auto-enable Guard switch"
            assert any("超级草莓激光炮" in w.get("text", "") for w in studio_state.mailbox_wishes), (
                f"Expected mailbox wish posted to backend, got {studio_state.mailbox_wishes}"
            )
            page.wait_for_function(
                f"() => window.__TEST_AUDIO_STARTS__.length >= {starts_before_wish + 1}",
                timeout=4000,
            )
            page.wait_for_timeout(750)
            wish_tts_calls = [c for c in studio_state.tts_calls[tts_before_wish:] if "魔法姐姐已经把你的点子" in c["text"]]
            assert len(wish_tts_calls) == 1, f"Instant reply should call /api/tts once, got {wish_tts_calls}"
            wish_audio_starts = page.evaluate("window.__TEST_AUDIO_STARTS__.length") - starts_before_wish
            assert wish_audio_starts == 1, f"Instant reply should start audio once, got {wish_audio_starts}"

            # 测试快速连击“听魔法师说”按钮防抖，只播放 1 次
            starts_before_dbl = page.evaluate("window.__TEST_AUDIO_STARTS__.length")
            speak_btn = page.locator("#mailboxTimeline .mm-speak-btn").first
            speak_btn.click()
            page.wait_for_timeout(50)
            speak_btn.click()
            page.wait_for_function(
                f"() => window.__TEST_AUDIO_STARTS__.length >= {starts_before_dbl + 1}",
                timeout=4000,
            )
            page.wait_for_timeout(350)
            dbl_audio_starts = page.evaluate("window.__TEST_AUDIO_STARTS__.length") - starts_before_dbl
            assert dbl_audio_starts == 1, f"Rapid double-click on speak button should play once, got {dbl_audio_starts}"
            page.locator("#closeMailboxBtn").click()
            page.locator("#mailboxDrawer").wait_for(state="hidden", timeout=5000)
            page.evaluate("document.documentElement.classList.remove('is-standalone')")
            print("[3/5] Standalone top safe-area & Magic Mailbox voice/text chat PASSED.")

            # 点击游戏卡片进入沉浸游玩视图
            page.locator(".game-menu-card[data-game-id='frog-star-blaster']").click()
            assert page.locator("#studioApp").get_attribute("data-view") == "play"
            page.wait_for_selector("#gameFrame")

            frame_loc = page.frame_locator("#gameFrame")
            frame_loc.locator("#startBtn").wait_for(state="visible", timeout=8000)

            canvas_box = frame_loc.locator("#gameCanvas").bounding_box()
            assert canvas_box and canvas_box["width"] >= 300 and canvas_box["height"] >= 300, f"Invalid canvas box: {canvas_box}"

            frame_loc.locator("#startBtn").click()
            game_frame = page.frame(name=None, url="**/games/**")
            assert game_frame is not None, "Game iframe not found"
            phase = game_frame.evaluate("window.__CHUAN_GAME_STATE__ && window.__CHUAN_GAME_STATE__.phase")
            assert phase == "playing", f"Expected phase=playing, got {phase}"

            # 模拟触屏技能键与摇杆输入
            frame_loc.locator("#btn-fire").dispatch_event("pointerdown", {"pointerId": 1, "clientX": 480, "clientY": 720})
            frame_loc.locator("#btn-dash").dispatch_event("pointerdown", {"pointerId": 2, "clientX": 400, "clientY": 720})
            joy_box = frame_loc.locator("#ck-joystick").bounding_box()
            assert joy_box, "Virtual joystick not visible"
            frame_loc.locator("#ck-joystick").dispatch_event(
                "pointerdown",
                {"pointerId": 3, "clientX": joy_box["x"] + joy_box["width"] / 2, "clientY": joy_box["y"] + joy_box["height"] / 2},
            )
            frame_loc.locator("#ck-joystick").dispatch_event(
                "pointermove",
                {"pointerId": 3, "clientX": joy_box["x"] + joy_box["width"] / 2 + 28, "clientY": joy_box["y"] + joy_box["height"] / 2 - 18},
            )
            page.wait_for_timeout(750)
            frame_loc.locator("#btn-fire").dispatch_event("pointerup", {"pointerId": 1})
            frame_loc.locator("#btn-dash").dispatch_event("pointerup", {"pointerId": 2})
            frame_loc.locator("#ck-joystick").dispatch_event("pointerup", {"pointerId": 3})

            gstate = game_frame.evaluate("window.__CHUAN_GAME_STATE__")
            assert gstate["frameCount"] > 15, f"Game loop did not advance enough: {gstate}"
            assert gstate.get("assetsLoaded", 0) >= 14, f"Expected >= 14 sprite assets loaded, got: {gstate}"

            is_non_uniform = game_frame.evaluate(
                """() => {
                    const c = document.getElementById('gameCanvas');
                    const ctx = c.getContext('2d');
                    const d = ctx.getImageData(0, 0, Math.min(c.width, 160), Math.min(c.height, 160)).data;
                    const first = [d[0], d[1], d[2]];
                    for (let i = 4; i < d.length; i += 4) {
                        if (Math.abs(d[i]-first[0]) + Math.abs(d[i+1]-first[1]) + Math.abs(d[i+2]-first[2]) > 18) return true;
                    }
                    return false;
                }"""
            )
            assert is_non_uniform, "Canvas looks blank/uniform"

            # 测试游戏内暂停按钮与传声屋打开自动暂停游戏
            frame_loc.locator("#pauseBtn").click()
            frame_loc.locator("#pauseOverlay").wait_for(state="visible", timeout=3000)
            assert game_frame.evaluate("window.__CHUAN_GAME_STATE__ && window.__CHUAN_GAME_STATE__.paused") is True
            frame_loc.locator("#resumeBtn").click()
            frame_loc.locator("#pauseOverlay").wait_for(state="hidden", timeout=3000)
            assert game_frame.evaluate("window.__CHUAN_GAME_STATE__ && window.__CHUAN_GAME_STATE__.paused") is False

            page.locator("#mailboxToggleBtn").click()
            page.locator("#mailboxDrawer").wait_for(state="visible", timeout=3000)
            page.wait_for_function(
                "() => { const f = document.getElementById('gameFrame'); return f && f.contentWindow && f.contentWindow.__CHUAN_GAME_STATE__ && f.contentWindow.__CHUAN_GAME_STATE__.paused === true; }",
                timeout=3000,
            )
            page.locator("#closeMailboxBtn").click()
            page.locator("#mailboxDrawer").wait_for(state="hidden", timeout=3000)
            page.wait_for_function(
                "() => { const f = document.getElementById('gameFrame'); return f && f.contentWindow && f.contentWindow.__CHUAN_GAME_STATE__ && f.contentWindow.__CHUAN_GAME_STATE__.paused === false; }",
                timeout=3000,
            )

            # 测试时光机快照试玩与退出回到最新版
            page.locator("#versionBtn").click()
            page.locator("#historyDrawer").wait_for(state="visible")
            page.locator("#snapshotList button").first.click()
            page.locator("#rollbackBanner").wait_for(state="visible", timeout=5000)
            page.locator("#exitRollbackBtn").click()
            page.locator("#rollbackBanner").wait_for(state="hidden", timeout=5000)

            # 测试返回游戏大厅并试玩新游戏《🌌 星际黑洞大冒险》
            page.locator("#backToMenuBtn").click()
            assert page.locator("#studioApp").get_attribute("data-view") == "shelf"
            page.locator("#gameMenuView").wait_for(state="visible", timeout=4000)

            page.locator(".game-menu-card[data-game-id='blackhole-voyage']").click()
            assert page.locator("#studioApp").get_attribute("data-view") == "play"
            bh_loc = page.frame_locator("#gameFrame")
            bh_loc.locator("#startBtn").wait_for(state="visible", timeout=8000)
            bh_loc.locator("#difficultyPicker .diff-chip[data-diff='master']").click()
            assert "is-selected" in (bh_loc.locator("#difficultyPicker .diff-chip[data-diff='master']").get_attribute("class") or "")
            bh_loc.locator("#difficultyPicker .diff-chip[data-diff='challenge']").click()
            assert "is-selected" in (bh_loc.locator("#difficultyPicker .diff-chip[data-diff='challenge']").get_attribute("class") or "")
            bh_loc.locator("#startBtn").click()
            bh_frame = page.frame(name=None, url="**/blackhole-voyage/**")
            assert bh_frame is not None, "Blackhole Voyage iframe not found"
            assert bh_frame.evaluate("window.__CHUAN_GAME_STATE__ && window.__CHUAN_GAME_STATE__.phase") == "playing"
            bh_loc.locator("#btn-boost").dispatch_event("pointerdown", {"pointerId": 4, "clientX": 480, "clientY": 720})
            bh_loc.locator("#btn-shield").dispatch_event("pointerdown", {"pointerId": 5, "clientX": 400, "clientY": 720})
            bh_joy = bh_loc.locator("#ck-joystick").bounding_box()
            assert bh_joy, "Blackhole Voyage joystick not visible"
            bh_loc.locator("#ck-joystick").dispatch_event(
                "pointerdown",
                {"pointerId": 6, "clientX": bh_joy["x"] + bh_joy["width"] / 2, "clientY": bh_joy["y"] + bh_joy["height"] / 2},
            )
            bh_loc.locator("#ck-joystick").dispatch_event(
                "pointermove",
                {"pointerId": 6, "clientX": bh_joy["x"] + bh_joy["width"] / 2 + 20, "clientY": bh_joy["y"] + bh_joy["height"] / 2 - 26},
            )
            page.wait_for_timeout(700)
            bh_loc.locator("#btn-boost").dispatch_event("pointerup", {"pointerId": 4})
            bh_loc.locator("#btn-shield").dispatch_event("pointerup", {"pointerId": 5})
            bh_loc.locator("#ck-joystick").dispatch_event("pointerup", {"pointerId": 6})
            bh_state = bh_frame.evaluate("window.__CHUAN_GAME_STATE__")
            assert bh_state["frameCount"] > 15, f"Blackhole Voyage loop stalled: {bh_state}"
            assert bh_state.get("assetsLoaded", 0) >= 14, f"Expected >= 14 Blackhole assets loaded: {bh_state}"
            assert bh_state.get("difficulty") == "challenge", f"Expected difficulty=challenge: {bh_state}"
            assert bh_state.get("aliensCount", 0) >= 1, f"Expected >= 1 alien scout spawned: {bh_state}"
            bh_non_uniform = bh_frame.evaluate(
                """() => {
                    const c = document.getElementById('gameCanvas');
                    const ctx = c.getContext('2d');
                    const d = ctx.getImageData(0, 0, Math.min(c.width, 160), Math.min(c.height, 160)).data;
                    const first = [d[0], d[1], d[2]];
                    for (let i = 4; i < d.length; i += 4) {
                        if (Math.abs(d[i]-first[0]) + Math.abs(d[i+1]-first[1]) + Math.abs(d[i+2]-first[2]) > 18) return true;
                    }
                    return false;
                }"""
            )
            assert bh_non_uniform, "Blackhole Voyage canvas looks blank/uniform"

            page.locator("#backToMenuBtn").click()
            page.locator("#gameMenuView").wait_for(state="visible", timeout=4000)

            # 试玩全新《🏎️ 青蛙飞车：森林竞速大赛》
            page.locator(".game-menu-card[data-game-id='frog-kart-race']").click()
            assert page.locator("#studioApp").get_attribute("data-view") == "play"
            fk_loc = page.frame_locator("#gameFrame")
            fk_loc.locator("#startBtn").wait_for(state="visible", timeout=8000)
            fk_loc.locator("#difficultyPicker .diff-chip[data-diff='master']").click()
            assert "is-selected" in (fk_loc.locator("#difficultyPicker .diff-chip[data-diff='master']").get_attribute("class") or "")
            fk_loc.locator("#difficultyPicker .diff-chip[data-diff='challenge']").click()
            assert "is-selected" in (fk_loc.locator("#difficultyPicker .diff-chip[data-diff='challenge']").get_attribute("class") or "")
            fk_loc.locator("#startBtn").click()
            fk_frame = page.frame(name=None, url="**/frog-kart-race/**")
            assert fk_frame is not None, "Frog Kart Race iframe not found"
            fk_start = fk_frame.evaluate("window.__CHUAN_GAME_STATE__")
            assert fk_start and fk_start.get("phase") == "playing", f"Unexpected start state: {fk_start}"
            assert fk_start.get("rank") == 1, f"Expected fair rank=1 at launch, got {fk_start}"
            assert 30 <= fk_start.get("obstaclesCount", 0) <= 65, f"Expected balanced track obstacles [30..65], got {fk_start}"
            assert 5 <= fk_start.get("puddlesCount", 0) <= 14, f"Expected balanced mud puddles [5..14], got {fk_start}"
            assert 3 <= fk_start.get("potholesCount", 0) <= 12, f"Expected balanced potholes [3..12], got {fk_start}"
            assert fk_start.get("barriersCount", 0) >= 4, f"Expected >= 4 barriers, got {fk_start}"
            assert fk_start.get("splitGatesCount", 0) >= 4, f"Expected >= 4 split gates, got {fk_start}"
            assert fk_start.get("magicDoorsCount", 0) >= 4, f"Expected >= 4 magic portal doors, got {fk_start}"
            assert fk_start.get("maxAbsCurve", 0) >= 4.5, f"Expected sharp hairpin curve >= 4.5, got {fk_start}"
            assert fk_start.get("rivalsVisibleAhead", 0) >= 3, f"Expected 3 visible rivals at launch, got {fk_start}"

            fk_joy = fk_loc.locator("#ck-joystick").bounding_box()
            assert fk_joy, "Frog Kart Race joystick not visible"
            # Steer onto left grass BEFORE pressing shield so off-road tire wear is verified while kart keeps driving
            fk_loc.locator("#ck-joystick").dispatch_event(
                "pointerdown",
                {"pointerId": 9, "clientX": fk_joy["x"] + fk_joy["width"] / 2, "clientY": fk_joy["y"] + fk_joy["height"] / 2},
            )
            fk_loc.locator("#ck-joystick").dispatch_event(
                "pointermove",
                {"pointerId": 9, "clientX": fk_joy["x"] + fk_joy["width"] / 2 - 58, "clientY": fk_joy["y"] + fk_joy["height"] / 2},
            )
            page.wait_for_timeout(1200)
            fk_grass = fk_frame.evaluate("window.__CHUAN_GAME_STATE__")
            assert fk_grass.get("tireHealth", 100) < 100, f"Expected off-road grass tire wear, got {fk_grass}"
            assert fk_grass.get("speed", 0) > 100, f"Kart should still drive smoothly forward even with tire wear: {fk_grass}"

            # Now return right and test Nitro & Bubble Shield buttons
            fk_loc.locator("#ck-joystick").dispatch_event(
                "pointermove",
                {"pointerId": 9, "clientX": fk_joy["x"] + fk_joy["width"] / 2 + 48, "clientY": fk_joy["y"] + fk_joy["height"] / 2},
            )
            fk_loc.locator("#btn-nitro").dispatch_event("pointerdown", {"pointerId": 7, "clientX": 480, "clientY": 720})
            fk_loc.locator("#btn-shield").dispatch_event("pointerdown", {"pointerId": 8, "clientX": 400, "clientY": 720})
            page.wait_for_timeout(450)
            fk_loc.locator("#btn-nitro").dispatch_event("pointerup", {"pointerId": 7})
            fk_loc.locator("#btn-shield").dispatch_event("pointerup", {"pointerId": 8})
            fk_loc.locator("#ck-joystick").dispatch_event("pointerup", {"pointerId": 9})
            fk_state = fk_frame.evaluate("window.__CHUAN_GAME_STATE__")
            assert fk_state["frameCount"] > 15, f"Frog Kart Race loop stalled: {fk_state}"
            assert fk_state.get("perspective") == "chase3d", f"Expected perspective=chase3d: {fk_state}"
            assert fk_state.get("assetsLoaded", 0) >= 29, f"Expected >= 29 Frog Kart assets loaded: {fk_state}"
            assert fk_state.get("difficulty") == "challenge", f"Expected difficulty=challenge: {fk_state}"
            assert fk_state.get("rivalsCount") == 3, f"Expected 3 animal rivals (rabbit + mouse + squirrel): {fk_state}"
            fk_non_uniform = fk_frame.evaluate(
                """() => {
                    const c = document.getElementById('gameCanvas');
                    const ctx = c.getContext('2d');
                    const d = ctx.getImageData(0, 0, Math.min(c.width, 160), Math.min(c.height, 160)).data;
                    const first = [d[0], d[1], d[2]];
                    for (let i = 4; i < d.length; i += 4) {
                        if (Math.abs(d[i]-first[0]) + Math.abs(d[i+1]-first[1]) + Math.abs(d[i+2]-first[2]) > 18) return true;
                    }
                    return false;
                }"""
            )
            assert fk_non_uniform, "Frog Kart Race canvas looks blank/uniform"
            fk_loc.locator("#pauseBtn").click()
            fk_loc.locator("#pauseOverlay").wait_for(state="visible", timeout=3000)
            assert fk_frame.evaluate("window.__CHUAN_GAME_STATE__ && window.__CHUAN_GAME_STATE__.paused") is True
            fk_loc.locator("#resumeBtn").click()
            fk_loc.locator("#pauseOverlay").wait_for(state="hidden", timeout=3000)
            assert fk_frame.evaluate("window.__CHUAN_GAME_STATE__ && window.__CHUAN_GAME_STATE__.paused") is False

            page.locator("#backToMenuBtn").click()
            page.locator("#gameMenuView").wait_for(state="visible", timeout=4000)

            # 试玩全新《🧩 小青蛙森林迷宫大冒险》
            page.locator(".game-menu-card[data-game-id='frog-forest-maze']").click()
            assert page.locator("#studioApp").get_attribute("data-view") == "play"
            fm_loc = page.frame_locator("#gameFrame")
            fm_loc.locator("#startBtn").wait_for(state="visible", timeout=8000)
            fm_loc.locator("#difficultyPicker .diff-chip[data-diff='master']").click()
            assert "is-selected" in (fm_loc.locator("#difficultyPicker .diff-chip[data-diff='master']").get_attribute("class") or "")
            fm_loc.locator("#difficultyPicker .diff-chip[data-diff='normal']").click()
            assert "is-selected" in (fm_loc.locator("#difficultyPicker .diff-chip[data-diff='normal']").get_attribute("class") or "")
            fm_loc.locator("#startBtn").click()
            fm_frame = page.frame(name=None, url="**/frog-forest-maze/**")
            assert fm_frame is not None, "Frog Forest Maze iframe not found"
            fm_start = fm_frame.evaluate("window.__CHUAN_GAME_STATE__")
            assert fm_start and fm_start.get("phase") == "playing", f"Unexpected maze start state: {fm_start}"
            assert fm_start.get("keysTotal", 0) >= 1, f"Expected >= 1 golden key in maze, got {fm_start}"
            assert fm_start.get("gridCols", 0) >= 9 and fm_start.get("gridRows", 0) >= 7, f"Unexpected maze grid: {fm_start}"
            assert fm_start.get("hedgehogsCount", 0) == 1, f"Expected exactly 1 gentle hedgehog on Level 1 normal: {fm_start}"

            fm_loc.locator("#btn-hint").dispatch_event("pointerdown", {"pointerId": 10, "clientX": 400, "clientY": 720})
            page.wait_for_timeout(120)
            fm_loc.locator("#btn-hint").dispatch_event("pointerup", {"pointerId": 10})
            fm_hint = fm_frame.evaluate("window.__CHUAN_GAME_STATE__")
            assert fm_hint.get("hintActive") is True, f"Expected firefly hint path active after tapping hint button: {fm_hint}"

            fm_joy = fm_loc.locator("#ck-joystick").bounding_box()
            assert fm_joy, "Frog Forest Maze joystick not visible"
            fm_loc.locator("#btn-dash").dispatch_event("pointerdown", {"pointerId": 11, "clientX": 480, "clientY": 720})
            fm_loc.locator("#ck-joystick").dispatch_event(
                "pointerdown",
                {"pointerId": 12, "clientX": fm_joy["x"] + fm_joy["width"] / 2, "clientY": fm_joy["y"] + fm_joy["height"] / 2},
            )
            fm_loc.locator("#ck-joystick").dispatch_event(
                "pointermove",
                {"pointerId": 12, "clientX": fm_joy["x"] + fm_joy["width"] / 2 + 46, "clientY": fm_joy["y"] + fm_joy["height"] / 2 + 12},
            )
            page.wait_for_timeout(650)
            fm_loc.locator("#btn-dash").dispatch_event("pointerup", {"pointerId": 11})
            fm_loc.locator("#ck-joystick").dispatch_event("pointerup", {"pointerId": 12})

            fm_state = fm_frame.evaluate("window.__CHUAN_GAME_STATE__")
            assert fm_state["frameCount"] > 15, f"Frog Forest Maze loop stalled: {fm_state}"
            assert fm_state.get("assetsLoaded", 0) >= 12, f"Expected >= 12 Forest Maze assets loaded: {fm_state}"
            fm_non_uniform = fm_frame.evaluate(
                """() => {
                    const c = document.getElementById('gameCanvas');
                    const ctx = c.getContext('2d');
                    const d = ctx.getImageData(0, 0, Math.min(c.width, 160), Math.min(c.height, 160)).data;
                    const first = [d[0], d[1], d[2]];
                    for (let i = 4; i < d.length; i += 4) {
                        if (Math.abs(d[i]-first[0]) + Math.abs(d[i+1]-first[1]) + Math.abs(d[i+2]-first[2]) > 18) return true;
                    }
                    return false;
                }"""
            )
            assert fm_non_uniform, "Frog Forest Maze canvas looks blank/uniform"
            fm_loc.locator("#pauseBtn").click()
            fm_loc.locator("#pauseOverlay").wait_for(state="visible", timeout=3000)
            assert fm_frame.evaluate("window.__CHUAN_GAME_STATE__ && window.__CHUAN_GAME_STATE__.paused") is True
            fm_loc.locator("#resumeBtn").click()
            fm_loc.locator("#pauseOverlay").wait_for(state="hidden", timeout=3000)
            assert fm_frame.evaluate("window.__CHUAN_GAME_STATE__ && window.__CHUAN_GAME_STATE__.paused") is False

            page.locator("#backToMenuBtn").click()
            page.locator("#gameMenuView").wait_for(state="visible", timeout=4000)

            def verify_new_frog_game(gid: str, diff_choice: str, btn_a: str, btn_b: str, min_assets: int = 10) -> None:
                page.locator(f".game-menu-card[data-game-id='{gid}']").click()
                assert page.locator("#studioApp").get_attribute("data-view") == "play"
                loc = page.frame_locator("#gameFrame")
                loc.locator("#startBtn").wait_for(state="visible", timeout=8000)
                loc.locator(f"#difficultyPicker .diff-chip[data-diff='{diff_choice}']").click()
                assert "is-selected" in (loc.locator(f"#difficultyPicker .diff-chip[data-diff='{diff_choice}']").get_attribute("class") or "")
                loc.locator("#difficultyPicker .diff-chip[data-diff='normal']").click()
                assert "is-selected" in (loc.locator("#difficultyPicker .diff-chip[data-diff='normal']").get_attribute("class") or "")
                loc.locator("#startBtn").click()
                frm = page.frame(name=None, url=f"**/{gid}/**")
                assert frm is not None, f"{gid} iframe not found"
                st0 = frm.evaluate("window.__CHUAN_GAME_STATE__")
                assert st0 and st0.get("phase") == "playing", f"Unexpected {gid} start state: {st0}"

                joy = loc.locator("#ck-joystick").bounding_box()
                assert joy, f"{gid} joystick not visible"
                loc.locator(f"#{btn_a}").dispatch_event("pointerdown", {"pointerId": 21, "clientX": 480, "clientY": 720})
                loc.locator(f"#{btn_b}").dispatch_event("pointerdown", {"pointerId": 22, "clientX": 400, "clientY": 720})
                loc.locator("#ck-joystick").dispatch_event(
                    "pointerdown",
                    {"pointerId": 23, "clientX": joy["x"] + joy["width"] / 2, "clientY": joy["y"] + joy["height"] / 2},
                )
                loc.locator("#ck-joystick").dispatch_event(
                    "pointermove",
                    {"pointerId": 23, "clientX": joy["x"] + joy["width"] / 2 + 40, "clientY": joy["y"] + joy["height"] / 2 - 24},
                )
                page.wait_for_timeout(600)
                loc.locator(f"#{btn_a}").dispatch_event("pointerup", {"pointerId": 21})
                loc.locator(f"#{btn_b}").dispatch_event("pointerup", {"pointerId": 22})
                loc.locator("#ck-joystick").dispatch_event("pointerup", {"pointerId": 23})

                st1 = frm.evaluate("window.__CHUAN_GAME_STATE__")
                assert st1["frameCount"] > 15, f"{gid} loop stalled: {st1}"
                assert st1.get("assetsLoaded", 0) >= min_assets, f"Expected >= {min_assets} assets for {gid}: {st1}"
                non_uniform = frm.evaluate(
                    """() => {
                        const c = document.getElementById('gameCanvas');
                        const ctx = c.getContext('2d');
                        const d = ctx.getImageData(0, 0, Math.min(c.width, 160), Math.min(c.height, 160)).data;
                        const first = [d[0], d[1], d[2]];
                        for (let i = 4; i < d.length; i += 4) {
                            if (Math.abs(d[i]-first[0]) + Math.abs(d[i+1]-first[1]) + Math.abs(d[i+2]-first[2]) > 18) return true;
                        }
                        return false;
                    }"""
                )
                assert non_uniform, f"{gid} canvas looks blank/uniform"
                loc.locator("#pauseBtn").click()
                loc.locator("#pauseOverlay").wait_for(state="visible", timeout=3000)
                assert frm.evaluate("window.__CHUAN_GAME_STATE__ && window.__CHUAN_GAME_STATE__.paused") is True
                loc.locator("#resumeBtn").click()
                loc.locator("#pauseOverlay").wait_for(state="hidden", timeout=3000)
                assert frm.evaluate("window.__CHUAN_GAME_STATE__ && window.__CHUAN_GAME_STATE__.paused") is False
                page.locator("#backToMenuBtn").click()
                page.locator("#gameMenuView").wait_for(state="visible", timeout=4000)

            for args in (
                ("frog-fire-rescue", "master", "btn-spray", "btn-foam", 12),
                ("frog-bug-feast", "master", "btn-tongue", "btn-boomerang", 12),
                ("frog-meteor-shower", "master", "btn-wish", "btn-magnet"),
                ("frog-lilypad-hop", "master", "btn-jump", "btn-float"),
                ("frog-fruit-catch", "master", "btn-dash", "btn-magnet"),
                ("frog-ocean-treasure", "master", "btn-boost", "btn-shield"),
                ("frog-monster-quest", "master", "btn-fire", "btn-shield"),
            ):
                verify_new_frog_game(*args)

            # ---- 验证 PvZ2 时空花园玩法、种植、能量豆大招与樱桃炸弹 ----
            page.locator(".game-menu-card[data-game-id='pvz2-garden']").click()
            assert page.locator("#studioApp").get_attribute("data-view") == "play"
            pvz_loc = page.frame_locator("#gameFrame")
            pvz_loc.locator("#startBtn").wait_for(state="visible", timeout=8000)
            pvz_loc.locator("#difficultyPicker .diff-chip[data-diff='master']").click()
            assert "is-selected" in (pvz_loc.locator("#difficultyPicker .diff-chip[data-diff='master']").get_attribute("class") or "")
            pvz_loc.locator("#difficultyPicker .diff-chip[data-diff='normal']").click()
            assert "is-selected" in (pvz_loc.locator("#difficultyPicker .diff-chip[data-diff='normal']").get_attribute("class") or "")
            pvz_loc.locator("#startBtn").click()
            pvz_frm = page.frame(name=None, url="**/pvz2-garden/**")
            assert pvz_frm is not None, "pvz2-garden iframe not found"
            pvz_st0 = pvz_frm.evaluate("window.__CHUAN_GAME_STATE__")
            assert pvz_st0 and pvz_st0.get("phase") == "playing", f"Unexpected pvz2 start state: {pvz_st0}"
            pvz_frm.wait_for_function("() => window.__CHUAN_GAME_STATE__ && window.__CHUAN_GAME_STATE__.assetsLoaded >= 56", timeout=8000)
            assert pvz_loc.locator(".seed-card").count() == 27, (
                f"Expected 27 seed cards (26 plants + shovel), got {pvz_loc.locator('.seed-card').count()}"
            )

            pvz_loc.locator(".seed-card[data-plant='bloomerang']").click()
            pvz_box = pvz_loc.locator("#gameCanvas").bounding_box()
            assert pvz_box, "pvz2 canvas bounding_box missing"
            pvz_loc.locator("#gameCanvas").click(position={"x": pvz_box["width"] * 0.36, "y": pvz_box["height"] * 0.50})
            pvz_loc.locator(".seed-card[data-plant='firelotus']").click()
            pvz_loc.locator("#gameCanvas").click(position={"x": pvz_box["width"] * 0.50, "y": pvz_box["height"] * 0.50})
            pvz_loc.locator(".seed-card[data-plant='iceberg']").click()
            pvz_loc.locator("#gameCanvas").click(position={"x": pvz_box["width"] * 0.64, "y": pvz_box["height"] * 0.50})
            pvz_loc.locator(".seed-card[data-plant='tallnut']").click()
            pvz_loc.locator("#gameCanvas").click(position={"x": pvz_box["width"] * 0.78, "y": pvz_box["height"] * 0.50})
            pvz_st_planted = pvz_frm.evaluate("window.__CHUAN_GAME_STATE__")
            assert pvz_st_planted["plantsCount"] >= 4, f"Expected >= 4 plants placed on lawn: {pvz_st_planted}"

            pvz_loc.locator("#btn-plantfood").dispatch_event("pointerdown", {"pointerId": 31, "clientX": 480, "clientY": 720})
            pvz_loc.locator("#btn-cherry").dispatch_event("pointerdown", {"pointerId": 32, "clientX": 400, "clientY": 720})
            page.wait_for_timeout(600)
            pvz_loc.locator("#btn-plantfood").dispatch_event("pointerup", {"pointerId": 31})
            pvz_loc.locator("#btn-cherry").dispatch_event("pointerup", {"pointerId": 32})

            pvz_st1 = pvz_frm.evaluate("window.__CHUAN_GAME_STATE__")
            assert pvz_st1["frameCount"] > 15, f"pvz2-garden loop stalled: {pvz_st1}"
            pvz_non_uniform = pvz_frm.evaluate(
                """() => {
                    const c = document.getElementById('gameCanvas');
                    const ctx = c.getContext('2d');
                    const d = ctx.getImageData(0, 0, Math.min(c.width, 160), Math.min(c.height, 160)).data;
                    const first = [d[0], d[1], d[2]];
                    for (let i = 4; i < d.length; i += 4) {
                        if (Math.abs(d[i]-first[0]) + Math.abs(d[i+1]-first[1]) + Math.abs(d[i+2]-first[2]) > 18) return true;
                    }
                    return false;
                }"""
            )
            assert pvz_non_uniform, "pvz2-garden canvas looks blank/uniform"
            pvz_loc.locator("#pauseBtn").click()
            pvz_loc.locator("#pauseOverlay").wait_for(state="visible", timeout=3000)
            assert pvz_frm.evaluate("window.__CHUAN_GAME_STATE__ && window.__CHUAN_GAME_STATE__.paused") is True
            pvz_loc.locator("#resumeBtn").click()
            pvz_loc.locator("#pauseOverlay").wait_for(state="hidden", timeout=3000)
            assert pvz_frm.evaluate("window.__CHUAN_GAME_STATE__ && window.__CHUAN_GAME_STATE__.paused") is False
            page.locator("#backToMenuBtn").click()
            page.locator("#gameMenuView").wait_for(state="visible", timeout=4000)

            page.locator(".game-menu-card[data-game-id='frog-star-blaster']").click()
            assert page.locator("#studioApp").get_attribute("data-view") == "play"

            # ---- Test B: 静默更新不触发弹窗/TTS + 川川愿望热更新与 /api/tts 语音播报 ----
            tts_before_silent = len(studio_state.tts_calls)
            silent_ver = dict(static_info["version"])
            silent_ver["build"] = int(silent_ver["build"]) + 1
            silent_ver["version"] = "1.3.2-silentcheck"
            silent_ver["silent"] = True
            silent_ver["announcement"] = ""
            studio_state.set_version_override(silent_ver)

            page.wait_for_function(
                "() => document.getElementById('versionLabel').textContent.includes('1.3.2-silentcheck')",
                timeout=6000,
            )
            page.wait_for_timeout(300)
            assert not page.locator("#updateToast").is_visible(), "Silent update should not show #updateToast"
            assert len(studio_state.tts_calls) == tts_before_silent, (
                f"Silent update should not trigger /api/tts, got {studio_state.tts_calls}"
            )

            next_ver = dict(static_info["version"])
            next_build = int(next_ver["build"]) + 2
            test_announcement = "川川看，热更新和真人语音播报测试成功啦！"
            next_ver["build"] = next_build
            next_ver["version"] = "1.3.2-hotcheck"
            next_ver["silent"] = False
            next_ver["announcement"] = test_announcement
            studio_state.set_version_override(next_ver)

            page.wait_for_function(
                "() => document.getElementById('versionLabel').textContent.includes('1.3.2-hotcheck')",
                timeout=6000,
            )
            page.locator("#updateToast").wait_for(state="visible", timeout=5000)
            assert test_announcement in page.locator("#updateToastMsg").inner_text()
            frame_src = page.locator("#gameFrame").get_attribute("src") or ""
            assert f"b={next_build}" in frame_src, f"Game iframe did not hot-swap to new build: {frame_src}"

            # 等待异步 /api/tts 请求发出，并确认重复轮询只触发 1 次
            deadline = time.time() + 4.0
            while time.time() < deadline:
                if any(test_announcement in call["text"] for call in studio_state.tts_calls):
                    break
                time.sleep(0.1)
            page.evaluate("() => { window.ChuanStudio && window.ChuanStudio.pollNow(); window.ChuanStudio && window.ChuanStudio.pollNow(); }")
            page.wait_for_timeout(300)
            ann_calls = [call for call in studio_state.tts_calls if test_announcement in call["text"]]
            assert len(ann_calls) == 1, (
                f"Expected exact 1 /api/tts call for version announcement, got {ann_calls}"
            )

            # 紧接版本更新播报（默认 180s 跨通道去重窗口内）推入回信，应弹窗但不重复语音播报
            deduped_reply_text = "川川好呀，紧跟热更新的愿望回信不应重复播报！"
            studio_state.add_reply({
                "id": "reply_test_deduped",
                "badgeTitle": "🎉 愿望已实现！",
                "text": deduped_reply_text,
            })
            page.evaluate("() => { if (window.ChuanMailbox) { window.ChuanMailbox.syncNow(); window.ChuanMailbox.syncNow(); } }")
            page.wait_for_function(
                "() => document.getElementById('updateToastMsg')?.innerText.includes('紧跟热更新的愿望回信不应重复播报')",
                timeout=4000,
            )
            page.wait_for_timeout(350)
            deduped_calls = [call for call in studio_state.tts_calls if deduped_reply_text in call["text"]]
            assert len(deduped_calls) == 0, (
                f"Expected 0 /api/tts calls within cross-channel dedupe window, got {deduped_calls}"
            )

            # 放开跨通道去重窗口后测试独立回信：并发调用两次 syncNow 也只触发 1 次 /api/tts 与 1 次播放
            page.evaluate("() => { window.__CHUAN_BROADCAST_DEDUPE_MS = 0; }")
            starts_before_reply = page.evaluate("window.__TEST_AUDIO_STARTS__.length")
            reply_notice_text = "川川好呀，草莓激光炮测试回信已送到！"
            studio_state.add_reply({
                "id": "reply_test_auto",
                "badgeTitle": "🎉 愿望已实现！",
                "text": reply_notice_text,
            })
            page.evaluate("() => { if (window.ChuanMailbox) { window.ChuanMailbox.syncNow(); window.ChuanMailbox.syncNow(); } }")
            page.wait_for_function(
                "() => document.getElementById('updateToastMsg')?.innerText.includes('草莓激光炮测试回信已送到')",
                timeout=4000,
            )
            deadline2 = time.time() + 4.0
            while time.time() < deadline2:
                if any(reply_notice_text in call["text"] for call in studio_state.tts_calls):
                    break
                time.sleep(0.1)
            page.wait_for_function(
                f"() => window.__TEST_AUDIO_STARTS__.length >= {starts_before_reply + 1}",
                timeout=4000,
            )
            page.wait_for_timeout(350)
            reply_calls = [call for call in studio_state.tts_calls if reply_notice_text in call["text"]]
            assert len(reply_calls) == 1, (
                f"Expected exact 1 /api/tts call for new mailbox reply, got {reply_calls}"
            )
            reply_audio_starts = page.evaluate("window.__TEST_AUDIO_STARTS__.length") - starts_before_reply
            assert reply_audio_starts == 1, (
                f"Expected exact 1 audio start for new mailbox reply, got {reply_audio_starts}"
            )
            print("[4/5] Gameplay, pause, back-to-menu, time-machine, hot-reload, auto-reply & /api/tts PASSED.")
            context.close()

            # ---- Test C: 全 iPad 横屏 (1180x820) 大厅菜单 + 清单内全部游戏 ----
            wide_ctx = browser.new_context(viewport={"width": 1180, "height": 820}, has_touch=True)
            wide_page = wide_ctx.new_page()
            attach_error_listeners(wide_page)
            wide_page.goto(base_url + "/", wait_until="networkidle")
            wide_page.wait_for_selector("#gameMenuView")
            assert wide_page.evaluate("document.documentElement.scrollWidth") <= 1180
            for g in static_info["manifest"]["games"]:
                wide_page.goto(f"{base_url}/{g['entry']}", wait_until="networkidle")
                wide_page.wait_for_selector("canvas")
                w_box = wide_page.locator("canvas").bounding_box()
                assert w_box and w_box["width"] >= 800 and w_box["height"] >= 500, f"Unexpected wide canvas box for {g['id']}: {w_box}"
            wide_ctx.close()
            browser.close()
            print(f"[5/5] Wide iPad (1180x820) Menu Hall & all {len(static_info['manifest']['games'])} registered games PASSED.")
    finally:
        server.shutdown()
        server.server_close()

    assert not console_errors, f"Console errors detected: {console_errors}"
    assert not page_errors, f"Page errors detected: {page_errors}"
    assert not http_errors, f"HTTP >= 400 responses detected: {http_errors}"
    print("🎉 ALL SELF-CHECKS PASSED WITH 0 ERRORS!")


def main() -> int:
    info = check_static_and_syntax()
    run_browser_checks(info)
    return 0


if __name__ == "__main__":
    sys.exit(main())
