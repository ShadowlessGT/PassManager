"""Synthetic OS upgrades on the named AVD and separate lab package only."""
import os
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SDK = Path(os.environ['ANDROID_HOME'])
ADB = SDK / 'platform-tools' / 'adb.exe'
AAPT = sorted((SDK / 'build-tools').glob('*/aapt.exe'), key=lambda p: tuple(int(x) for x in p.parent.name.split('.') if x.isdigit()))[-1]
SERIAL = 'emulator-5588'
AVD = 'parola-forensic-p016-v40-5cbe6446'
PACKAGE = 'com.shadowlessstudios.passwordmanager.p017lab'
OUT = ROOT / 'android/app/build/p017-upgrade-fixtures'

def adb(*args):
    return subprocess.check_output([str(ADB), '-s', SERIAL, *args], encoding='utf-8', stderr=subprocess.PIPE, timeout=30).strip()

def fixture(mode):
    adb('shell', 'am', 'force-stop', PACKAGE)
    adb('shell', 'am', 'start', '-W', '-n', PACKAGE + '/com.shadowlessstudios.passwordmanager.UpgradeFixtureActivity', '--es', 'mode', mode)
    for _ in range(40):
        try:
            adb('shell', 'uiautomator', 'dump', '/sdcard/p017-upgrade-ui.xml')
            root = ET.fromstring(adb('shell', 'cat', '/sdcard/p017-upgrade-ui.xml'))
            labels = [node.get('text', '') for node in root.iter('node')]
            if ('SEED_PASS' if mode == 'seed' else 'VERIFY_PASS') in labels:
                return
            if any(s.startswith('FIXTURE_FAIL') for s in labels):
                raise RuntimeError('Synthetic fixture failed')
        except (subprocess.CalledProcessError, ET.ParseError):
            pass
        time.sleep(1)
    raise RuntimeError('Synthetic fixture timed out')

if adb('emu', 'avd', 'name').splitlines()[0] != AVD or adb('shell', 'getprop', 'ro.kernel.qemu') != '1':
    raise SystemExit('Dedicated synthetic AVD required')
for version in (37, 39, 40, 41):
    apk = OUT / f'synthetic-v{version}.apk'
    info = subprocess.check_output([str(AAPT), 'dump', 'badging', str(apk)], encoding='utf-8')
    if f"package: name='{PACKAGE}' versionCode='{version}'" not in info:
        raise SystemExit('Unexpected synthetic APK identity')
for old in (37, 39, 40):
    adb('install', '-r', '-d', '-t', str(OUT / f'synthetic-v{old}.apk'))
    adb('shell', 'pm', 'clear', PACKAGE)
    fixture('seed')
    adb('install', '-r', '-t', str(OUT / 'synthetic-v41.apk'))
    if not re.search(r'\bversionCode=41\b', adb('shell', 'dumpsys', 'package', PACKAGE)):
        raise RuntimeError('Unexpected installed version')
    fixture('verify')
    print(f'PASS synthetic {old} -> 41: encrypted vault, snapshot, replica and preferences')
adb('shell', 'am', 'force-stop', PACKAGE)
