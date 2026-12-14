"""Writes src/data/fishModels.json: the shape and paint of every species (read by src/render/fishMesh.js).
   python tools/fish/specs.py
The tucunaré was drawn point by point; the others are built from their body curves here."""
import json, os

PATH = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'data', 'fishModels.json')
XS = [-0.37, -0.31, -0.22, -0.10, 0.04, 0.17, 0.27, 0.35, 0.42, 0.47, 0.497]
r = lambda v: round(v, 3)


def at(values, x):
    for i in range(len(XS) - 1):
        if x <= XS[i + 1]:
            k = max(0, (x - XS[i]) / (XS[i + 1] - XS[i]))
            return values[i] + (values[i + 1] - values[i]) * k
    return values[-1]


class Fish:
    def __init__(self, top, bot, width):
        """curves over XS in thousandths; bot is how far below the axis"""
        self.top = [v / 1000 for v in top]
        self.bot = [-v / 1000 for v in bot]
        self.width = [v / 1000 for v in width]
        self.fins = {}

    def t(self, x): return at(self.top, x)
    def b(self, x): return at(self.bot, x)

    def _fin(self, name, pts, fan, color, **extra):
        self.fins[name] = dict(points=[[r(x), r(y)] for x, y in pts], fan=[r(fan[0]), r(fan[1])], color=color, **extra)

    def tail(self, kind, h, color='fin'):
        t, b = self.t(-0.355) - 0.006, self.b(-0.355) + 0.006
        if kind == 'fork':
            pts = [(-0.355, t), (-0.42, t + 0.035), (-0.475, h * 0.82), (-0.535, h), (-0.49, h * 0.45), (-0.445, 0),
                   (-0.49, -h * 0.45), (-0.535, -h), (-0.475, -h * 0.82), (-0.42, b - 0.035), (-0.355, b)]
        elif kind == 'round':
            pts = [(-0.355, t), (-0.43, h * 0.9), (-0.49, h), (-0.522, h * 0.5), (-0.532, 0), (-0.522, -h * 0.5), (-0.49, -h), (-0.43, -h * 0.9), (-0.355, b)]
        else:
            pts = [(-0.355, t), (-0.43, h * 0.75), (-0.50, h), (-0.515, h * 0.5), (-0.51, 0), (-0.515, -h * 0.5), (-0.50, -h), (-0.43, -h * 0.75), (-0.355, b)]
        self._fin('tail', pts, (-0.32, 0), color)

    def dorsal(self, front, rear, h, shape='tri', color='fin'):
        root = lambda x: self.t(x) - 0.012
        mid = (front + rear) / 2
        if shape == 'tri':
            pts = [(front, root(front)), (front - 0.02, self.t(front) + h), (front - 0.05, self.t(front) + h * 0.85),
                   (mid - 0.02, self.t(mid) + h * 0.42), (rear, self.t(rear) + h * 0.28), (rear + 0.005, root(rear))]
        else:
            # long: a comb of spines in front, a rounded soft lobe behind
            step = (front - rear) / 8
            pts = [(front, root(front))]
            for i in range(1, 6):
                x = front - step * i
                pts.append((x, self.t(x) + h * (0.95 if i % 2 else 0.62)))
            pts += [(front - step * 6.3, self.t(front - step * 6.3) + h), (rear - 0.02, self.t(rear) + h * 0.7), (rear, root(rear))]
        self._fin('dorsal', pts, (mid, 0), color)

    def anal(self, front, rear, h, color='finLow'):
        root = lambda x: self.b(x) + 0.012
        pts = [(front, root(front)), (front - 0.045, self.b(front) - h), (rear - 0.015, self.b(rear) - h * 0.7), (rear - 0.02, self.b(rear) - h * 0.2), (rear, root(rear))]
        self._fin('anal', pts, ((front + rear) / 2, 0), color)

    def pelvic(self, x, h, color='finLow'):
        y = self.b(x) + 0.012
        pts = [(x, y), (x - 0.075, self.b(x - 0.075) - h), (x - 0.12, self.b(x - 0.12) - h * 0.75), (x - 0.085, self.b(x - 0.085) + 0.006)]
        self._fin('pelvic', pts, (x + 0.01, y + 0.05), color, pair=0.028, splay=0.35)

    def pectoral(self, x, y, length, color='finLow'):
        k = length / 0.13
        pts = [(x, y + 0.012 * k), (x - 0.065 * k, y + 0.038 * k), (x - 0.13 * k, y + 0.01 * k), (x - 0.135 * k, y - 0.035 * k), (x - 0.075 * k, y - 0.055 * k), (x - 0.01, y - 0.022 * k)]
        self._fin('pectoral', pts, (x + 0.02, y), color, pair=0.07, splay=0.42)

    def adipose(self, x=-0.22, color='fin'):
        pts = [(x + 0.02, self.t(x + 0.02) - 0.008), (x - 0.02, self.t(x) + 0.038), (x - 0.055, self.t(x - 0.05) + 0.028), (x - 0.04, self.t(x - 0.04) - 0.006)]
        self._fin('adipose', pts, (x, 0), color)

    def spec(self, gill, mouth, eye, colors, **paint):
        profile = [[x, r(t), r(b), r(w)] for x, t, b, w in zip(XS, self.top, self.bot, self.width)]
        base = dict(ray='#3a2a12', ring='#f7e08a', throat=colors.get('belly'), stripe=colors.get('mark'))
        return dict(profile=profile, gill=gill, mouth=mouth, eye=dict(zip(('x', 'y', 'radius', 'iris'), eye)), colors={**base, **colors}, fins=self.fins, **paint)


