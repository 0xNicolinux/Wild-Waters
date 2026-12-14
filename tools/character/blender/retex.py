"""Re-dye MakeHuman clothes textures for the fishers, keeping their folds and seams (shading from the
original, blurred so its own pattern goes away). Run: .venv/bin/python -I tools/character/blender/retex.py
Writes tools/character/blender/tex/*.png, which fisher_mpfb.py puts on the clothes before export."""
import os
import numpy as np
from PIL import Image, ImageFilter

MPFB = os.path.expanduser('~/.config/blender/5.2/extensions/.user/blender_org/mpfb/data/clothes/')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tex')
N = 1024


def shading(path, blur):
    """luminance of the original texture, blurred, normalised around 1"""
    im = Image.open(path).convert('RGB').resize((N, N), Image.LANCZOS).filter(ImageFilter.GaussianBlur(blur))
    a = np.asarray(im, np.float32) / 255
    lum = a @ np.array([0.3, 0.55, 0.15], np.float32)
    used = lum[lum > 0.06]                       # the black background of the atlas does not count
    return lum / max(np.median(used) if used.size else 1.0, 1e-3)


def srgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255


def plaid(base, dark, light, cells=17, seed=0):
    """flannel: wide dark bands both ways (darker where they cross) and thin light lines, slight weave noise"""
    y, x = np.mgrid[0:N, 0:N].astype(np.float32) / N
    def band(u, w):
        d = np.abs(((u * cells) % 1.0) - 0.5)
        return np.clip((d - (0.5 - w)) / 0.03 + 0.5, 0, 1)
    a, b = band(x, 0.18), band(y, 0.18)
    t = (0.55 * a + 0.55 * b - 0.25 * a * b)[..., None]
    col = base * (1 - t) + dark * t
    thin = np.clip(band(x + 0.5 / cells, 0.03) + band(y + 0.5 / cells, 0.03), 0, 1)[..., None] * (1 - np.maximum(a, b)[..., None])
    col = col * (1 - 0.45 * thin) + light * 0.45 * thin
    rng = np.random.default_rng(seed)
    weave = 1 + 0.06 * (rng.random((N, N)) - 0.5)
    return col * weave[..., None]


def save(name, rgb, shade, alpha=None):
    out = np.clip(rgb * shade[..., None], 0, 1)
    im = Image.fromarray((out * 255).astype(np.uint8), 'RGB')
    if alpha is not None:
        im.putalpha(alpha)
    im.save(os.path.join(OUT, name + '.png'))


def outfit(name, shirt, stripe, check, pants, seed):
    """male_casualsuit03 (used on both bodies): denim pixels become canvas trousers, the rest flannel"""
    src = MPFB + 'male_casualsuit03/male_casualsuit03_diffuse.png'
    a = np.asarray(Image.open(src).convert('RGB').resize((N, N), Image.LANCZOS), np.float32) / 255
    denim = np.clip(((a[..., 2] - a[..., 0]) + 0.01) / 0.05, 0, 1) * (a.max(-1) > 0.08)
    denim = np.asarray(Image.fromarray((denim * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5)), np.float32)[..., None] / 255
    sh_shirt, sh_pants = shading(src, 5), shading(src, 2.2)
    top = plaid(srgb(shirt), srgb(stripe), srgb(check), seed=seed) * sh_shirt[..., None]
    canvas = srgb(pants) * (1 + 0.05 * (np.random.default_rng(seed + 9).random((N, N, 1)) - 0.5))
    bottom = canvas * np.clip(0.55 + 0.45 * sh_pants, 0.45, 1.25)[..., None]
    out = np.clip(top * (1 - denim) + bottom * denim, 0, 1)
    Image.fromarray((out * 255).astype(np.uint8), 'RGB').save(os.path.join(OUT, name + '.png'))


