"""Forced SSH command for one application only. Runs as the publisher, not root."""
import hashlib
import http.client
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import sys
import tarfile
import tempfile
import time

BASE = Path('/opt/fluffy-roundtable')
RELEASES = BASE / 'releases'
MIB = 1024 * 1024


def valid_revision(s):
    return bool(re.fullmatch('[0-9a-f]{40}', s))


def unpack(fileobj, dest, revision):
    names = set(); total = 0
    with tarfile.open(mode='r|gz', fileobj=fileobj) as archive:
        for member in archive:
            name = member.name; parts = name.split('/')
            if (not member.isfile() or name in names or '\\' in name or len(name) > 1024
                    or any(p in ('.', '..', '', '.git') or p.startswith('.env') for p in parts)
                    or (parts[0] not in ('.next', 'node_modules', 'public') and name not in ('server.js','package.json','REVISION'))):
                raise ValueError('Unexpected path or file type in release')
            total += member.size; names.add(name)
            if total > 512 * MIB or len(names) > 24000: raise ValueError('Release expands beyond its budget')
            path = dest.joinpath(*PurePosixPath(name).parts); path.parent.mkdir(parents=True, exist_ok=True)
            with path.open('xb') as out: shutil.copyfileobj(archive.extractfile(member), out)
    required = {'server.js','package.json','node_modules/next/package.json','.next/BUILD_ID','REVISION'}
    if (not required <= names or not any(n.startswith('.next/static/') for n in names)
            or not any(n.startswith('public/') for n in names) or (dest/'REVISION').read_bytes() != (revision+'\n').encode()):
        raise ValueError('Incomplete release or wrong revision')


def release_health(status, body, sha, artifact=None, live_only=False):
    return (body.get('service') == 'fluffy-reading' and body.get('revision') == sha
            and (artifact is None or body.get('artifact') == artifact)
            and ((status == 200 and body.get('ready') is True)
                 or (not live_only and status == 503 and body.get('preview') is True and body.get('ready') is False)))


def healthy(sha, digest, seconds, live_only=False):
    until = time.monotonic()+seconds
    while time.monotonic() < until:
        conn = http.client.HTTPConnection('127.0.0.1',3100,timeout=3)
        try:
            conn.request('GET','/api/health'); r=conn.getresponse()
            if release_health(r.status,json.loads(r.read(4096)),sha,digest,live_only): return True
        except (OSError, ValueError, http.client.HTTPException): pass
        finally: conn.close()
        time.sleep(0.5)
    return False


def managed_target(link):
    if not link.is_symlink(): return None
    dest = link.resolve(strict=True)
    if dest.parent != RELEASES or not re.fullmatch(r'[0-9a-f]{40}-[0-9a-f]{64}',dest.name):
        raise ValueError('Not a managed release link')
    return dest


def switch(link, dest):
    temp = BASE / ('.new-'+link.name); temp.unlink(missing_ok=True)
    temp.symlink_to('releases/'+dest.name); os.replace(temp,link)


def restart():
    # The root-owned path unit can only restart this one unprivileged service.
    (BASE/'restart').write_text(str(time.time_ns())+'\n',encoding='ascii')


def publish(op, sha, digest, source):
    import fcntl  # Linux host; pure archive/health checks are also tested on Windows.
    if os.geteuid()==0: raise ValueError('Use the dedicated publisher, not root')
    os.umask(0o022)
    with (BASE/'.lock').open('a') as lock, tempfile.TemporaryFile(dir=BASE) as data:
        fcntl.flock(lock,fcntl.LOCK_EX); h=hashlib.sha256(); count=0
        while chunk := source.read(MIB):
            count+=len(chunk)
            if count > 128*MIB: raise ValueError('Release upload too large')
            data.write(chunk); h.update(chunk)
        if h.hexdigest()!=digest: raise ValueError('Release checksum mismatch')
        current=BASE/'current'; previous=BASE/'previous'; old=managed_target(current); target=RELEASES/(sha+'-'+digest)
        if not target.exists():
            with tempfile.TemporaryDirectory(dir=RELEASES,prefix='.incoming-') as work:
                stage=Path(work)/'payload'; stage.mkdir(); data.seek(0); unpack(data,stage,sha)
                (stage/'ARTIFACT_SHA256').write_text(digest+'\n',encoding='ascii'); stage.rename(target)
        if old==target and healthy(sha,digest,2,op=='publish-live'): return
        switch(current,target); restart()
        if not healthy(sha,digest,35,op=='publish-live'):
            if old and old!=target:
                switch(current,old); restart(); old_sha,old_hash=old.name.split('-');
                if not healthy(old_sha,old_hash,35): raise RuntimeError('Prior release restored but not healthy')
            elif old is None:
                current.unlink(missing_ok=True); restart()
            if old!=target and target!=managed_target(previous): shutil.rmtree(target)
            raise RuntimeError('Candidate did not reach the required readiness; not accepted')
        if old and old!=target: switch(previous,old)
        keep={target,managed_target(previous)}
        for entry in RELEASES.iterdir():
            if (entry not in keep and not entry.is_symlink() and entry.is_dir() and
                    re.fullmatch(r'[0-9a-f]{40}-[0-9a-f]{64}',entry.name) and (entry/'ARTIFACT_SHA256').is_file()):
                shutil.rmtree(entry)


if __name__=='__main__':
    # A CI key may request only a live deployment; local bootstrap explicitly allows a rehearsal.
    forced=os.environ.get('SSH_ORIGINAL_COMMAND'); args=forced.split() if forced is not None else sys.argv[1:]
    if (len(args)!=3 or args[0] not in (('publish-live',) if forced is not None else ('stage','publish-live'))
            or not valid_revision(args[1]) or not re.fullmatch('[a-f0-9]{64}',args[2])):
        sys.exit('Invalid release command')
    try: publish(*args,sys.stdin.buffer)
    except (OSError, ValueError, RuntimeError, tarfile.TarError) as e: sys.exit(f'Release failed: {type(e).__name__}: {e}')
    print('Verified candidate on the host:',args[1],args[0])
