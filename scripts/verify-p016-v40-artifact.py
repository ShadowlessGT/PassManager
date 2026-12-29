"""Verify the existing V40 artifact without signing, installing or deploying."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[1]
EXPECTED_SHA256 = 'af77c2b47957155bf9ab57469a63f1a664b93ceea88a09b171e33ddfc3c4b568'
EXPECTED_CERT_SHA1 = '541D17691DE2793AB4370B829B014B9A73AF8506'
parser = argparse.ArgumentParser()
parser.add_argument('--aab', type=Path, default=ROOT / 'tools/play-release/out/Parola-v0.7.22-vc40-SIGNED.aab')
parser.add_argument('--web-dist', type=Path, help='Fresh npm run build:p016-v40 output')
args = parser.parse_args()

def require(condition, message):
    if not condition:
        raise SystemExit(message)

require(hashlib.sha256(args.aab.read_bytes()).hexdigest() == EXPECTED_SHA256, 'AAB SHA-256 mismatch')
java_home = os.environ.get('JAVA_HOME')
def java_tool(name):
    candidate = Path(java_home) / 'bin' / (name + ('.exe' if os.name == 'nt' else '')) if java_home else None
    return str(candidate) if candidate and candidate.is_file() else shutil.which(name)

signer, keytool = java_tool('jarsigner'), java_tool('keytool')
require(signer and keytool, 'JDK tools missing')
subprocess.run([signer, '-verify', str(args.aab)], check=True, capture_output=True)
cert = subprocess.run([keytool, '-J-Duser.language=en', '-J-Duser.country=US', '-printcert',
                       '-jarfile', str(args.aab)], check=True, capture_output=True, text=True).stdout
fingerprint = re.search(r'\bSHA1:\s*([0-9A-Fa-f:]+)', cert)
require(fingerprint and fingerprint.group(1).replace(':', '').upper() == EXPECTED_CERT_SHA1, 'Upload certificate mismatch')
with zipfile.ZipFile(args.aab) as bundle:
    require(bundle.testzip() is None, 'Corrupt ZIP')
    require(any(re.match(r'META-INF/[^/]+\.(RSA|DSA|EC)$', n) for n in bundle.namelist()), 'Missing signature block')
    staging_env = ROOT / '.env.p016-staging.local'
    if staging_env.exists():
        staging = dict(line.split('=', 1) for line in staging_env.read_text(encoding='utf-8').splitlines() if '=' in line)
        forbidden = [staging[k].encode() for k in ('VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_APP_ID') if staging.get(k)]
        require(not any(any(value in bundle.read(name) for value in forbidden) for name in bundle.namelist() if not name.endswith('/')),
                'Staging configuration found in production AAB')
    prefix = 'base/assets/public/'
    marker = json.loads(bundle.read(prefix + 'parola-p016-build.json'))
    require(marker == {'versionCode': 40, 'mode': 'p016-v40', 'chunkedCloud': True,
                       'deleteAccountBackend': 'functions'}, 'Release marker mismatch')
    count = 0
    for name in bundle.namelist():
        if not name.startswith(prefix) or name.endswith('/'):
            continue
        relative = name[len(prefix):]
        if relative in ('cordova.js', 'cordova_plugins.js', 'ota-builtin-hashes.json'):
            continue
        if args.web_dist:
            require((args.web_dist / relative).is_file() and (args.web_dist / relative).read_bytes() == bundle.read(name),
                    'Web asset mismatch: ' + relative)
            count += 1
print('PASS: SHA-256, upload certificate, JAR, ZIP, V40 marker' +
      (f', {count} matching web assets' if args.web_dist else ''))
