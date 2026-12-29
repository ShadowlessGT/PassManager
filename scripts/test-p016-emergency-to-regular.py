"""Run only on a fresh, dedicated P0.16 emulator. Never targets a physical device."""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

serial = sys.argv[1] if len(sys.argv) > 1 else ""
emergency = sys.argv[2] if len(sys.argv) > 2 else ""
if not re.fullmatch(r"emulator-\d+", serial) or not emergency:
    raise SystemExit("Explicit emulator serial and debug-signed emergency APK required.")

def adb(*args):
    return subprocess.check_output(["adb", "-s", serial, *args], text=True, encoding="utf-8").strip()

if adb("shell", "getprop", "ro.kernel.qemu") != "1":
    raise SystemExit("Emulator required.")
if not adb("emu", "avd", "name").splitlines()[0].startswith("parola-forensic-p016-"):
    raise SystemExit("Dedicated P0.16 AVD required.")
package = "com.shadowlessstudios.passwordmanager"
installed = subprocess.run(["adb", "-s", serial, "shell", "pm", "path", package], capture_output=True, text=True)
resume = len(sys.argv) > 3 and sys.argv[3] == "--resume-synthetic"
regular = len(sys.argv) > 3 and sys.argv[3] == "--resume-regular"
if "package:" in installed.stdout and not resume and not regular:
    raise SystemExit("Fresh dedicated emulator required; existing installation left untouched.")
if resume and "versionCode=38" not in adb("shell", "dumpsys", "package", package):
    raise SystemExit("Synthetic version 38 required for resume.")
if regular and "versionCode=39" not in adb("shell", "dumpsys", "package", package):
    raise SystemExit("Synthetic version 39 required for resume.")

def nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/p016-ui.xml")
    return list(ET.fromstring(adb("shell", "cat", "/sdcard/p016-ui.xml")).iter("node"))

def wait_text(pattern):
    for _ in range(30):
        try:
            items = nodes()
            if any(re.search(pattern, n.get("text", "")) for n in items):
                return items
        except (subprocess.CalledProcessError, ET.ParseError):
            pass
        time.sleep(1)
    raise RuntimeError("Expected UI state not found: " + pattern)

def tap(node):
    box = list(map(int, re.findall(r"\d+", node.get("bounds", ""))))
    if len(box) != 4:
        raise RuntimeError("Missing bounds")
    adb("shell", "input", "tap", str((box[0]+box[2])//2), str((box[1]+box[3])//2))

if not resume and not regular:
    adb("shell", "svc", "wifi", "disable")
    # Wi-Fi-only emulator images can lack the telephony service entirely.
    if "not found" not in adb("shell", "service", "check", "phone").lower():
        adb("shell", "svc", "data", "disable")
    adb("install", emergency)
    adb("shell", "am", "start", "-n", package + "/.SyntheticRecoveryFixtureActivity")
    wait_text("SYNTHETIC_FIXTURE_READY")
if not regular:
    adb("install", "-r", "android/app/build/outputs/apk/debug/app-debug.apk")
if "versionCode=39" not in adb("shell", "dumpsys", "package", package):
    raise RuntimeError("Version 39 not installed")
adb("shell", "am", "start", "-n", package + "/.RecoveryGateActivity")
items = wait_text("Notfallzugriff / Sicherungen")
if not any("Nativen forensischen Zugriff" in n.get("text", "") for n in items):
    tap(next(n for n in items if "Notfallzugriff / Sicherungen" in n.get("text", "")))
items = wait_text("Nativen forensischen Zugriff")
tap(next(n for n in items if "Nativen forensischen Zugriff" in n.get("text", "")))
items = wait_text("[1-9][0-9]* Format-Kandidaten")
tap(next(n for n in items if n.get("class") == "android.widget.Spinner"))
items = wait_text("Native Kopie")
tap(next(n for n in items if n.get("class") == "android.widget.CheckedTextView" and "Native Kopie" in n.get("text", "")))
time.sleep(1)
items = nodes()
if not any(n.get("class") == "android.widget.EditText" for n in items):
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    items = wait_text("Ursprüngliches Master-Passwort")
tap(next(n for n in items if n.get("class") == "android.widget.EditText"))
adb("shell", "input", "text", "synthetic-update-password")
items = nodes()
tap(next(n for n in items if n.get("class") == "android.widget.Button"))
wait_text("AES-GCM bestätigt.*1 Einträge")
print("PASS: " + ("regular 39 resume" if regular else "emergency 38 to regular 39") + ", decrypted synthetic native generation.")
