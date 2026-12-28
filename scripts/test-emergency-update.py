"""Smoke-test an emergency update on a dedicated synthetic forensic AVD only."""
import re
import json
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

serial = sys.argv[1] if len(sys.argv) > 1 else ""
if not re.fullmatch(r"emulator-[0-9]+", serial):
    raise SystemExit("Explicit emulator serial required.")


def adb(*args):
    return subprocess.check_output(["adb", "-s", serial, *args], encoding="utf-8").strip()


if adb("shell", "getprop", "ro.kernel.qemu") != "1" or not adb(
        "emu", "avd", "name").splitlines()[0].startswith("parola-forensic-"):
    raise SystemExit("Dedicated forensic AVD required.")
package = "com.shadowlessstudios.passwordmanager"
if "versionCode=38" not in adb("shell", "dumpsys", "package", package):
    raise SystemExit("Emergency version 38 must already be installed on the test AVD.")


def nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/forensic-ui.xml")
    return list(ET.fromstring(adb("shell", "cat", "/sdcard/forensic-ui.xml")).iter("node"))


def wait(pattern):
    for _ in range(30):
        try:
            result = nodes()
            if any(re.search(pattern, n.get("text", "")) for n in result):
                return result
        except (subprocess.CalledProcessError, ET.ParseError):
            pass
        time.sleep(1)
    raise RuntimeError("Expected synthetic UI status not found: " + pattern)


def tap(node):
    x = list(map(int, re.findall(r"\d+", node.get("bounds", ""))))
    if len(x) != 4:
        raise RuntimeError("Missing bounds")
    adb("shell", "input", "tap", str((x[0]+x[2])//2), str((x[1]+x[3])//2))


def cls(items, name):
    return next(n for n in items if n.get("class") == "android.widget." + name)


def select(index):
    tap(cls(nodes(), "Spinner"))
    options = [n for n in nodes() if n.get("class") == "android.widget.CheckedTextView"]
    if len(options) <= index:
        raise RuntimeError("Missing synthetic candidate")
    tap(options[index])


def open_candidate(password, expected):
    tap(cls(nodes(), "EditText"))
    adb("shell", "input", "text", password)
    tap(cls(nodes(), "Button"))
    return wait(expected)

def exports():
    listing = adb("shell", "find /sdcard/Download -maxdepth 1 -name 'Parola-Recovery-*' 2>/dev/null")
    return {p for p in listing.splitlines() if re.fullmatch(
        r"/sdcard/Download/Parola-Recovery-[a-f0-9-]+\.parola", p)}


def export_one():
    buttons = [n for n in nodes() if n.get("class") == "android.widget.Button"]
    tap(buttons[1])
    picker = wait("SAVE")
    save = next(n for n in picker if n.get("resource-id") == "android:id/button1"
                and n.get("text", "").upper() == "SAVE")
    tap(save)
    wait("Export erstellt")


adb("shell", "svc", "wifi", "disable")
adb("shell", "svc", "data", "disable")
adb("shell", "am", "force-stop", package)
adb("shell", "am", "start", "-n", package + "/.VaultForensicActivity")
initial = wait("[1-9][0-9]* Format-Kandidaten")
total = int(next(re.search(r"(\d+) Format-Kandidaten", n.get("text", "")).group(1)
                 for n in initial if re.search(r"(\d+) Format-Kandidaten", n.get("text", ""))))
if total > 20:
    raise RuntimeError("Unexpected synthetic fixture size.")
select(1)
open_candidate("wrong", "Keine Bestätigung")
open_candidate("synthetic%soriginal%spassword", "AES-GCM bestätigt")
tap([n for n in nodes() if n.get("class") == "android.widget.Button"][1])
wait("Save|Save to|Downloads|Documents")
adb("shell", "input", "keyevent", "4")
wait("Vorschau gesperrt|Format-Kandidaten|AES-GCM|Keine Bestätigung")
counts = set()
for index in range(1, total+1):
    select(index)
    result = open_candidate("synthetic%soriginal%spassword", "AES-GCM bestätigt")
    for node in result:
        match = re.search(r"AES-GCM bestätigt\. (\d+) Einträge", node.get("text", ""))
        if match:
            counts.add(int(match.group(1)))
if not {0, 1}.issubset(counts):
    raise RuntimeError("Expected both empty and populated synthetic vaults.")
before = exports()
export_one()
middle = exports()
open_candidate("synthetic%soriginal%spassword", "AES-GCM bestätigt")
export_one()
after = exports()
if len(middle-before) != 1 or len(after-middle) != 1 or not middle.issubset(after):
    raise RuntimeError("Unique .parola exports were not created.")
for path in after-before:
    data = json.loads(adb("exec-out", "cat", path))
    if set(data) != {"v", "iterations", "salt", "nonce", "ciphertext", "updatedAt"}:
        raise RuntimeError("Unexpected export format.")
adb("shell", "am", "force-stop", package)
adb("shell", "am", "start", "-n", package + "/.VaultForensicActivity")
wait("[1-9][0-9]* Format-Kandidaten")
print("PASS: synthetic candidates, passwords, export cancellation, unique encrypted exports and restart.")
