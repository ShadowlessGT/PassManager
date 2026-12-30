"""Read Play bundle/track state in an uncommitted edit, then discard the edit."""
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
    bundles = play.request(base + "/bundles", token).get("bundles", [])
    tracks = play.request(base + "/tracks", token).get("tracks", [])
    used = any(int(b["versionCode"]) == 43 for b in bundles)
    used |= any(str(v) == "43" for t in tracks for r in t.get("releases", []) for v in r.get("versionCodes", []))
    print("VERSION_CODE_43_LISTED=" + str(used).lower())
    print("NO_UPLOAD_OR_TRACK_CHANGE=true")
finally:
    if edit:
        play.request(play.BASE + "/" + edit, token, "DELETE")
