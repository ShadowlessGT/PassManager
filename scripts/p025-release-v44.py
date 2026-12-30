"""Publish the pinned, signed V44 bundle to the existing internal track only."""
import datetime
import hashlib
import importlib.util
import json
import pathlib
import re
import subprocess
import sys

root = pathlib.Path(__file__).resolve().parents[1]
path = root / "tools/play-release/Upload-Parola-Play.py"
spec = importlib.util.spec_from_file_location("parola_play", path)
play = importlib.util.module_from_spec(spec)
spec.loader.exec_module(play)
aab = root / "tools/play-release/out/Parola-v0.7.26-vc44-P024-SIGNED.aab"
expected = "8c132aee521f57034e944e63e53b20551c8f3263b3ba2f8ed72e75ab7bb174bd"
certificate = "A8A469040A767DA4F30AF2AF7CFB0136BE8EAF2833133D8B0447100C1FCD3E43"
if sys.argv[1:] != ["--approved-internal-only"]:
    raise SystemExit("Explicit internal release approval required")
if play.verify_aab(aab) != expected:
    raise SystemExit("AAB checksum mismatch")
keytool = pathlib.Path(r"C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe")
cert = subprocess.run([str(keytool), "-J-Duser.language=en", "-printcert", "-jarfile", str(aab)],
                      capture_output=True, text=True, check=True, timeout=60).stdout
match = re.search(r"SHA256:\s*([0-9A-Fa-f:]+)", cert)
if not match or match.group(1).replace(":", "").upper() != certificate:
    raise SystemExit("Unexpected upload certificate")
subprocess.run([sys.executable, str(root / "scripts/verify-p024-candidate.py"), str(aab),
                "--require-signature"], check=True, stdout=subprocess.DEVNULL)
token = play.access_token()
edit = None
committed = False
def codes(track):
    return sorted(int(v) for r in track.get("releases", []) for v in r.get("versionCodes", []))
def tracks(base):
    return {t["track"]: t for t in play.request(base + "/tracks", token).get("tracks", [])}
try:
    edit = str(play.request(play.BASE, token, "POST", {})["id"])
    base = play.BASE + "/" + edit
    before = tracks(base)
    testers = play.request(base + "/testers/internal", token)
    bundles = play.request(base + "/bundles", token).get("bundles", [])
    current = next((b for b in bundles if int(b["versionCode"]) == 44), None)
    if current:
        if current.get("sha256", "").lower() != expected:
            raise RuntimeError("Version 44 belongs to a different bundle")
    else:
        highest = max([int(b["versionCode"]) for b in bundles] +
                      [v for t in before.values() for v in codes(t)] + [0])
        if highest >= 44:
            raise RuntimeError("Version code is no longer available")
        url = ("https://androidpublisher.googleapis.com/upload/androidpublisher/v3/"
               f"applications/{play.APP}/edits/{edit}/bundles?uploadType=media")
        uploaded = play.request(url, token, "POST", aab.read_bytes(), timeout=900, binary=True)
        if int(uploaded.get("versionCode", 0)) != 44 or uploaded.get("sha256", "").lower() != expected:
            raise RuntimeError("Uploaded bundle identity mismatch")
    release = {"versionCodes": ["44"], "status": "completed", "name": "44 (0.7.26) – interner Praxistest"}
    play.request(base + "/tracks/internal", token, "PUT", {"track": "internal", "releases": [release]})
    play.request(base + ":validate", token, "POST", {})
    play.request(base + ":commit", token, "POST", {}, timeout=120)
    committed = True
    edit = None
    edit = str(play.request(play.BASE, token, "POST", {})["id"])
    base = play.BASE + "/" + edit
    after = tracks(base)
    actual = next((b for b in play.request(base + "/bundles", token).get("bundles", [])
                   if int(b["versionCode"]) == 44), None)
    if not actual or actual.get("sha256", "").lower() != expected or 44 not in codes(after.get("internal", {})):
        raise RuntimeError("Committed release not yet confirmed")
    if any(codes(t) != codes(after.get(k, {})) for k, t in before.items() if k != "internal"):
        raise RuntimeError("Other track state changed; inspect Play Console")
    if play.request(base + "/testers/internal", token) != testers:
        raise RuntimeError("Internal tester configuration changed")
    report = {"status": "internal-released", "versionCode": 44, "versionName": "0.7.26",
              "sha256": expected.upper(), "otherTracksUnchanged": True, "testersUnchanged": True,
              "testLink": "https://play.google.com/apps/testing/" + play.APP,
              "verifiedUtc": datetime.datetime.now(datetime.timezone.utc).isoformat()}
    (play.OUT / "parola-internal-vc44.json").write_text(json.dumps(report, indent=2) + "\n", "utf-8")
    print(json.dumps(report))
finally:
    if edit:
        try:
            play.request(play.BASE + "/" + edit, token, "DELETE")
        except Exception:
            print("Temporary edit cleanup unconfirmed", file=sys.stderr)
    if committed:
        print("PLAY_COMMIT_COMPLETED=true")