def barbel(radius, *points):
    return dict(radius=radius, points=[list(p) for p in points])


out = {}

# lambari: a slim silver sliver with a yellow tail and two dark spots
f = Fish([36, 48, 70, 104, 122, 112, 92, 72, 50, 30, 12], [34, 45, 68, 100, 118, 112, 96, 76, 56, 38, 22], [10, 14, 22, 36, 44, 44, 38, 30, 20, 12, 5])
f.tail('fork', 0.13); f.dorsal(0.02, -0.08, 0.085); f.adipose(); f.anal(-0.08, -0.29, 0.06); f.pelvic(0.08, 0.04); f.pectoral(0.21, -0.055, 0.10)
out['lambari'] = f.spec(0.25, [[0.49, -0.008], [0.455, -0.018], [0.42, -0.034]], (0.385, 0.028, 0.038, '#d8d2b0'),
    dict(back='#5f7a62', side='#c4d2d6', belly='#f8faf4', mark='#26302e', fin='#e8b23a', finLow='#e8823c', stripe='#f4fbff'),
    stripes=[[0.05, 0.02, 0.9, 'stripe']], marks=[[0.15, 0.25, 0.024, False], [-0.33, 0.05, 0.022, True]], scales=0.02)

# truta: olive back, rose band, peppered all over
f = Fish([40, 46, 66, 100, 124, 122, 104, 82, 58, 36, 14], [38, 44, 62, 94, 116, 112, 98, 78, 58, 40, 22], [14, 18, 30, 50, 62, 62, 54, 44, 30, 20, 8])
f.tail('square', 0.12); f.dorsal(0.07, -0.05, 0.085); f.adipose(); f.anal(-0.17, -0.28, 0.065); f.pelvic(0.0, 0.05); f.pectoral(0.23, -0.06, 0.11)
out['truta'] = f.spec(0.26, [[0.493, -0.012], [0.43, -0.03], [0.355, -0.04]], (0.390, 0.028, 0.026, '#e3c25a'),
    dict(back='#47603a', side='#b8b890', belly='#f2eadb', mark='#1f241a', fin='#8a8a52', finLow='#c46a62', stripe='#d9606e'),
    stripes=[[0.0, 0.055, 0.85, 'stripe']], spots=[[170, -0.36, 0.44, 0.0, 0.95, 0.0065, 0.95]], finSpots=True, scales=0.011)

