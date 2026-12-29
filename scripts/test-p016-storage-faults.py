"""Kill only a verified dedicated emulator during synthetic storage operations."""
import re
import subprocess
import sys
import time
import uuid

serial = sys.argv[1] if len(sys.argv) > 1 else ""
if not re.fullmatch(r"emulator-[0-9]+", serial):
    raise SystemExit("Explicit dedicated emulator required")

def adb(*args):
    return subprocess.check_output(["adb", "-s", serial, *args], text=True, encoding="utf-8",
                                   stderr=subprocess.DEVNULL).strip()

if adb("shell", "getprop", "ro.kernel.qemu") != "1" or not adb("emu", "avd", "name").splitlines()[0].startswith("parola-forensic-p016-"):
    raise SystemExit("Dedicated P0.16 emulator required")
package = "com.shadowlessstudios.passwordmanager"
adb("shell", "run-as", package, "id")  # Debug build required.

def stop():
    adb("shell", "am", "force-stop", package)

def start(mode, phase="", run=""):
    stop()
    adb("shell", "am", "start", "-n", package + "/.StorageFaultFixtureActivity",
        "--es", "mode", mode, "--es", "phase", phase or "none", "--es", "run", run or str(uuid.uuid4()))

def wait(expected):
    for _ in range(100):
        try:
            status = adb("shell", "run-as", package, "cat", "files/p016-fault-test/status")
            if status == expected:
                return
            if status == "FAIL":
                raise RuntimeError("Fixture failed")
        except subprocess.CalledProcessError:
            pass
        time.sleep(.2)
    raise RuntimeError("Missing fixture phase: " + expected)

for phase in ["encrypt", "before-open", "after-open", "after-write", "after-sync", "after-finish", "after-verify"]:
    start("init"); wait("initialized")
    start("run", phase); wait(phase)
    start("verify"); wait("verified-new" if phase in ["after-finish", "after-verify"] else "verified-old")
    print("PASS interruption", phase)
start("init"); wait("initialized")
start("space"); wait("space-rejected")
start("verify"); wait("verified-old")
print("PASS simulated insufficient space")
run = str(uuid.uuid4())
start("migrate", "copy", run); wait("copy")
start("verify-migration", run=run); wait("migration-verified")
print("PASS interrupted WebView preservation and retry")
start("prune"); wait("prune-verified")
print("PASS native retention guard and protected copies")
stop()
