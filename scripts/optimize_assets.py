#!/usr/bin/env python3
"""
scripts/optimize_assets.py - 《🐸 川川游戏造梦工坊》素材压缩与去重工具
1. 将大体积封面、宇宙背景、魔法师头像及双游戏共用的护盾/爆炸特效转为轻量 WebP（保留旧 PNG/JPG 以兼容时光机历史快照）；
2. 对 PWA 桌面图标 PNG 执行无损压缩优化；
3. 打印详细前后体积对比统计。
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent

WEBP_JOBS = [
    ("games/blackhole-voyage/assets/cover.png", "games/blackhole-voyage/assets/cover.webp", 82),
    ("games/frog-star-blaster/assets/cover.png", "games/frog-star-blaster/assets/cover.webp", 82),
    ("games/frog-star-blaster/assets/bg_space.jpg", "games/frog-star-blaster/assets/bg_space.webp", 80),
    ("games/blackhole-voyage/assets/bg_cosmos.jpg", "games/blackhole-voyage/assets/bg_cosmos.webp", 80),
    ("shared/assets/magician_avatar.png", "shared/assets/magician_avatar.webp", 85),
    ("games/frog-star-blaster/assets/vfx_shield.png", "shared/assets/vfx_shield.webp", 85),
    ("games/frog-star-blaster/assets/vfx_explosion.png", "shared/assets/vfx_explosion.webp", 85),
]

PNG_OPTIMIZE_JOBS = [
    "icon-512.png",
    "icon-192.png",
    "apple-touch-icon.png",
]


def fmt_kb(n: int) -> str:
    return f"{n / 1024:.1f} KB"


def main() -> int:
    total_src = 0
    total_dst = 0

    print("=== WebP 转换与公共特效去重 ===")
    for src_rel, dst_rel, quality in WEBP_JOBS:
        src = ROOT / src_rel
        dst = ROOT / dst_rel
        if not src.is_file():
            raise FileNotFoundError(f"Missing source asset: {src_rel}")
        dst.parent.mkdir(parents=True, exist_ok=True)
        src_bytes = src.stat().st_size
        with Image.open(src) as img:
            mode = "RGBA" if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info) else "RGB"
            out_img = img.convert(mode)
            out_img.save(dst, format="WEBP", quality=quality, method=6)
        dst_bytes = dst.stat().st_size
        total_src += src_bytes
        total_dst += dst_bytes
        pct = (1.0 - dst_bytes / max(1, src_bytes)) * 100.0
        print(f"  {src_rel} ({fmt_kb(src_bytes)}) -> {dst_rel} ({fmt_kb(dst_bytes)}) [-{pct:.1f}%]")

    print("\n=== PWA 桌面图标无损压缩 ===")
    for rel in PNG_OPTIMIZE_JOBS:
        p = ROOT / rel
        if not p.is_file():
            raise FileNotFoundError(f"Missing PNG icon: {rel}")
        before = p.stat().st_size
        with Image.open(p) as img:
            tmp = p.with_suffix(".opt.png")
            img.save(tmp, format="PNG", optimize=True)
        after_tmp = tmp.stat().st_size
        if after_tmp < before:
            tmp.replace(p)
            after = after_tmp
        else:
            tmp.unlink(missing_ok=True)
            after = before
        total_src += before
        total_dst += after
        pct = (1.0 - after / max(1, before)) * 100.0
        print(f"  {rel}: {fmt_kb(before)} -> {fmt_kb(after)} [-{pct:.1f}%]")

    saved = total_src - total_dst
    pct_all = (saved / max(1, total_src)) * 100.0
    print(f"\n总体积对比: {fmt_kb(total_src)} -> {fmt_kb(total_dst)} (共节省 {fmt_kb(saved)}, -{pct_all:.1f}%)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