# traíra: a brown cylinder, blunt head, a mouth full of teeth, round tail
f = Fish([56, 62, 80, 100, 112, 112, 104, 90, 72, 52, 30], [52, 58, 74, 92, 102, 102, 98, 88, 74, 58, 36], [24, 28, 42, 60, 70, 72, 70, 62, 50, 38, 20])
f.tail('round', 0.11); f.dorsal(0.06, -0.09, 0.085, 'tri'); f.anal(-0.19, -0.30, 0.06, 'fin'); f.pelvic(0.0, 0.05, 'fin'); f.pectoral(0.22, -0.055, 0.10, 'fin')
out['traira'] = f.spec(0.22, [[0.497, -0.004], [0.42, -0.026], [0.31, -0.04]], (0.405, 0.040, 0.026, '#d08a20'),
    dict(back='#35281a', side='#7d6238', belly='#d8c493', mark='#2a1d10', fin='#8a6a34', finLow='#8a6a34'),
    bars=[[0.14, 0.04], [0.02, 0.05], [-0.11, 0.05], [-0.24, 0.04]], barAlpha=0.55, spots=[[90, -0.36, 0.45, -0.5, 1.0, 0.011, 0.5]], finSpots=True, teeth=True, scales=0.018)

# bagre: slate, flat broad head, long whiskers, bare skin
f = Fish([36, 42, 60, 92, 116, 112, 94, 72, 52, 36, 18], [34, 40, 58, 82, 94, 94, 88, 76, 60, 46, 28], [12, 16, 28, 50, 72, 92, 100, 96, 80, 58, 28])
f.tail('fork', 0.13); f.dorsal(0.14, 0.03, 0.11); f.adipose(-0.20); f.anal(-0.14, -0.28, 0.065, 'fin'); f.pelvic(0.0, 0.05, 'fin'); f.pectoral(0.27, -0.065, 0.12, 'fin')
out['bagre'] = f.spec(0.27, [[0.497, -0.012], [0.45, -0.028], [0.39, -0.034]], (0.400, 0.030, 0.020, '#c8b46a'),
    dict(back='#242a34', side='#525b6a', belly='#d6d2c4', mark='#15181f', fin='#343a46', finLow='#343a46', ray='#10131a', ring='#6d7686'),
    spots=[[50, -0.3, 0.3, 0.2, 1.0, 0.009, 0.35]], scales=0,
    barbels=[barbel(0.0052, (0.47, -0.02, 0.040), (0.42, -0.05, 0.13), (0.30, -0.10, 0.175), (0.17, -0.13, 0.17)),
             barbel(0.0032, (0.46, -0.045, 0.018), (0.43, -0.11, 0.04), (0.37, -0.155, 0.05))])

# Dourado-da-Lua: gold, a big head, rows of fine stripes, fins with a moonlit edge
f = Fish([46, 52, 80, 128, 152, 148, 130, 106, 76, 48, 20], [44, 50, 74, 112, 134, 132, 120, 102, 78, 54, 30], [16, 20, 34, 56, 70, 72, 66, 56, 42, 28, 12])
f.tail('fork', 0.15, 'finLow'); f.dorsal(0.03, -0.08, 0.10, color='finLow'); f.adipose(color='finLow'); f.anal(-0.13, -0.29, 0.07); f.pelvic(0.03, 0.055); f.pectoral(0.21, -0.07, 0.12)
out['lua'] = f.spec(0.22, [[0.497, -0.006], [0.41, -0.035], [0.31, -0.062]], (0.385, 0.042, 0.029, '#f4e8b0'),
    dict(back='#8a6410', side='#f0b62c', belly='#fff3bc', mark='#5a3a08', fin='#f4a62a', finLow='#f6a83a', ring='#8fe0ff', ray='#6a3c06'),
    stripes=[[y, 0.006, 0.6, 'mark'] for y in (0.62, 0.42, 0.22, 0.02, -0.18)], marks=[[-0.34, 0.0, 0.028, False]], teeth=True, scales=0.015)

# carpa: deep and humped, big scales, short barbels
f = Fish([44, 54, 90, 150, 180, 172, 140, 104, 70, 42, 14], [42, 52, 84, 128, 148, 140, 118, 94, 70, 48, 30], [18, 24, 40, 66, 82, 80, 70, 58, 42, 28, 12])
f.tail('fork', 0.14, 'finLow'); f.dorsal(0.10, -0.22, 0.075, 'long'); f.anal(-0.19, -0.29, 0.07); f.pelvic(0.06, 0.06); f.pectoral(0.21, -0.075, 0.12)
out['carpa'] = f.spec(0.23, [[0.497, -0.014], [0.47, -0.024], [0.43, -0.038]], (0.385, 0.028, 0.026, '#d89a30'),
    dict(back='#5e4a14', side='#b98c2e', belly='#f0dfa4', mark='#3e2c08', fin='#8a6422', finLow='#c25a2a'),
    scales=0.028, barbels=[barbel(0.0042, (0.47, -0.04, 0.022), (0.455, -0.085, 0.05), (0.42, -0.11, 0.06))])

