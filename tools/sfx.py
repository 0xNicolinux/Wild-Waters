#!/usr/bin/env python3
"""Rebuilds public/assets/sfx from the Lumina SFX catalog (~/.claude/skills/lumina-sfx, or $LUMINA_DIR).

Loops keep one take and stay stereo; one-shots keep three takes, mono, so the game can vary them. Every file is
peak-normalised to -3 dB so the levels in src/data/audio.json mean the same for all. Needs node and ffmpeg.
"""
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LUMINA = Path(os.environ.get('LUMINA_DIR', Path.home() / '.claude/skills/lumina-sfx'))
OUT = ROOT / 'public/assets/sfx'

def main():
    voices = json.loads((ROOT / 'src/data/audio.json').read_text())['voices']
    loops = {f for v in voices.values() if v.get('loop') for f in v['files']}
    ids = sorted({f for v in voices.values() for f in v['files']})
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['node', 'scripts/install-sfx.mjs', *ids, '--engine', 'wav', '--dest', tmp], cwd=LUMINA, check=True, stdout=subprocess.DEVNULL)
        # engines: a long take in which the sound keeps changing, its end faded into its start so it loops unheard
        stretch = {v['files'][0]: v['seconds'] for v in voices.values() if 'seconds' in v}
        for i, seconds in stretch.items():
            spec = Path(tmp, f'{i}.json')
            spec.write_text(json.dumps({'id': f'long-{i}', 'layers': [{'id': i, 'durationSec': seconds + 2}]}))
            subprocess.run(['node', 'scripts/remix.mjs', '--spec', spec, '--format', 'wav', '--dest', tmp], cwd=LUMINA, check=True, stdout=subprocess.DEVNULL)
            for old in Path(tmp, 'audio').glob(f'{i}*.wav'):
                old.unlink()
            seam = '[0]atrim=start=2,asetpts=N/SR/TB[a];[0]atrim=end=2[b];[a][b]acrossfade=d=2:c1=qsin:c2=qsin'
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', Path(tmp, f'long-{i}.wav'), '-filter_complex', seam, Path(tmp, 'audio', f'{i}.wav')], check=True)
        shutil.rmtree(OUT, ignore_errors=True)
        OUT.mkdir(parents=True)
        takes = {}
        for i in ids:
            found = sorted(Path(tmp, 'audio').glob(f'{i}-0*.wav')) or sorted(Path(tmp, 'audio').glob(f'{i}*.wav'))
            takes[i] = []
            for n, wav in enumerate(found[:1 if i in loops else 3]):
                peak = subprocess.run(['ffmpeg', '-hide_banner', '-i', wav, '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
                gain = -3 - float(re.search(r'max_volume: (-?[\d.]+) dB', peak).group(1))
                name = f'{i}-{n + 1}.ogg'
                subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', wav, '-af', f'volume={gain:.2f}dB', '-ac', '2' if i in loops else '1', '-c:a', 'libvorbis', '-q:a', '4', OUT / name], check=True)
                takes[i].append(name)
        (OUT / 'takes.json').write_text(json.dumps(takes, indent=1) + '\n')
        shutil.copy(Path(tmp, 'manifest.json'), OUT / 'credits.json')
    shutil.copy(LUMINA / 'LICENSE', OUT / 'LICENSE.txt')
    print(f'{sum(map(len, takes.values()))} files')

if __name__ == '__main__':
    sys.exit(main())
