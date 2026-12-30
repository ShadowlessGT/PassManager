"""Inspect Play tracks and tester configuration without committing an edit."""
import importlib.util
import pathlib

path = pathlib.Path(__file__).resolve().parents[1] / "tools/play-release/Upload-Parola-Play.py"
spec = importlib.util.spec_from_file_location("parola_play", path)
play = importlib.util.module_from_spec(spec)
spec.loader.exec_module(play)
token = play.access_token()
edit = None
try:
    edit = str(play.request(play.BASE, token, "POST", {})["id"])
    base = play.BASE + "/" + edit
    for track in play.request(base + "/tracks", token).get("tracks", []):
        print("track", track.get("track"), [
            {"codes": r.get("versionCodes"), "status": r.get("status")}
            for r in track.get("releases", [])])
    testers = play.request(base + "/testers/internal", token)
    print("internal Google groups:", len(testers.get("googleGroups", [])))
    print("tester API fields:", sorted(testers))
    for b in play.request(base + "/bundles", token).get("bundles", []):
        if int(b["versionCode"]) == 40:
            print("bundle 40 SHA256:", b.get("sha256", "unavailable"))
finally:
    if edit:
        play.request(play.BASE + "/" + edit, token, "DELETE")