def stubble(name, skin, strength=0.55):
    """a short beard painted into the face of the skin atlas (MakeHuman's head is laid on its side there:
    crown to the left, chin to the right)"""
    SK = os.path.expanduser('~/.config/blender/5.2/extensions/.user/blender_org/mpfb/data/skins/')
    im = Image.open(SK + skin).convert('RGB')
    M = im.size[0]
    a = np.asarray(im, np.float32) / 255
    y, x = np.mgrid[0:M, 0:M].astype(np.float32) / M
    def ell(cx, cy, rx, ry):
        return np.clip(1.4 - np.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2) * 1.4, 0, 1) ** 0.6
    # below a line from under the nose (centre) up to the front of the ears (sides), so it meets the sideburns
    jaw = ell(0.925, 0.515, 0.080, 0.165) * np.clip((x - (0.873 - 0.11 * np.abs(y - 0.515))) / 0.010, 0, 1)
    burns = 0
    neck = ell(0.985, 0.515, 0.03, 0.11)
    lips = ell(0.906, 0.518, 0.0095, 0.031)
    mask = np.clip(jaw + burns + neck * 0.6, 0, 1) * (1 - np.clip(lips * 3.0, 0, 1))
    rng = np.random.default_rng(3)
    dots = np.asarray(Image.fromarray((rng.random((M, M)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7)), np.float32) / 255
    hair = np.clip((dots - 0.42) * 3.0, 0, 1)
    k = (mask * (0.55 + 0.45 * hair) * strength)[..., None]
    out = a * (1 - k) + np.array([0.16, 0.12, 0.10], np.float32) * k
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8), 'RGB').save(os.path.join(OUT, name + '.png'))


def main():
    os.makedirs(OUT, exist_ok=True)
    outfit('outfit_m', '#a8392a', '#2a2730', '#e6cf9a', '#8b7554', 0)
    outfit('outfit_f', '#3a6f94', '#1c2433', '#e9e4d2', '#4a5a42', 1)
    sh = shading(MPFB + 'shoes03/shoes03_diffuse.png', 1.5)
    save('boots_m', np.broadcast_to(srgb('#2f4d3c'), (N, N, 3)), sh)
    save('boots_f', np.broadcast_to(srgb('#c8941c'), (N, N, 3)), sh)
    # vest and hat canvas: the shirt's folds (same UVs: the vest is cut from the shirt) under a plain dye
    src = MPFB + 'male_casualsuit03/male_casualsuit03_diffuse.png'
    sh = np.clip(0.6 + 0.4 * shading(src, 6), 0.5, 1.2)
    rng = np.random.default_rng(5)
    grain = 1 + 0.07 * (np.asarray(Image.fromarray((rng.random((N, N)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255 - 0.5)
    # the vest has its own UVs (u round the body, v up): plain canvas, a darker edge band at hem and top
    vv = (np.arange(N, dtype=np.float32) / N)[::-1][:, None]
    edge = ((vv < 0.025) | (vv > 0.975)).astype(np.float32)
    flat = np.ones((N, N), np.float32) * (1 - 0.25 * edge)
    save('vest_m', srgb('#6d7443') * grain[..., None], flat)
    save('vest_f', srgb('#c4ae82') * grain[..., None], flat)
    # hats: lathed in fisher_mpfb.make_hat with v going up the profile; the band sits at v 0.30-0.42
    v = (np.arange(N, dtype=np.float32) / N)[::-1][:, None, None]       # image rows run top-down, v bottom-up
    band = ((v > 0.30) & (v < 0.42)).astype(np.float32)
    stitch = (np.abs(((v * 34) % 1.0) - 0.5) < 0.06).astype(np.float32) * (v < 0.25)   # rows of stitching on the brim
    for k, cloth, tape in (('m', '#a08f60', '#4a3a28'), ('f', '#2f6f8f', '#e7e2d6')):
        col = srgb(cloth) * (1 - band) + srgb(tape) * band
        col = col * (1 - 0.18 * stitch)
        save('hat_' + k, col * grain[..., None], np.ones((N, N), np.float32))
    stubble('skin_m', 'young_caucasian_male/young_lightskinned_male_diffuse.png')


if __name__ == '__main__':
    main()
