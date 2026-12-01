"""Package the prebuilt standalone server, static chunks and public art; never include a checkout or .env."""
import argparse
import io
from pathlib import Path
import re
import tarfile

ROOT=Path(__file__).resolve().parents[1]


def pack(output, sha):
    if not re.fullmatch('[0-9a-f]{40}',sha): raise ValueError('Expected a full Git revision')
    stand=ROOT/'.next'/'standalone'
    sources=[(stand/n,n) for n in ('server.js','package.json','node_modules','.next')] + [(ROOT/'.next'/'static','.next/static'),(ROOT/'public','public')]
    seen=set()
    def file(t,p,n,base):
        if n in seen or any(k=='.git' or k.startswith('.env') for k in n.split('/')): raise ValueError('Unexpected package file')
        if not p.resolve().is_relative_to(base.resolve()): raise ValueError('Package link outside the traced output')
        if not p.is_file(): raise ValueError('Not a regular file')
        seen.add(n); info=tarfile.TarInfo(n); info.size=p.stat().st_size; info.mode=0o644
        with p.open('rb') as f: t.addfile(info,f)
    with tarfile.open(output,'w:gz',compresslevel=5) as t:
        for src,name in sources:
            if not src.exists(): raise ValueError('Build the standalone review edition first: ' + name)
            if src.is_file(): file(t,src,name,stand); continue
            for p in sorted(src.rglob('*')):
                if not p.is_file(): continue
                n=name+'/'+p.relative_to(src).as_posix()
                if name=='.next' and n.startswith('.next/static/'): continue
                # Bootstrap on Windows: no Windows binaries in the Linux service. Images are unoptimized.
                if n.startswith('node_modules/@img/sharp-win32-'): continue
                file(t,p,n,src)
        raw=(sha+'\n').encode(); info=tarfile.TarInfo('REVISION'); info.mode=0o644; info.size=len(raw); t.addfile(info,io.BytesIO(raw))
    print(f'Packed {len(seen)} files, {output.stat().st_size/1024**2:.1f} MiB')


if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('output',type=Path); ap.add_argument('revision'); args=ap.parse_args(); pack(args.output,args.revision)
