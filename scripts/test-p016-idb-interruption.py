"""Interrupt real WebView IndexedDB transactions on a dedicated debug emulator."""
import re
import subprocess
import sys
import time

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
def start(mode):
    stop()
    adb("shell","am","start","-n",package+"/.IdbFaultFixtureActivity","--es","mode",mode)
def wait(expected):
    for _ in range(120):
        try:
            value=adb("shell","run-as",package,"cat","files/p016-idb-status")
            if value==expected:return
            if value=="failed":raise RuntimeError("IndexedDB fixture failed")
        except subprocess.CalledProcessError:
            pass
        time.sleep(.25)
    raise RuntimeError("Missing phase "+expected)
for phase in ["before-write","after-write","migration"]:
    start(phase);wait(phase)
    start("verify");wait("verified")
    print("PASS IndexedDB process interruption",phase)
stop()
