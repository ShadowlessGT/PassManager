"""Run only on a dedicated parola-forensic-* Android emulator."""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

serial = sys.argv[1] if len(sys.argv) > 1 else ""
if not re.fullmatch(r"emulator-[0-9]+", serial):
    raise SystemExit("An explicit emulator serial is required.")


def adb(*args):
    return subprocess.check_output(["adb", "-s", serial, *args], encoding="utf-8").strip()


if adb("shell", "getprop", "ro.kernel.qemu") != "1":
    raise SystemExit("Target is not an emulator.")
if not adb("emu", "avd", "name").splitlines()[0].startswith("parola-forensic-"):
    raise SystemExit("Target is not a dedicated forensic AVD.")

package = "com.shadowlessstudios.passwordmanager"
apk = "android/app/build/outputs/apk/debug/app-debug.apk"


def nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/forensic-ui.xml")
    return list(ET.fromstring(adb("shell", "cat", "/sdcard/forensic-ui.xml")).iter("node"))


def tap(node):
    coords = list(map(int, re.findall(r"\d+", node.get("bounds", ""))))
    if len(coords) != 4:
        raise RuntimeError("Missing UI bounds")
    adb("shell", "input", "tap", str((coords[0] + coords[2]) // 2), str((coords[1] + coords[3]) // 2))


def by_class(items, name):
    return next(n for n in items if n.get("class") == "android.widget." + name)


def wait_for(pattern):
    for _ in range(30):
        try:
            items = nodes()
        except subprocess.CalledProcessError:
            time.sleep(2)
            continue
        if any(re.search(pattern, n.get("text", "")) for n in items):
            return items
        time.sleep(1)
    raise RuntimeError("Expected synthetic status not found")


def launch_forensic():
    adb("shell", "am", "force-stop", package)
    adb("shell", "am", "start", "-n", package + "/.VaultForensicActivity")
    return wait_for(r"2 Format-Kandidaten")


def unlock():
    items = nodes()
    tap(by_class(items, "Spinner"))
    choices = [n for n in nodes() if n.get("class") == "android.widget.CheckedTextView"]
    if len(choices) < 2:
        raise RuntimeError("No synthetic candidate available")
    tap(choices[1])
    items = nodes()
    tap(by_class(items, "EditText"))
    adb("shell", "input", "text", "synthetic%soriginal%spassword")
    tap(by_class(nodes(), "Button"))
    return wait_for("AES-GCM bestätigt")


installed = subprocess.run(["adb", "-s", serial, "shell", "pm", "path", package],
                           capture_output=True, text=True).stdout.strip()
resume = len(sys.argv) > 2 and sys.argv[2] == "--resume-fixture"
if installed and not resume:
    raise SystemExit("Use a fresh dedicated AVD without the Parola package.")
if resume and not installed:
    raise SystemExit("The synthetic fixture package is missing.")
adb("shell", "svc", "wifi", "disable")
adb("shell", "svc", "data", "disable")
if not resume:
    adb("install", apk)
    adb("shell", "am", "start", "-n", package + "/.ForensicFixtureActivity")
    wait_for("SYNTHETIC_FIXTURE_READY")
launch_forensic()
unlock()
adb("shell", "am", "force-stop", package)
adb("install", "-r", apk)
launch_forensic()
adb("shell", "am", "start", "-n", package + "/.MainActivity")
time.sleep(8)
launch_forensic()
unlock()
print("PASS: synthetic WebView records survived APK replacement and normal startup.")
