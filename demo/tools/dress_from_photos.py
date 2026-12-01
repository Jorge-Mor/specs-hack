"""Turn each dress's front and back product photos into its gallery assets.

    python3 -m venv .venv && .venv/bin/pip install -r demo/tools/requirements.txt
    .venv/bin/python demo/tools/dress_from_photos.py            # every dress in demo/catalog.json
    .venv/bin/python demo/tools/dress_from_photos.py sofia nora # just these

Reads `photos.front` and `photos.back` (paths or URLs of the dress seen straight
on, from the front and from behind) for each dress in demo/catalog.json.
On-model photos work: a clothing segmentation model (rembg's u2net_cloth_seg)
keeps the garment and a person model (u2net_human_seg) keeps the wearer for the
portrait. Writes, from the repo root:

    demo/web/dresses/<id>/front.png    garment cut out (alpha), canonical layout
    demo/web/dresses/<id>/painted.png  the same as paint, for the portrait
    demo/web/dresses/<id>/back.png
    demo/web/dresses/<id>/figure.png   the wearer around the dress (hair, skin,
                                       shoes) as paint; the dress area is empty
    demo/web/dresses/<id>/shape.json   silhouette and figure placement
    lens/Textures/<id>/{front,back,painted}.png  copies for Lens Studio
    lens/Scripts/DressShapes.ts        every shape.json, for the Lens

Canonical layout: texture rows run from the top of the fabric (v = 0) to the
hem (v = 1); dress-local x in [-W, W] maps to u in [0, 1]. Each row is shifted
so the fabric is centred, so the dress hangs straight even when the model
stands slightly off-axis. Dress-local units are the garment's height.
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
FIGURE_H = 1400  # figure.png height: the portrait paints the wearer ~0.9 m tall at 1 px/mm
SAMPLES = 33  # profile rows
SOLID_BELOW = 0.22  # below this v, narrow notches (hands, a slit) are filled with fabric
NOTCH = 0.09  # widest gap (garment heights) that counts as a notch, not a gap between arm and body


def load(src: str) -> Image.Image:
    if src.startswith("http"):
        req = urllib.request.Request(src, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=60) as r:
            return Image.open(io.BytesIO(r.read())).convert("RGB")
    return Image.open(src).convert("RGB")


_sessions = {}


def segment(img: Image.Image, model: str) -> np.ndarray:
    from rembg import new_session, remove

    if model not in _sessions:
        _sessions[model] = new_session(model)
    alpha = np.asarray(remove(img, session=_sessions[model]))[:, :, 3] > 127
    if model == "u2net_cloth_seg":
        # The model stacks its classes (upper, lower, full body) vertically.
        h = img.height
        return alpha[0:h] | alpha[h : 2 * h] | alpha[2 * h : 3 * h]
    return alpha


def clean(mask: np.ndarray) -> np.ndarray:
    mask = ndimage.binary_opening(mask, iterations=2)
    labels, n = ndimage.label(mask)
    if n == 0:
        raise SystemExit("nothing found in the photo")
    sizes = ndimage.sum(mask, labels, range(1, n + 1))
    keep = [i + 1 for i, s in enumerate(sizes) if s > 0.02 * sizes.max()]
    return ndimage.binary_fill_holes(np.isin(labels, keep))


def fill_notches(mask: np.ndarray) -> np.ndarray:
    """Hands in front of the dress and a leg in a slit leave narrow bites out
    of it; fill those. Wider gaps, between a sleeve and the body, stay open."""
    out = mask.copy()
    h = mask.shape[0]
    widest = NOTCH * h
    for y in range(int(SOLID_BELOW * h), h):
        xs = np.where(mask[y])[0]
        if len(xs) < 2:
            continue
        for g in np.where(np.diff(xs) > 1)[0]:
            if xs[g + 1] - xs[g] - 1 <= widest:
                out[y, xs[g] : xs[g + 1]] = True
    return out


def colour_filter(img: Image.Image, mask: np.ndarray) -> np.ndarray:
    """On a plain-coloured dress the segmentation model lets some skin, straps
    and shoes through. Keep pixels whose hue and saturation match the
    garment's own; shading changes value, not hue, so folds survive. A print,
    or black, white or grey fabric, would lose real fabric this way: if the
    filter would drop more than a small fringe, keep the mask as it is."""
    hsv = np.asarray(img.convert("HSV")).astype(np.float32)
    hue, sat = hsv[:, :, 0] * (360 / 255), hsv[:, :, 1] / 255
    angle = np.deg2rad(hue[mask])
    weight = sat[mask]
    garment_hue = np.rad2deg(np.arctan2((np.sin(angle) * weight).sum(), (np.cos(angle) * weight).sum())) % 360
    garment_sat = float(np.median(sat[mask]))
    if garment_sat < 0.25:
        return mask
    dh = np.abs((hue - garment_hue + 180) % 360 - 180)
    kept = mask & (dh < 16) & (sat > 0.6 * garment_sat)
    return kept if kept.sum() > 0.85 * mask.sum() else mask


def studio_background(img: Image.Image) -> np.ndarray:
    """The studio backdrop: grey like the corners, or lit or shaded versions
    of it (near-neutral and not much darker), e.g. between an arm and the
    body. Hair and black shoes are darker; skin is more saturated."""
    a = np.asarray(img).astype(np.float32)
    k = max(8, img.height // 40)
    corners = np.concatenate([a[:k, :k], a[:k, -k:], a[-k:, :k], a[-k:, -k:]]).reshape(-1, 3)
    ref = np.median(corners, axis=0)
    near = np.linalg.norm(a - ref, axis=2) < 22
    hsv = np.asarray(img.convert("HSV")).astype(np.float32)
    neutral = (hsv[:, :, 1] < 0.1 * 255) & (hsv[:, :, 2] > ref.max() - 70)
    return near | neutral


def skin_distance(img: Image.Image, skin_ref: np.ndarray) -> np.ndarray | None:
    """Per pixel, how far its colour is from the wearer's own skin (sampled
    where skin_ref is set: arms, face), as a squared Mahalanobis distance in
    CbCr. None when there is too little bare skin to sample."""
    ycc = np.asarray(img.convert("YCbCr")).astype(np.float32)
    ref = skin_ref & (ycc[:, :, 0] > 60)  # not hair
    if ref.sum() < 500:
        return None
    c = ycc[:, :, 1:][ref]
    mu, inv = c.mean(axis=0), np.linalg.inv(np.cov(c.T) + np.eye(2))
    d = ycc[:, :, 1:] - mu
    d2 = np.einsum("...i,ij,...j->...", d, inv, d)
    d2[ycc[:, :, 0] <= 40] = np.inf  # deep shadow says nothing
    return d2


def skin_blobs(garment: np.ndarray, skin_d2: np.ndarray | None) -> np.ndarray:
    """Bare skin the clothing model took for fabric, such as a leg in a slit:
    blobs coloured like the wearer's own skin that reach the garment's edge.
    Skin-toned bits of a print sit inside the fabric and stay."""
    if skin_d2 is None:
        return np.zeros_like(garment)
    cand = garment & (skin_d2 < 4)
    labels, n = ndimage.label(cand)
    if n == 0:
        return cand
    edge = garment & ndimage.binary_dilation(~garment, iterations=3)
    sizes = ndimage.sum(cand, labels, range(1, n + 1))
    touches = ndimage.maximum(edge, labels, range(1, n + 1))
    keep = [i + 1 for i in range(n) if touches[i] and sizes[i] > 0.002 * garment.sum()]
    return ndimage.binary_closing(np.isin(labels, keep), iterations=2) & garment


class Cutout:
    """The garment cropped to its bounding box, plus where that box sits in
    the photo (row0, col0); the wearer (person) and studio backdrop masks
    over the whole photo."""

    def __init__(self, img: Image.Image):
        self.background = studio_background(img)
        self.person = clean(segment(img, "u2net_human_seg")) & ~self.background
        cloth = clean(colour_filter(img, clean(segment(img, "u2net_cloth_seg"))))
        skin_ref = self.person & ~ndimage.binary_dilation(cloth, iterations=8)
        self.skin_d2 = skin_distance(img, skin_ref)
        self.skin = skin_blobs(cloth, self.skin_d2)
        full = clean(cloth & ~self.skin)
        rows = np.where(full.any(axis=1))[0]
        cols = np.where(full.any(axis=0))[0]
        self.full = full
        self.row0, self.col0 = int(rows[0]), int(cols[0])
        mask = full[rows[0] : rows[-1] + 1, cols[0] : cols[-1] + 1]
        rgb = np.asarray(img)[rows[0] : rows[-1] + 1, cols[0] : cols[-1] + 1]
        self.mask = fill_notches(mask)
        # Colour the filled pixels from the nearest real fabric.
        idx = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
        self.rgb = rgb[idx[0], idx[1]]

    def align_to(self, height: int) -> None:
        """Crop or pad the top so the garment is `height` rows tall, hem at
        the bottom. Both photos come from the same studio set-up, so equal
        pixel scale and a shared hem line put the front and back on the same
        body."""
        h = self.mask.shape[0]
        if h >= height:
            self.rgb, self.mask = self.rgb[h - height :], self.mask[h - height :]
        else:
            pad = height - h
            self.rgb = np.concatenate([np.zeros((pad, *self.rgb.shape[1:]), self.rgb.dtype), self.rgb])
            self.mask = np.concatenate([np.zeros((pad, self.mask.shape[1]), bool), self.mask])
        self.row0 += h - height


def row_extents(mask: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Per row, in units of the garment height: half width about the row's
    centre, the centre's offset from the crop centre, and the half width of
    the run at the centre (the body, without sleeves hanging beside it).
    The centre follows a smooth curve down the garment (the model's lean),
    not each row's own middle, which jumps with every hand and fold and would
    zigzag stripes."""
    h, w = mask.shape
    left = np.full(h, np.nan)
    right = np.full(h, np.nan)
    core = np.zeros(h)
    for y in range(h):
        xs = np.where(mask[y])[0]
        if not len(xs):
            continue
        left[y], right[y] = xs[0], xs[-1]
        mid = (xs[0] + xs[-1]) / 2
        runs = np.split(xs, np.where(np.diff(xs) > 1)[0] + 1)
        best = min(runs, key=lambda r: 0 if r[0] <= mid <= r[-1] else min(abs(r[0] - mid), abs(r[-1] - mid)))
        core[y] = (best[-1] - best[0] + 1) / 2 / h
    good = ~np.isnan(left)
    ys = np.arange(h)
    mid = np.polyval(np.polyfit(ys[good], (left[good] + right[good]) / 2, 2), ys)
    half = np.zeros(h)
    half[good] = (np.maximum(mid[good] - left[good], right[good] - mid[good]) + 0.5) / h
    for arr in (half, core):
        arr[~good] = np.interp(ys[~good], ys[good], arr[good])
    k = max(3, h // 50)
    return ndimage.uniform_filter1d(half, k), (mid - (w - 1) / 2) / h, ndimage.uniform_filter1d(core, k)


def bleed(a: np.ndarray) -> Image.Image:
    """Transparent pixels take the nearest solid pixel's colour, so filtering
    at a cut edge doesn't pull in a dark fringe."""
    solid = a[:, :, 3] > 127
    idx = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    return Image.fromarray(np.dstack([a[:, :, :3][idx[0], idx[1]], a[:, :, 3]]), "RGBA")


def canonical(rgb: np.ndarray, mask: np.ndarray, centre: np.ndarray, w_max: float) -> Image.Image:
    """Uniform scale to TEX_H rows; each row shifted so its fabric is centred
    in a canvas 2*w_max*TEX_H wide."""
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
    return bleed(a)


def painted(tex: Image.Image) -> Image.Image:
    """As it sits in the portrait: flattened colour, soft strokes."""
    size = max(3, round(tex.height / 186)) | 1
    rgb = tex.convert("RGB").filter(ImageFilter.ModeFilter(size)).filter(ImageFilter.SMOOTH_MORE)
    a = np.asarray(rgb).astype(np.float32)
    rng = np.random.default_rng(7)
    strokes = ndimage.gaussian_filter(rng.normal(0, 1, a.shape[:2]), sigma=(tex.height / 205, tex.height / 1024))
    a = np.clip(a * (1 + 0.03 * strokes[..., None] / strokes.std()), 0, 255)
    a = np.round(a / 10) * 10
    return Image.fromarray(np.dstack([a.astype(np.uint8), np.asarray(tex)[:, :, 3]]), "RGBA")


def figure(img: Image.Image, cut: Cutout, centre: np.ndarray) -> tuple[Image.Image, dict, dict]:
    """The wearer minus the dress, in dress-local units, straightened row by
    row like the dress. Returns the image, its rect {x0, x1, v0, v1} and the
    head {x, v, r} (where the portrait paints the apple)."""
    h, cw = cut.mask.shape
    person = cut.person | cut.skin
    body = person & ~ndimage.binary_dilation(cut.full, iterations=6)
    rows = np.where(person.any(axis=1))[0]
    p0, p1 = int(rows[0]), int(rows[-1])
    # Dress-local x of each photo column, before straightening.
    crop_mid = cut.col0 + (cw - 1) / 2
    ys = np.arange(p0, p1 + 1)
    shift = -centre[np.clip(ys - cut.row0, 0, h - 1)] * h  # pixels, per row
    xs_all = np.where(person[p0 : p1 + 1].any(axis=0))[0]
    lo = int(np.floor(xs_all[0] - crop_mid + shift.min())) - 2
    hi = int(np.ceil(xs_all[-1] - crop_mid + shift.max())) + 2
    a = np.zeros((p1 - p0 + 1, hi - lo, 4), np.uint8)
    src = np.asarray(img)
    for i, y in enumerate(ys):
        dst = int(round(-crop_mid + shift[i])) - lo  # where photo column 0 lands
        sl, sh = max(0, -dst), min(src.shape[1], a.shape[1] - dst)
        if sh > sl:
            a[i, sl + dst : sh + dst, :3] = src[y, sl:sh]
            a[i, sl + dst : sh + dst, 3] = body[y, sl:sh] * 255
    tex = bleed(a)
    scale = FIGURE_H / tex.height
    tex = painted(tex.resize((max(1, round(tex.width * scale)), FIGURE_H), Image.LANCZOS))
    rect = {"x0": lo / h, "x1": hi / h, "v0": (p0 - cut.row0) / h, "v1": (p1 + 1 - cut.row0) / h}
    # Head: where the face is, i.e. skin-coloured pixels in the top eighth of
    # the figure (big hair would put a head-shaped guess too high); without
    # bare skin to go on, a head an eighth of the figure, at the top.
    tall = p1 - p0 + 1
    band = slice(p0, p0 + int(0.125 * tall))
    face = person[band] & ~cut.full[band]
    if cut.skin_d2 is not None:
        face &= cut.skin_d2[band] < 6
    if cut.skin_d2 is not None and face.sum() > 200:
        fy, fx = np.argwhere(face).mean(axis=0)
        fy += p0
    else:
        fy = p0 + 0.065 * tall
        fx = np.where(person[p0 : p0 + int(0.1 * tall)])[1].mean()
    head_x = (fx - crop_mid + shift[int(fy) - p0]) / h
    head = {"x": head_x, "v": (fy - cut.row0) / h, "r": 0.06 * tall / h}
    return tex, rect, head


def fabric_top(mask: np.ndarray) -> float:
    """Where the fabric starts at the centre column, as a fraction of height."""
    c = mask.shape[1] // 2
    ys = np.where(mask[:, c - 3 : c + 4].any(axis=1))[0]
    return float(ys[0] / mask.shape[0]) if len(ys) else 0.0


def profile(half: np.ndarray, core: np.ndarray) -> list:
    v = np.linspace(0, 1, SAMPLES)
    rows = np.clip((v * (len(half) - 1)).round().astype(int), 0, len(half) - 1)
    hw = np.maximum(half[rows], 0.015)
    # Depth follows the body, not sleeves beside it: a bodice is flatter than
    # it is wide, a skirt rounder.
    depth = np.minimum(np.maximum(core[rows], 0.015) * (0.6 + 0.25 * np.clip((v - 0.3) / 0.3, 0, 1)), hw)
    return [[round(float(a), 4), round(float(b), 4), round(float(c), 4)] for a, b, c in zip(v, hw, depth)]


def build(dress: dict) -> None:
    did = dress["id"]
    print(f"{did}: cutting out {dress['photos']['front']}")
    front_img = load(dress["photos"]["front"])
    front = Cutout(front_img)
    back = Cutout(load(dress["photos"]["back"]))
    back.align_to(front.mask.shape[0])
    front_half, front_centre, front_core = row_extents(front.mask)
    back_half, back_centre, back_core = row_extents(back.mask)
    half = np.maximum(front_half, back_half)
    core = np.maximum(front_core, back_core)
    w_max = float(half.max()) * 1.04

    out = ROOT / "demo/web/dresses" / did
    out.mkdir(parents=True, exist_ok=True)
    front_tex = canonical(front.rgb, front.mask, front_centre, w_max)
    front_tex.save(out / "front.png", optimize=True)
    canonical(back.rgb, back.mask, back_centre, w_max).save(out / "back.png", optimize=True)
    painted(front_tex).save(out / "painted.png", optimize=True)
    fig, rect, head = figure(front_img, front, front_centre)
    fig.save(out / "figure.png", optimize=True)

    shape = {
        "W": round(w_max, 4),
        "BACK_TOP": round(fabric_top(back.mask), 4),
        "PROFILE": profile(half, core),
        "FIGURE": {k: round(x, 4) for k, x in rect.items()},
        "HEAD": {k: round(float(x), 4) for k, x in head.items()},
    }
    (out / "shape.json").write_text(json.dumps(shape, separators=(",", ":")) + "\n")
    # The Lens gets the dress itself; its portrait (which has the figure
    # painted in) comes from demo/web/export.html.
    lens = ROOT / "lens/Textures" / did
    lens.mkdir(parents=True, exist_ok=True)
    for name in ["front.png", "back.png", "painted.png"]:
        (lens / name).write_bytes((out / name).read_bytes())
    print(f"{did}: W={w_max:.3f} figure v {rect['v0']:.2f}..{rect['v1']:.2f} back top {shape['BACK_TOP']:.3f}")


def write_lens_shapes(ids: list[str]) -> None:
    shapes = {i: json.loads((ROOT / "demo/web/dresses" / i / "shape.json").read_text()) for i in ids}
    body = "".join(f"  {json.dumps(i)}: {json.dumps(s, separators=(',', ':'))},\n" for i, s in shapes.items())
    (ROOT / "lens/Scripts/DressShapes.ts").write_text(
        "// Generated by demo/tools/dress_from_photos.py from the product photos. Do not edit.\n"
        "// PROFILE rows: [v, half width, half depth], in units of the dress height.\n"
        "export interface DressShapeData {\n"
        "  W: number;\n  BACK_TOP: number;\n  PROFILE: number[][];\n"
        "  FIGURE: { x0: number; x1: number; v0: number; v1: number };\n"
        "  HEAD: { x: number; v: number; r: number };\n}\n\n"
        f"export const SHAPES: {{ [id: string]: DressShapeData }} = {{\n{body}}};\n"
    )


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("ids", nargs="*", help="dress ids from the catalog (default: all)")
    p.add_argument("--catalog", default=str(ROOT / "demo/catalog.json"))
    args = p.parse_args()

    dresses = json.loads(pathlib.Path(args.catalog).read_text())["dresses"]
    unknown = set(args.ids) - {d["id"] for d in dresses}
    if unknown:
        raise SystemExit(f"not in the catalog: {', '.join(sorted(unknown))}")
    for d in dresses:
        if not args.ids or d["id"] in args.ids:
            build(d)
    write_lens_shapes([d["id"] for d in dresses if (ROOT / "demo/web/dresses" / d["id"] / "shape.json").exists()])


if __name__ == "__main__":
    main()
