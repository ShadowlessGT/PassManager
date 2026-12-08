#!/usr/bin/env python3
"""Explicit owner-approved full production promotion of existing signed VC37."""
import argparse, datetime, importlib.util, json, pathlib, sys
loc=pathlib.Path(__file__).resolve()
spec=importlib.util.spec_from_file_location('parola_publisher',loc.with_name('Upload-Parola-Play.py'))
play=importlib.util.module_from_spec(spec)
assert spec and spec.loader
spec.loader.exec_module(play)
NEW=37
OLD=32
NAME='0.7.20'
SHA='609efa64b59cc365cb48ca9b42c1e9bcbf3927ceccb7b5bb8bcff9ba7b46370d'

def state(tracks,name):
    return next((t.get('releases',[]) for t in tracks if t.get('track')==name),[])

def summary(rels):
    return [(r.get('status'),tuple(map(str,r.get('versionCodes',[]))),r.get('userFraction')) for r in rels]

def main():
    p=argparse.ArgumentParser()
    g=p.add_mutually_exclusive_group(required=True)
    g.add_argument('--validate',action='store_true')
    g.add_argument('--publish',action='store_true')
    args=p.parse_args()
    code,name,path=play.release()
    if (code,name)!=(NEW,NAME) or play.verify_aab(path)!=SHA:
        raise RuntimeError('Unexpected source version or signed bundle hash')
    token=play.access_token()
    edit=None
    try:
        edit=str(play.request(play.BASE,token,'POST',{})['id'])
        base=play.BASE+'/'+edit
        tracks=play.request(base+'/tracks',token).get('tracks',[])
        bundles=play.request(base+'/bundles',token).get('bundles',[])
        match=next((b for b in bundles if int(b['versionCode'])==NEW),None)
        if not match or match.get('sha256','').lower()!=SHA:
            raise RuntimeError('Google Play bundle hash mismatch or missing')
        before=summary(state(tracks,'production'))
        internal=summary(state(tracks,'internal'))
        print('PRODUCTION_BEFORE='+repr(before),flush=True)
        print('INTERNAL_BEFORE='+repr(internal),flush=True)
        if before==[('completed',(str(NEW),),None)]:
            print('PRODUCTION_ALREADY_CONFIRMED=TRUE',flush=True);return 0
        if before!=[('completed',(str(OLD),),None)] or internal!=[('completed',(str(NEW),),None)]:
            raise RuntimeError('Unexpected production or internal state; no track changed')
        release={'versionCodes':[str(NEW)],'name':'37 (0.7.20) – Konto, WLAN und Bedienung','status':'completed','releaseNotes':[
          {'language':'de-DE','text':'Neu: Intelligenter Text- und PDF-Import, WLAN- und LAN-Verwaltung mit QR-Codes, zentraler Kontobereich und verschlüsselte Cloud-Sicherung ohne Bilder. Sicherungsdateien lokal oder über verfügbare Cloud-Dateianbieter speichern. Favoriten und Statistiken in beiden Bedienmodi. Verbesserte Android-Zurück-Navigation und Kontositzung.'},
          {'language':'en-US','text':'New: Smart text and PDF import, Wi-Fi and LAN management with QR codes, a unified account area and encrypted image-free cloud backups. Save backup files locally or through available cloud file providers. Favorites and statistics in both interface modes. Improved Android back navigation and account session handling.'}]}
        play.request(base+'/tracks/production',token,'PUT',{'track':'production','releases':[release]})
        play.request(base+':validate',token,'POST',{})
        print('PRODUCTION_FULL_RELEASE_VALIDATED=TRUE',flush=True)
        if args.validate:
            print('VALIDATION_ONLY_NOT_COMMITTED=TRUE',flush=True);return 0
        play.request(base+':commit',token,'POST',{})
        edit=None
        print('GOOGLE_PLAY_COMMIT_ACKNOWLEDGED=TRUE',flush=True)
        edit=str(play.request(play.BASE,token,'POST',{})['id'])
        after=play.request(play.BASE+'/'+edit+'/tracks',token).get('tracks',[])
        prod=summary(state(after,'production'))
        print('PRODUCTION_AFTER='+repr(prod),flush=True)
        if prod!=[('completed',(str(NEW),),None)]:
            raise RuntimeError('Committed but production readback differs; inspect console')
        other=lambda ts:{t['track']:summary(t.get('releases',[])) for t in ts if t['track']!='production'}
        if other(tracks)!=other(after):raise RuntimeError('Other track state changed; inspect console')
        report=loc.parent/'out'/'parola-production-vc37.json'
        report.write_text(json.dumps({'status':'production-completed','versionCode':NEW,'versionName':NAME,'sha256':SHA,'otherTracksUnchanged':True,'committedUtc':datetime.datetime.now(datetime.timezone.utc).isoformat()},indent=2)+'\n','utf-8')
        print('PRODUCTION_FULL_RELEASE_CONFIRMED=TRUE',flush=True)
        print('OTHER_TRACKS_UNCHANGED=TRUE',flush=True)
        return 0
    finally:
        if edit:
            try:play.request(play.BASE+'/'+edit,token,'DELETE')
            except Exception:print('WARNING_TEMP_EDIT_CLEANUP_FAILED',flush=True)

if __name__=='__main__':
    try:sys.exit(main())
    except Exception as e:
        print('PRODUCTION_RELEASE_FAILED='+type(e).__name__+': '+str(e)[:1000],flush=True);sys.exit(1)