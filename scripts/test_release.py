import io
import os
import sys
import tarfile
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'deploy' / 'host'))
from receive import unpack, release_health, valid_revision
from review_origin import public_origin


def archive(items):
    output = io.BytesIO()
    with tarfile.open(fileobj=output, mode='w:gz') as t:
        for name, data in items:
            info = tarfile.TarInfo(name)
            if data is None:
                info.type = tarfile.SYMTYPE; info.linkname = 'outside'; t.addfile(info)
            else:
                info.size = len(data); t.addfile(info, io.BytesIO(data))
    output.seek(0); return output


class ReleaseTests(unittest.TestCase):
    def test_package_is_fixed_to_one_revision_and_regular_payload_files(self):
        sha = 'a' * 40
        files = [(x, b'{}') for x in ('server.js', 'package.json', 'node_modules/next/package.json', '.next/BUILD_ID', '.next/static/chunks/app.js', 'public/pet.png')]
        files += [('REVISION', (sha+'\n').encode())]
        for bad in ('../name', '/abs', 'public/../x', 'node_modules/.env', '.git/config', 'public/x\\y', 'release.env', 'public/link', 'server.js'):
            with self.subTest(path=bad), tempfile.TemporaryDirectory() as d:
                with self.assertRaises(ValueError):
                    unpack(archive(files+[(bad, None if bad=='public/link' else b'')]), Path(d), sha)
        with tempfile.TemporaryDirectory() as d:
            unpack(archive(files), Path(d), sha)
        with tempfile.TemporaryDirectory() as d, self.assertRaises(ValueError):
            unpack(archive(files), Path(d), 'b'*40)
        self.assertFalse(valid_revision('../a')); self.assertFalse(valid_revision('A'*40)); self.assertTrue(valid_revision(sha))

    def test_health_distinguishes_an_installed_rehearsal_from_a_live_release(self):
        sha = 'a'*40; base = dict(service='fluffy-reading',revision=sha)
        self.assertTrue(release_health(503, {**base,'preview':True,'ready':False},sha))
        self.assertTrue(release_health(200, {**base,'preview':False,'ready':True},sha))
        self.assertFalse(release_health(503, {**base,'preview':False,'ready':False},sha))
        self.assertFalse(release_health(200, {**base,'ready':True},'b'*40))
        self.assertFalse(release_health(503, {**base,'preview':True,'ready':False},sha, live_only=True))

    def test_only_the_separately_pinned_https_hostname_accepts_public_credentials(self):
        host='roundtable.example.org'; site='https://'+host
        self.assertEqual(public_origin(site+'/',host),site)
        for bad in ('http://'+host, site+'/path',site+':444',site+'.example.net',site+'?q=x','https://judge@'+host,site+'#part'):
            with self.assertRaises(ValueError): public_origin(bad,host)
        for bad_host in ('', 'localhost','127.0.0.1','*.example.org','roundtable.example.org:443'):
            with self.assertRaises(ValueError): public_origin('https://'+bad_host,bad_host)
