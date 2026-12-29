"""Interrupt real WebView IndexedDB transactions on a dedicated debug emulator."""
import re
import subprocess
import sys
import time
import uuid

serial=sys.argv[1] if len(sys.argv)>1 else ""
if not re.fullmatch(r"emulator-[0-9]+",serial):
    raise SystemExit("Dedicated emulator required")
def adb(*args):
    return subprocess.check_output(["adb","-s",serial,*args],text=True,encoding="utf-8",stderr=subprocess.DEVNULL).strip()
if adb("shell","getprop","ro.kernel.qemu")!="1" or not adb("emu","avd","name").splitlines()[0].startswith("parola-forensic-p016-"):
    raise SystemExit("Dedicated P0.16 emulator required")
package="com.shadowlessstudios.passwordmanager"
adb("shell","run-as",package,"id")
def stop():
    adb("shell","am","force-stop",package)
def seed():
    stop()
    adb("shell","am","start","-n",package+"/.ForensicFixtureActivity")
    ui="/sdcard/p016-idb-seed-"+str(uuid.uuid4())+".xml"
    for _ in range(60):
        time.sleep(1)
        try:
            output=adb("shell","uiautomator","dump",ui)
            if "dumped" in output and "SYNTHETIC_FIXTURE_READY" in adb("shell","cat",ui):return
        except subprocess.CalledProcessError:pass
    raise RuntimeError("Synthetic seed not ready")
def start(mode):
    stop()
    run=str(uuid.uuid4())
    adb("shell","am","start","-n",package+"/.IdbFaultFixtureActivity","--es","mode",mode,"--es","run",run)
    return run
def wait(expected,run):
    for _ in range(120):
        try:
            value=adb("shell","run-as",package,"cat","files/p016-idb-status-"+run)
            if value==expected:return
            if value=="failed":raise RuntimeError("IndexedDB fixture failed")
        except subprocess.CalledProcessError:
            pass
        time.sleep(.25)
    raise RuntimeError("Missing phase "+expected)
seed()
for phase in ["before-write","after-write","migration"]:
    run=start(phase);wait(phase,run)
    run=start("verify");wait("verified",run)
    print("PASS IndexedDB process interruption",phase)
stop()
