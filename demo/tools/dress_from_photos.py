"""Turn a real dress's front and back product photos into the dress assets.

    python3 -m venv .venv && .venv/bin/pip install -r demo/tools/requirements.txt
    .venv/bin/python demo/tools/dress_from_photos.py FRONT BACK

FRONT and BACK are image paths or URLs of the dress seen straight on from the
front and from behind. On-model photos work: a clothing segmentation model
(rembg's u2net_cloth_seg) keeps only the garment. Writes, from the repo root:

    demo/web/textures/dress-front.png          garment cut out (alpha), canonical layout
    demo/web/textures/dress-front-painted.png  the same as paint, for the portrait
    demo/web/textures/dress-back.png
    demo/web/js/dress-profile.js               silhouette for the 3D mesh (web)
    lens/Scripts/DressProfile.ts               the same for the Lens
    lens/Textures/dress-*.png                  copies for Lens Studio

Canonical layout: texture rows run from the top of the fabric (v = 0) to the
hem (v = 1); dress-local x in [-W, W] maps to u in [0, 1]. Each row is shifted
so the fabric is centred, so the dress hangs straight even when the model
stands slightly off-axis.
"""

import argparse
import io
import json
import pathlib
import urllib.request

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = pathlib.Path(__file__).resolve().parents[2]
TEX_H = 2048
SAMPLES = 33  # profile rows
SOLID_BELOW = 0.22  # below this v the fabric has no gaps: fill notches left by arms and hands


def load(src: str) -> Image.Image:
    if src.startswith("http"):
        req = urllib.request.Request(src, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=60) as r:
            return Image.open(io.BytesIO(r.read())).convert("RGB")
    return Image.open(src).convert("RGB")


def garment_mask(img: Image.Image) -> np.ndarray:
    from rembg import new_session, remove

    out = np.asarray(remove(img, session=new_session("u2net_cloth_seg")))
    # The model stacks its classes (upper, lower, full body) vertically.
    h = img.height
    alpha = out[:, :, 3] > 127
    return alpha[0:h] | alpha[h : 2 * h] | alpha[2 * h : 3 * h]


def clean(mask: np.ndarray) -> np.ndarray:
    mask = ndimage.binary_opening(mask, iterations=2)
    labels, n = ndimage.label(mask)
    if n == 0:
        raise SystemExit("no garment found in the photo")
    sizes = ndimage.sum(mask, labels, range(1, n + 1))
    keep = [i + 1 for i, s in enumerate(sizes) if s > 0.02 * sizes.max()]
    return ndimage.binary_fill_holes(np.isin(labels, keep))


def fill_notches(mask: np.ndarray) -> np.ndarray:
    """Arms and hands in front of the dress leave bites out of its sides."""
    out = mask.copy()
    start = int(SOLID_BELOW * mask.shape[0])
    for y in range(start, mask.shape[0]):
        xs = np.where(mask[y])[0]
        if len(xs):
            out[y, xs[0] : xs[-1] + 1] = True
    return out


def colour_filter(img: Image.Image, mask: np.ndarray) -> np.ndarray:
    """The segmentation model lets some skin, straps' background and shoes
    through. Keep pixels whose hue and saturation match the garment's own;
    shading changes value, not hue, so folds survive."""
    hsv = np.asarray(img.convert("HSV")).astype(np.float32)
    hue, sat = hsv[:, :, 0] * (360 / 255), hsv[:, :, 1] / 255
    angle = np.deg2rad(hue[mask])
    garment_hue = np.rad2deg(np.arctan2(np.sin(angle).mean(), np.cos(angle).mean())) % 360
    garment_sat = float(np.median(sat[mask]))
    if garment_sat < 0.25:
        return mask  # white, grey or black garment: hue says nothing
    dh = np.abs((hue - garment_hue + 180) % 360 - 180)
    return mask & (dh < 16) & (sat > 0.6 * garment_sat)


def cutout(img: Image.Image) -> tuple[np.ndarray, np.ndarray]:
    mask = clean(colour_filter(img, clean(garment_mask(img))))
    rows = np.where(mask.any(axis=1))[0]
    cols = np.where(mask.any(axis=0))[0]
    mask = mask[rows[0] : rows[-1] + 1, cols[0] : cols[-1] + 1]
    rgb = np.asarray(img)[rows[0] : rows[-1] + 1, cols[0] : cols[-1] + 1]
    filled = fill_notches(mask)
    # Colour the filled pixels from the nearest real fabric.
    idx = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    rgb = rgb[idx[0], idx[1]]
    return rgb, filled