# tilápia: a tall flat disc, faint bars, a banded tail
f = Fish([48, 58, 108, 166, 188, 174, 146, 112, 74, 44, 14], [46, 56, 100, 146, 160, 148, 124, 96, 68, 46, 24], [14, 18, 32, 52, 62, 62, 54, 44, 30, 20, 8])
f.tail('square', 0.12); f.dorsal(0.19, -0.24, 0.07, 'long'); f.anal(-0.10, -0.27, 0.075); f.pelvic(0.13, 0.07); f.pectoral(0.20, -0.04, 0.13)
out['tilapia'] = f.spec(0.22, [[0.497, -0.012], [0.45, -0.024], [0.40, -0.044]], (0.375, 0.042, 0.032, '#c8a050'),
    dict(back='#4a5a66', side='#98a6ae', belly='#e6e8e2', mark='#2c3a46', fin='#6e7c86', finLow='#b98a86', ring='#d97a78'),
    bars=[[0.13, 0.04], [0.02, 0.045], [-0.09, 0.045], [-0.20, 0.04]], barAlpha=0.5, finBands=True, scales=0.02)

# piapara: bright silver, small mouth, three dark spots in a row
f = Fish([38, 46, 70, 108, 132, 124, 102, 76, 50, 30, 12], [36, 44, 66, 98, 116, 110, 94, 74, 52, 34, 18], [14, 18, 30, 48, 58, 56, 48, 38, 26, 16, 7])
f.tail('fork', 0.14); f.dorsal(0.05, -0.06, 0.09); f.adipose(); f.anal(-0.20, -0.29, 0.075); f.pelvic(0.02, 0.06); f.pectoral(0.23, -0.06, 0.10)
out['piapara'] = f.spec(0.26, [[0.493, -0.012], [0.47, -0.018], [0.445, -0.028]], (0.390, 0.020, 0.030, '#d8c060'),
    dict(back='#4e6470', side='#b6c2c6', belly='#f4f2e8', mark='#2a3236', fin='#9aa49a', finLow='#e0b030'),
    stripes=[[y, 0.004, 0.35, 'mark'] for y in (0.5, 0.25, -0.25)], marks=[[0.04, 0.02, 0.03, False], [-0.15, 0.02, 0.026, False], [-0.33, 0.02, 0.022, False]], scales=0.018)

# cascudo: flat belly, plated back, a sail of a dorsal, sucker mouth underneath
f = Fish([28, 32, 46, 70, 100, 122, 112, 90, 62, 40, 18], [24, 26, 34, 46, 54, 56, 56, 54, 50, 44, 34], [12, 16, 26, 46, 70, 96, 108, 100, 80, 56, 26])
f.tail('square', 0.11); f.dorsal(0.17, -0.06, 0.17, 'tri'); f.adipose(-0.22); f.anal(-0.15, -0.23, 0.05, 'fin'); f.pelvic(0.04, 0.045, 'fin'); f.pectoral(0.27, -0.045, 0.17, 'fin')
out['cascudo'] = f.spec(0.25, [[0.48, -0.038], [0.44, -0.048], [0.39, -0.05]], (0.350, 0.070, 0.020, '#8a6a30'),
    dict(back='#2a2618', side='#4e4630', belly='#a89a6e', mark='#14120a', fin='#5e5236', finLow='#5e5236', ring='#a89a6e'),
    spots=[[150, -0.34, 0.46, -0.6, 1.0, 0.011, 0.85]], finSpots=True, plates=True, scales=0)

