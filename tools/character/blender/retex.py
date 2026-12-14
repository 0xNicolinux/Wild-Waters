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
    # the vest has its own UVs (u round the body from the left front edge, v up from the hem): canvas with a
    # trim band on the edges, top-stitching, and pockets with flaps and a button painted in (fisher_mpfb VEST_POCKETS)
    uu = (np.arange(N, dtype=np.float32) / N)[None, :]
    vv = (np.arange(N, dtype=np.float32) / N)[::-1][:, None]
    trim = ((uu < 0.014) | (uu > 0.986) | (vv < 0.035) | (vv > 0.975)).astype(np.float32)
    stitch_u = (np.abs(uu - 0.022) < 0.0012) | (np.abs(uu - 0.978) < 0.0012)
    stitch_v = (np.abs(vv - 0.045) < 0.002)
    stitch = (stitch_u | stitch_v).astype(np.float32) * ((np.arange(N)[:, None] // 6 + np.arange(N)[None, :] // 6) % 2)
    shade = np.ones((N, N), np.float32) * (1 - 0.30 * trim) * (1 - 0.25 * stitch)
    pocket = np.zeros((N, N), np.float32); flap = np.zeros((N, N), np.float32); edge = np.zeros((N, N), np.float32)
    button = np.zeros((N, N), np.float32)
    for u0, v0, du, dv in ((0.075, 0.07, 0.085, 0.20), (0.175, 0.07, 0.07, 0.18), (0.07, 0.50, 0.07, 0.15)):
        for u in (u0, 1 - u0 - du):
            inside = (uu > u) & (uu < u + du) & (vv > v0) & (vv < v0 + dv)
            rim = inside & ~((uu > u + 0.004) & (uu < u + du - 0.004) & (vv > v0 + 0.008) & (vv < v0 + dv - 0.008))
            fl = (uu > u - 0.003) & (uu < u + du + 0.003) & (vv > v0 + dv * 0.72) & (vv < v0 + dv + 0.012)
            pocket += inside; edge += rim; flap += fl
            button += ((uu - (u + du / 2)) ** 2 / 0.006 ** 2 + (vv - (v0 + dv * 0.8)) ** 2 / 0.012 ** 2 < 1)
    pocket, flap, edge, button = (np.clip(x, 0, 1) for x in (pocket, flap, edge, button))
    # a pocket is a slightly lighter patch with a dark seam; its flap casts a soft shadow below it
    shade = shade * (1 + 0.06 * pocket) * (1 - 0.35 * edge) * (1 - 0.12 * flap)
    from PIL import ImageFilter as _F
    shadow = np.asarray(Image.fromarray((flap * 255).astype(np.uint8)).filter(_F.GaussianBlur(4)), np.float32) / 255
    shadow = np.roll(shadow, 6, axis=0) * (1 - flap)
    shade = shade * (1 - 0.25 * shadow)
    for k, col in (('m', '#6d7443'), ('f', '#c4ae82')):
        rgb = srgb(col) * grain[..., None]
        rgb = rgb * (1 - button[..., None]) + srgb('#3a2f25') * button[..., None]
        save('vest_' + k, rgb, shade)
    # hats: lathed in fisher_mpfb.make_hat with v going up the profile; the band sits at v 0.30-0.42
    v = (np.arange(N, dtype=np.float32) / N)[::-1][:, None, None]       # image rows run top-down, v bottom-up
    band = ((v > 0.30) & (v < 0.42)).astype(np.float32)
    stitch = (np.abs(((v * 34) % 1.0) - 0.5) < 0.06).astype(np.float32) * (v < 0.25)   # rows of stitching on the brim
    for k, cloth, tape in (('m', '#a08f60', '#4a3a28'), ('f', '#2f6f8f', '#1d4a5e')):
        col = srgb(cloth) * (1 - band) + srgb(tape) * band
        col = col * (1 - 0.18 * stitch)
        save('hat_' + k, col * grain[..., None], np.ones((N, N), np.float32))
    stubble('skin_m', 'young_caucasian_male/young_lightskinned_male_diffuse.png')


if __name__ == '__main__':
    main()
