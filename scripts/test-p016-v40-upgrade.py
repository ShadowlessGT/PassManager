"""Synthetic version-code upgrade checks on the dedicated P0.16 AVD only.

The APKs are debug builds of the current source with simulated old version codes,
not the historical production binaries. No device other than the named AVD is used.
"""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

SERIAL = "emulator-5588"
AVD = "parola-forensic-p016-v40-5cbe6446"
PACKAGE = "com.shadowlessstudios.passwordmanager"
OUT = Path(__file__).resolve().parent.parent / "tools/play-release/out"

def adb(*args):
    return subprocess.check_output(["adb", "-s", SERIAL, *args], encoding="utf-8").strip()

def wait_fixture(mode):
    last = []
    for _ in range(30):
        try:
            adb("shell", "uiautomator", "dump", "/sdcard/p016-ui.xml")
            root = ET.fromstring(adb("shell", "cat", "/sdcard/p016-ui.xml"))
            text = [n.get("text", "") for n in root.iter("node")]
            last = [t for t in text if t.startswith(("FIXTURE_", "SEED_", "VERIFY_"))]
            if mode.upper() + "_PASS" in text:
                return
        except (subprocess.CalledProcessError, ET.ParseError):
            pass
        time.sleep(1)
    raise RuntimeError("Fixture timed out: " + str(last))

def fixture(mode):
    adb("shell", "am", "force-stop", PACKAGE)
    adb("shell", "am", "start", "-W", "-n", PACKAGE + "/.UpgradeFixtureActivity", "--es", "mode", mode)
    wait_fixture(mode)

def wait_activity(name):
    for _ in range(40):
        if name in adb("shell", "dumpsys", "activity", "activities").split("topResumedActivity=")[-1].splitlines()[0]:
            return
        time.sleep(1)
    raise RuntimeError("Activity not reached: " + name)

if adb("shell", "getprop", "ro.kernel.qemu") != "1" or adb("emu", "avd", "name").splitlines()[0] != AVD:
    sys.exit("Dedicated P0.16 synthetic AVD required")
adb("shell", "svc", "wifi", "disable")
adb("shell", "svc", "data", "disable")
for old in (37, 39):
    # Only synthetic data in this exact dedicated emulator is cleared.
    if PACKAGE in adb("shell", "pm", "list", "packages", PACKAGE):
        adb("shell", "pm", "clear", PACKAGE)
    for version in (old, 40):
        options = ["-r", "-d"] if version == old else ["-r"]
        result = adb("install", *options, str(OUT / f"p016-synthetic-v{version}.apk"))
        if "Success" not in result:
            raise RuntimeError("Synthetic APK install failed")
        if f"versionCode={version} " not in adb("shell", "dumpsys", "package", PACKAGE):
            raise RuntimeError("Unexpected installed version")
        if version == old:
            fixture("seed")
    adb("shell", "am", "start", "-n", PACKAGE + "/.RecoveryGateActivity")
    wait_activity(".MainActivity")
    fixture("verify")
    adb("shell", "am", "force-stop", PACKAGE)
    adb("shell", "am", "start", "-n", PACKAGE + "/.UpgradeFixtureActivity", "--es", "mode", "forensic")
    wait_activity(".VaultForensicActivity")
    fixture("verify")
    print(f"PASS: synthetic {old} -> 40, regular and forensic start, decrypted fixture, snapshot, replica and preferences")
