#!/usr/bin/env python3
"""
scripts/cutout_sprite.py - 游戏美术素材智能抠图与尺寸规范化工具
模式：
  - white:      针对纯白底(#FFFFFF)生成的角色/飞船/陨石/道具，基于边缘连通域泛洪抠图（内部白色高光/眼睛 100% 保留），
                并进行边缘去白边颜色净化 + 紧致裁切居中等比缩放为透明 RGBA PNG。
  - black-glow: 针对纯黑底(#000000)生成的激光/光球/护盾/爆炸光效，基于亮度提取平滑透明发光通道 + 色彩提纯。
  - cover:      针对封面/星空背景/人物头像等满铺插画，居中等比裁切并缩放至指定尺寸 (WxH 或 N)。
"""
import argparse
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage


def parse_size(raw: str) -> tuple[int, int]:
    s = str(raw).lower().strip()
    if "x" in s:
        w_str, h_str = s.split("x", 1)
        return int(w_str), int(h_str)
    n = int(s)
    return n, n


def sample_corner_bg(rgb: np.ndarray) -> np.ndarray:
    h, w, _ = rgb.shape
    patch = max(4, min(16, h // 20, w // 20))
    corners = np.concatenate([
        rgb[:patch, :patch].reshape(-1, 3),
        rgb[:patch, -patch:].reshape(-1, 3),
        rgb[-patch:, :patch].reshape(-1, 3),
        rgb[-patch:, -patch:].reshape(-1, 3),
    ], axis=0)
    return np.median(corners, axis=0)


def process_white_mode(img_rgb: Image.Image, target_w: int, target_h: int) -> Image.Image:
    rgb = np.asarray(img_rgb, dtype=np.float32)
    h, w, _ = rgb.shape
    bg = sample_corner_bg(rgb)

    dist = np.linalg.norm(rgb - bg[None, None, :], axis=2)
    # 候选背景像素：接近背景浅白色
    candidate = dist < 38.0

    # 仅保留与图像四条外边界连通的候选区域，避免把角色眼睛/高光里的白色掏空
    labeled, _ = ndimage.label(candidate)
    border_labels = set()
    border_labels.update(labeled[0, :].tolist())
    border_labels.update(labeled[-1, :].tolist())
    border_labels.update(labeled[:, 0].tolist())
    border_labels.update(labeled[:, -1].tolist())
    border_labels.discard(0)

    if border_labels:
        bg_mask = np.isin(labeled, list(border_labels))
    else:
        bg_mask = candidate

    fg_mask = (~bg_mask).astype(np.float32)

    # 微收缩 1px 并做轻度高斯羽化消除硬锯齿
    kernel = np.ones((3, 3), np.uint8)
    eroded = cv2.erode(fg_mask.astype(np.uint8), kernel, iterations=1).astype(np.float32)
    alpha = cv2.GaussianBlur(eroded, (3, 3), 0.75)
    alpha = np.where(fg_mask > 0.5, alpha, 0.0)
    alpha = np.clip(alpha, 0.0, 1.0)

    # 边缘去白边颜色净化：fg = clamp((rgb - (1 - a) * bg) / max(a, 0.18))
    safe_a = np.maximum(alpha, 0.18)[..., None]
    decontam = (rgb - (1.0 - alpha[..., None]) * bg[None, None, :]) / safe_a
    decontam = np.where(alpha[..., None] > 0.88, rgb, decontam)
    decontam = np.clip(decontam, 0, 255).astype(np.uint8)
    alpha_u8 = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)

    rgba = np.dstack([decontam, alpha_u8])

    # 紧致裁切外框 + 6% 留白居中
    ys, xs = np.where(alpha_u8 > 14)
    if len(xs) > 0 and len(ys) > 0:
        x0, x1 = int(xs.min()), int(xs.max()) + 1
        y0, y1 = int(ys.min()), int(ys.max()) + 1
        cropped = Image.fromarray(rgba[y0:y1, x0:x1], mode="RGBA")
    else:
        cropped = Image.fromarray(rgba, mode="RGBA")

    cw, ch = cropped.size
    inner_w = max(1, int(target_w * 0.88))
    inner_h = max(1, int(target_h * 0.88))
    scale = min(inner_w / cw, inner_h / ch)
    new_w = max(1, int(round(cw * scale)))
    new_h = max(1, int(round(ch * scale)))
    resized = cropped.resize((new_w, new_h), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    paste_x = (target_w - new_w) // 2
    paste_y = (target_h - new_h) // 2
    canvas.paste(resized, (paste_x, paste_y), resized)
    return canvas


def process_black_glow_mode(img_rgb: Image.Image, target_w: int, target_h: int) -> Image.Image:
    rgb = np.asarray(img_rgb, dtype=np.float32)
    max_c = rgb.max(axis=2)
    alpha = np.clip((max_c - 16.0) / 145.0, 0.0, 1.0)
    alpha = cv2.GaussianBlur(alpha, (3, 3), 0.6)

    safe_a = np.maximum(alpha, 0.22)[..., None]
    boosted = np.clip(rgb / safe_a, 0, 255).astype(np.uint8)
    alpha_u8 = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)
    rgba = np.dstack([boosted, alpha_u8])

    ys, xs = np.where(alpha_u8 > 12)
    if len(xs) > 0 and len(ys) > 0:
        x0, x1 = int(xs.min()), int(xs.max()) + 1
        y0, y1 = int(ys.min()), int(ys.max()) + 1
        cropped = Image.fromarray(rgba[y0:y1, x0:x1], mode="RGBA")
    else:
        cropped = Image.fromarray(rgba, mode="RGBA")

    cw, ch = cropped.size
    inner_w = max(1, int(target_w * 0.9))
    inner_h = max(1, int(target_h * 0.9))
    scale = min(inner_w / cw, inner_h / ch)
    new_w = max(1, int(round(cw * scale)))
    new_h = max(1, int(round(ch * scale)))
    resized = cropped.resize((new_w, new_h), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    canvas.paste(resized, ((target_w - new_w) // 2, (target_h - new_h) // 2), resized)
    return canvas


def process_cover_mode(img_rgb: Image.Image, target_w: int, target_h: int) -> Image.Image:
    w, h = img_rgb.size
    target_ratio = target_w / target_h
    src_ratio = w / h

    if src_ratio > target_ratio:
        crop_h = h
        crop_w = int(round(h * target_ratio))
    else:
        crop_w = w
        crop_h = int(round(w / target_ratio))

    left = max(0, (w - crop_w) // 2)
    top = max(0, (h - crop_h) // 2)
    cropped = img_rgb.crop((left, top, left + crop_w, top + crop_h))
    return cropped.resize((target_w, target_h), Image.Resampling.LANCZOS)


def main() -> int:
    parser = argparse.ArgumentParser(description="Cutout and resize game sprites or covers")
    parser.add_argument("--input", required=True, help="Source image path")
    parser.add_argument("--output", required=True, help="Output image path (.png or .jpg)")
    parser.add_argument("--mode", required=True, choices=["white", "black-glow", "cover"])
    parser.add_argument("--size", required=True, help="Target size, e.g. 256 or 640x480")
    args = parser.parse_args()

    src_path = Path(args.input)
    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tw, th = parse_size(args.size)

    img = Image.open(src_path).convert("RGB")
    if args.mode == "white":
        out = process_white_mode(img, tw, th)
        out.save(out_path, format="PNG", optimize=True)
    elif args.mode == "black-glow":
        out = process_black_glow_mode(img, tw, th)
        out.save(out_path, format="PNG", optimize=True)
    else:
        out = process_cover_mode(img, tw, th)
        if out_path.suffix.lower() in (".jpg", ".jpeg"):
            out.save(out_path, format="JPEG", quality=92, optimize=True)
        else:
            out.save(out_path, format="PNG", optimize=True)

    print(f"✅ Processed [{args.mode}] {src_path.name} -> {out_path} ({tw}x{th})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