# pintado: long, silver-grey, freckled black, a flat snout and very long whiskers
f = Fish([30, 36, 52, 76, 96, 94, 80, 62, 46, 34, 16], [28, 34, 48, 70, 82, 82, 76, 64, 48, 36, 20], [12, 16, 26, 44, 62, 80, 86, 82, 70, 54, 28])
f.tail('fork', 0.12); f.dorsal(0.13, 0.02, 0.10); f.adipose(-0.19); f.anal(-0.17, -0.28, 0.055, 'fin'); f.pelvic(-0.01, 0.045, 'fin'); f.pectoral(0.26, -0.055, 0.11, 'fin')
out['pintado'] = f.spec(0.26, [[0.497, -0.008], [0.44, -0.024], [0.37, -0.032]], (0.385, 0.032, 0.018, '#c8b880'),
    dict(back='#3c4650', side='#97a2a8', belly='#f2f2ea', mark='#12161a', fin='#7a848c', finLow='#7a848c', ray='#20262c', ring='#aab4ba'),
    spots=[[120, -0.36, 0.45, -0.25, 1.0, 0.0125, 0.95]], finSpots=True, scales=0,
    barbels=[barbel(0.0048, (0.48, -0.012, 0.036), (0.43, -0.03, 0.14), (0.26, -0.075, 0.185), (0.02, -0.11, 0.17)),
             barbel(0.0030, (0.46, -0.032, 0.020), (0.41, -0.09, 0.055), (0.31, -0.13, 0.065))])

# jacundá: a long green cichlid with a dark side stripe and an eye on the tail
f = Fish([44, 48, 58, 74, 86, 90, 84, 70, 52, 34, 14], [42, 46, 54, 68, 78, 82, 78, 68, 52, 36, 22], [16, 20, 28, 40, 48, 50, 48, 40, 30, 20, 8])
f.tail('round', 0.085); f.dorsal(0.22, -0.25, 0.055, 'long'); f.anal(-0.12, -0.27, 0.055); f.pelvic(0.13, 0.045); f.pectoral(0.21, -0.035, 0.10)
out['jacunda'] = f.spec(0.24, [[0.497, -0.002], [0.43, -0.022], [0.35, -0.04]], (0.390, 0.028, 0.025, '#d8501c'),
    dict(back='#2e4420', side='#7a9040', belly='#ece2a0', mark='#1a2212', fin='#5e7032', finLow='#c8642c'),
    stripes=[[0.12, 0.022, 0.85, 'mark']], marks=[[-0.33, 0.35, 0.022, True]], bars=[[0.08, 0.025], [-0.08, 0.025], [-0.22, 0.025]], barAlpha=0.3, scales=0.012)

# corvina-dourada: an arched back, golden silver, a long dorsal
f = Fish([36, 42, 62, 110, 152, 158, 132, 98, 66, 40, 14], [34, 40, 58, 90, 106, 104, 94, 76, 56, 40, 24], [14, 18, 28, 48, 60, 62, 56, 46, 32, 22, 9])
f.tail('square', 0.105); f.dorsal(0.13, -0.26, 0.08, 'long'); f.anal(-0.15, -0.24, 0.07); f.pelvic(0.10, 0.06); f.pectoral(0.21, -0.05, 0.13)
out['corvina'] = f.spec(0.24, [[0.492, -0.02], [0.45, -0.034], [0.395, -0.044]], (0.388, 0.030, 0.030, '#e0c050'),
    dict(back='#7a6a3a', side='#d8bc7a', belly='#f8f0d8', mark='#5a4a24', fin='#a8904e', finLow='#e0a028'),
    stripes=[[y, 0.005, 0.3, 'mark'] for y in (0.55, 0.3)], scales=0.016)

with open(PATH) as fh:
    old = json.load(fh)
keep = {'_doc': old['_doc'].split(' A species not')[0] + ' Written by tools/fish/specs.py (the tucunaré is kept as drawn by hand).', 'tucunare': old['tucunare']}
t = keep['tucunare']
t['blobs'] = [[0.32, -0.11, 0.2, 0.07, 'throat', 0.95], [0.04, -0.15, 0.2, 0.04, 'throat', 0.55]]
t['marks'] = [[-0.335, 0.33, 0.032, True]]
t['spots'] = [[160, -0.36, 0.34, 0.45, 1.0, 0.006, 0.35]]
t.pop('eyeSpot', None)
t['colors']['stripe'] = t['colors']['mark']
with open(PATH, 'w') as fh:
    json.dump({**keep, **out}, fh, indent=1, ensure_ascii=False)
print(len(out) + 1, 'species')