def row_extents(mask: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Per row: half width and centre offset from the image centre, both in
    units of the garment height."""
    h, w = mask.shape
    half = np.zeros(h)
    centre = np.zeros(h)
    for y in range(h):
        xs = np.where(mask[y])[0]
        if len(xs):
            half[y] = (xs[-1] - xs[0] + 1) / 2 / h
            centre[y] = ((xs[0] + xs[-1]) / 2 - (w - 1) / 2) / h
    good = half > 0
    for arr in (half, centre):
        arr[~good] = np.interp(np.where(~good)[0], np.where(good)[0], arr[good])
    k = max(3, h // 50)
    return ndimage.uniform_filter1d(half, k), ndimage.uniform_filter1d(centre, k)


def canonical(rgb: np.ndarray, mask: np.ndarray, centre: np.ndarray, w_max: float) -> Image.Image:
    """Uniform scale to TEX_H rows; each row shifted so its fabric is centred
    in a canvas 2*w_max*TEX_H wide. Transparent pixels carry the nearest fabric
    colour so filtering at the cut edge doesn't pull in a dark fringe."""
    h, w = mask.shape
    tex_w = int(round(2 * w_max * TEX_H / 8)) * 8
    rgba = Image.fromarray(np.dstack([rgb, (mask * 255).astype(np.uint8)]), "RGBA")
    new_w = max(1, round(w * TEX_H / h))
    src = np.asarray(rgba.resize((new_w, TEX_H), Image.LANCZOS))
    rows = np.clip((np.arange(TEX_H) * h / TEX_H).astype(int), 0, h - 1)
    shift = np.round(-centre[rows] * TEX_H).astype(int)
    a = np.zeros((TEX_H, tex_w, 4), np.uint8)
    x0 = (tex_w - new_w) // 2
    for y in range(TEX_H):
        dst = x0 + shift[y]
        lo, hi = max(0, dst), min(tex_w, dst + new_w)
        if hi > lo:
            a[y, lo:hi] = src[y, lo - dst : hi - dst]
    solid = a[:, :, 3] > 127
    idx = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    out_rgb = a[:, :, :3][idx[0], idx[1]]
    return Image.fromarray(np.dstack([out_rgb, a[:, :, 3]]), "RGBA")


def painted(tex: Image.Image) -> Image.Image:
    """The dress as it sits in the portrait: flattened colour, soft strokes."""
    rgb = tex.convert("RGB").filter(ImageFilter.ModeFilter(11)).filter(ImageFilter.SMOOTH_MORE)
    a = np.asarray(rgb).astype(np.float32)
    rng = np.random.default_rng(7)
    strokes = ndimage.gaussian_filter(rng.normal(0, 1, a.shape[:2]), sigma=(10, 2))
    a = np.clip(a * (1 + 0.08 * strokes[..., None]), 0, 255)
    a = np.round(a / 10) * 10
    return Image.fromarray(np.dstack([a.astype(np.uint8), np.asarray(tex)[:, :, 3]]), "RGBA")


def fabric_top(mask: np.ndarray) -> float:
    """Where the fabric starts at the centre column, as a fraction of height."""
    c = mask.shape[1] // 2
    ys = np.where(mask[:, c - 3 : c + 4].any(axis=1))[0]
    return float(ys[0] / mask.shape[0]) if len(ys) else 0.0


def write_profile(half: np.ndarray, w_max: float, back_top: float) -> None:
    v = np.linspace(0, 1, SAMPLES)
    rows = np.clip((v * (len(half) - 1)).round().astype(int), 0, len(half) - 1)
    hw = np.maximum(half[rows], 0.015)
    # Depth: a bodice is flatter than it is wide; a skirt is rounder.
    depth = hw * (0.6 + 0.25 * np.clip((v - 0.3) / 0.3, 0, 1))
    profile = [[round(float(a), 4), round(float(b), 4), round(float(c), 4)] for a, b, c in zip(v, hw, depth)]
    data = {"W": round(w_max, 4), "BACK_TOP": round(back_top, 4), "PROFILE": profile}
    header = (
        "// Generated by demo/tools/dress_from_photos.py from the product photos. Do not edit.\n"
        "// PROFILE rows: [v, half width, half depth], in units of the dress height.\n"
    )
    (ROOT / "demo/web/js/dress-profile.js").write_text(header + "".join(f"export const {k} = {json.dumps(x)};\n" for k, x in data.items()))
    types = {"W": "number", "BACK_TOP": "number", "PROFILE": "number[][]"}
    (ROOT / "lens/Scripts/DressProfile.ts").write_text(header + "".join(f"export const {k}: {types[k]} = {json.dumps(x)};\n" for k, x in data.items()))


def align_to(rgb: np.ndarray, mask: np.ndarray, height: int) -> tuple[np.ndarray, np.ndarray]:
    """Crop or pad the top so the garment is `height` rows tall, hem at the
    bottom. Both photos come from the same studio set-up, so equal pixel
    scale and a shared hem line put the front and back on the same body."""
    h = mask.shape[0]
    if h >= height:
        return rgb[h - height :], mask[h - height :]
    pad = height - h
    return (
        np.concatenate([np.zeros((pad, *rgb.shape[1:]), rgb.dtype), rgb]),
        np.concatenate([np.zeros((pad, mask.shape[1]), bool), mask]),
    )


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("front")
    p.add_argument("back")
    args = p.parse_args()

    front_rgb, front_mask = cutout(load(args.front))
    back_rgb, back_mask = align_to(*cutout(load(args.back)), front_mask.shape[0])
    front_half, front_centre = row_extents(front_mask)
    back_half, back_centre = row_extents(back_mask)
    half = np.maximum(front_half, back_half)
    w_max = float(half.max()) * 1.04

    out = ROOT / "demo/web/textures"
    out.mkdir(parents=True, exist_ok=True)
    front = canonical(front_rgb, front_mask, front_centre, w_max)
    back = canonical(back_rgb, back_mask, back_centre, w_max)
    front.save(out / "dress-front.png", optimize=True)
    back.save(out / "dress-back.png", optimize=True)
    painted(front).save(out / "dress-front-painted.png", optimize=True)
    for name in ["dress-front.png", "dress-back.png", "dress-front-painted.png"]:
        (ROOT / "lens/Textures" / name).write_bytes((out / name).read_bytes())
    write_profile(half, w_max, fabric_top(back_mask))
    print(f"W={w_max:.3f} texture {front.size} back fabric top v={fabric_top(back_mask):.3f}")


if __name__ == "__main__":
    main()
