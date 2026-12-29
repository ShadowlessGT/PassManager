"""Local OTA integration test. Requires a debug APK on a dedicated emulator."""
import hashlib
import http.server
import io
import re
import subprocess
import sys
import threading
import time
import xml.etree.ElementTree as ET
import zipfile

serial = sys.argv[1] if len(sys.argv) > 1 else ""
if not re.fullmatch(r"emulator-[0-9]+", serial):
    raise SystemExit("Dedicated emulator required")

def adb(*args):
    return subprocess.check_output(["adb", "-s", serial, *args], text=True, encoding="utf-8",
                                   stderr=subprocess.DEVNULL).strip()

if adb("shell", "getprop", "ro.kernel.qemu") != "1" or not adb("emu", "avd", "name").splitlines()[0].startswith("parola-forensic-p016-"):
    raise SystemExit("Dedicated P0.16 emulator required")
package = "com.shadowlessstudios.passwordmanager"
adb("shell", "run-as", package, "id")

def events():
    try:
        return adb("shell", "run-as", package, "cat", "files/p016-ota-qa/events").splitlines()
    except subprocess.CalledProcessError:
        return []

def bundle(kind, ready):
    data = io.BytesIO()
    html = "<!doctype html><meta charset=utf-8><script>window.parolaQaBundle='" + kind + "';"
    if ready:
        html += "Capacitor.nativePromise('CapacitorUpdater','notifyAppReady',{});"
    html += "</script><p>Synthetic OTA fixture</p>"
    with zipfile.ZipFile(data, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("index.html", html)
    return data.getvalue()

run = str(int(time.time()))
good, broken = "good"+run, "broken"+run
bundles = {"/good.zip": bundle(good, True), "/broken.zip": bundle(broken, False)}

class Server(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        data = bundles.get(self.path)
        if data is None:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def log_message(self, *args):
        pass

server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Server)
threading.Thread(target=server.serve_forever, daemon=True).start()

def stop():
    adb("shell", "am", "force-stop", package)

def wait_event(event, start, timeout=150):
    until = time.time() + timeout
    while time.time() < until:
        new = events()[start:]
        if any(x.endswith("-failed") for x in new):
            raise RuntimeError("OTA fixture failed: " + str(new[-8:]))
        if event in new:
            return start + new.index(event) + 1
        time.sleep(2)
    raise RuntimeError("Missing " + event + ": " + str(events()[start:][-8:]))

try:
    stop()
    adb("shell", "am", "start", "-n", package + "/.ForensicFixtureActivity")
    for _ in range(40):
        time.sleep(1)
        try:
            adb("shell", "uiautomator", "dump", "/sdcard/p016-ota-ui.xml")
            tree = ET.fromstring(adb("shell", "cat", "/sdcard/p016-ota-ui.xml"))
            if any(n.get("text") == "SYNTHETIC_FIXTURE_READY" for n in tree.iter("node")):
                break
        except (subprocess.CalledProcessError, ET.ParseError):
            pass
    else:
        raise RuntimeError("Synthetic vault fixture not ready")
    for path, version in [("/good.zip", "0.7."+run+"1"), ("/broken.zip", "0.7."+run+"2")]:
        start = len(events())
        stop()
        url = "http://10.0.2.2:" + str(server.server_port) + path
        sha = hashlib.sha256(bundles[path]).hexdigest()
        adb("shell", "am", "start", "-n", package + "/.OtaFixtureActivity",
            "--es", "url", url, "--es", "sha", sha, "--es", "version", version)
        started = wait_event("download-started", start)
        end = wait_event(good+"-ok" if path == "/good.zip" else broken+"-ok", started)
        if path == "/broken.zip":
            wait_event(good+"-ok", end, timeout=180)
            print("PASS watchdog rollback with authenticated synthetic snapshot")
        else:
            print("PASS local OTA with authenticated synthetic snapshot")
finally:
    stop()
    server.shutdown()
