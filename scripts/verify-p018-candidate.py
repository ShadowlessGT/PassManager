"""Verify local V42 bundle metadata and assets without installing or uploading."""
import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path
from zipfile import ZipFile

def fields(data):
    def varint(pos):
        value = shift = 0
        while pos < len(data) and shift < 70:
            byte = data[pos]; pos += 1
            value |= (byte & 127) << shift
            if byte < 128:
                return value, pos
            shift += 7
        raise ValueError('Invalid protobuf')
    pos = 0
    while pos < len(data):
        tag, pos = varint(pos); wire = tag & 7
        if wire == 0:
            value, pos = varint(pos)
        elif wire == 2:
            size, pos = varint(pos); value, pos = data[pos:pos+size], pos+size
        elif wire in (1, 5):
            size = 8 if wire == 1 else 4
            value, pos = data[pos:pos+size], pos+size
        else:
            raise ValueError('Unsupported protobuf wire type')
        yield tag >> 3, value

parser = argparse.ArgumentParser()
parser.add_argument('aab', type=Path)
parser.add_argument('--web', type=Path, default=Path('dist-p018-v42'))
parser.add_argument('--require-signature', action='store_true')
args = parser.parse_args()
with ZipFile(args.aab) as bundle:
    assert bundle.testzip() is None, 'Corrupt AAB'
    root = dict(fields(bundle.read('base/manifest/AndroidManifest.xml')))[1]
    attrs = {}
    for key, value in fields(root):
        if key == 4:
            attr = dict(fields(value))
            if 2 in attr and 3 in attr:
                attrs[attr[2].decode()] = attr[3].decode()
    assert [attrs.get(k) for k in ('package', 'versionCode', 'versionName')] == [
        'com.shadowlessstudios.passwordmanager', '42', '0.7.24'], 'Version mismatch'
    prefix = 'base/assets/public/'
    marker = json.loads(bundle.read(prefix + 'parola-p018-build.json'))
    assert marker['versionCode'] == 42 and marker['incrementalCandidate'] and not marker['publication']
    source_hash = subprocess.check_output(['node', 'scripts/p018-source-hash.mjs'], text=True).strip()
    assert marker['sourceSha256'] == source_hash, 'Build inputs changed since candidate build'
    count = 0
    for file in args.web.rglob('*'):
        if file.is_file():
            name = file.relative_to(args.web).as_posix()
            assert bundle.read(prefix + name) == file.read_bytes(), 'Asset mismatch: ' + name
            count += 1
    signed = any(re.fullmatch(r'META-INF/[^/]+\.(RSA|DSA|EC)', n, re.I) for n in bundle.namelist())
    assert signed or not args.require_signature, 'Signature block missing'
print('V42 metadata and', count, 'web assets verified; signature block:', signed)
print('SHA256=' + hashlib.file_digest(args.aab.open('rb'), 'sha256').hexdigest())
