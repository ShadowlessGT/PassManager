"""Signed OTA integration on an explicitly named, dedicated synthetic AVD."""
import re
import subprocess
import sys
import time
import urllib.request
import json

serial=sys.argv[1] if len(sys.argv)>1 else ""
if not re.fullmatch(r"emulator-[0-9]+",serial):
    raise SystemExit("Dedicated emulator required")
def adb(*args):
    return subprocess.check_output(["adb","-s",serial,*args],text=True,encoding="utf-8",
        stderr=subprocess.DEVNULL).strip()
if adb("shell","getprop","ro.kernel.qemu")!="1" or not adb("emu","avd","name").splitlines()[0].startswith("parola-forensic-p016-"):
    raise SystemExit("Dedicated P0.16 emulator required")
package="com.shadowlessstudios.passwordmanager"
adb("shell","run-as",package,"id")
def stop():adb("shell","am","force-stop",package)
def events():
    try:return adb("shell","run-as",package,"cat","files/p016-signed-qa/events").splitlines()
    except subprocess.CalledProcessError:return []
def wait(event,start,timeout=180):
    end=time.time()+timeout
    while time.time()<end:
        new=events()[start:]
        if event in new:return start+new.index(event)+1
        if "install-failed" in new:raise RuntimeError("Signed OTA installation failed")
        time.sleep(2)
    raise RuntimeError("Missing "+event+": "+str(events()[start:][-8:]))
server=subprocess.Popen(["node","scripts/p016-signed-ota-server.mjs","18765"],stdout=subprocess.PIPE,
    stderr=subprocess.PIPE,text=True,encoding="utf-8")
try:
    if server.stdout.readline().strip()!="P016_LOCAL_SERVER_READY":
        raise RuntimeError("Local OTA server failed: "+server.stderr.read())
    with urllib.request.urlopen("http://127.0.0.1:18765/status",timeout=5) as response:
        markers=json.load(response)
    stop()
    adb("shell","am","start","-n",package+"/.ForensicFixtureActivity","--ez","keepFilled","true")
    # The debug fixture seeds only synthetic vaults on this dedicated AVD.
    ui="/sdcard/p016-signed-ui-"+str(time.time_ns())+".xml"
    for _ in range(60):
        time.sleep(1)
        try:
            output=adb("shell","uiautomator","dump",ui)
            if "dumped" in output and "SYNTHETIC_FIXTURE_READY" in adb("shell","cat",ui):break
        except subprocess.CalledProcessError:pass
    else:raise RuntimeError("Synthetic fixture did not start")
    for kind in [markers["good"],markers["broken"]]:
        start=len(events());stop()
        adb("shell","am","start","-n",package+"/.SignedOtaFixtureActivity",
            "--es","base","http://10.0.2.2:18765")
        wait("signature-ok",start);wait("preservation-ok",start)
        end=wait(kind+"-ok",start)
        if kind==markers["broken"]:
            wait(markers["good"]+"-ok",end,240)
        print("PASS signed OTA",kind,"with unchanged decrypted synthetic vault")
        if kind==markers["good"]:
            req=urllib.request.Request("http://127.0.0.1:18765/mode/broken",method="POST")
            urllib.request.urlopen(req,timeout=5).close()
    req=urllib.request.Request("http://127.0.0.1:18765/mode/tampered",method="POST")
    urllib.request.urlopen(req,timeout=5).close()
    start=len(events());stop()
    adb("shell","am","start","-n",package+"/.SignedOtaFixtureActivity","--es","base","http://10.0.2.2:18765")
    wait("signature-ok",start);wait("install-failed",start)
    wait(markers["good"]+"-ok",start)
    print("PASS altered OTA archive rejected; previous synthetic vault retained")
    req=urllib.request.Request("http://127.0.0.1:18765/mode/interrupted",method="POST")
    urllib.request.urlopen(req,timeout=5).close()
    start=len(events());stop()
    adb("shell","am","start","-n",package+"/.SignedOtaFixtureActivity","--es","base","http://10.0.2.2:18765")
    wait("download-started",start)
    for _ in range(60):
        with urllib.request.urlopen("http://127.0.0.1:18765/status",timeout=5) as response:
            if json.load(response)["interruptedStarted"]:break
        time.sleep(1)
    else:raise RuntimeError("Interrupted download did not start")
    stop();start=len(events())
    adb("shell","am","start","-n",package+"/.SignedOtaFixtureActivity","--es","base","http://10.0.2.2:18765",
        "--ez","observeOnly","true")
    wait(markers["good"]+"-ok",start)
    print("PASS interrupted OTA download retained previous synthetic vault")
finally:
    stop()
    server.terminate()
    server.wait(timeout=10)
