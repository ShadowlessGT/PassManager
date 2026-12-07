import {describe,expect,it} from 'vitest';
import { makeField } from './types';
import { freeEntryEditError } from './featureGate';
import { categoriesForVault, ensureEntryCategories } from './categories';
import { emptyNetwork, isNetworkEntry, makeNetworkEntry, networkDraft, parseWifiQr, validateNetwork, wifiQrPayload, wifiConnectionError } from './networkEntries';
import { normalizePreferences } from './preferences';

describe('network entries and local WLAN QR',()=>{
 it('round-trips separators and Unicode exactly',()=>{
  const d={...emptyNetwork(),name:'QA',ssid:'QA; Test: "ü"\\',password:'qa;\\:,"test',security:'SAE' as const,hidden:true};
  const parsed=parseWifiQr(wifiQrPayload(d));
  expect(parsed.ssid).toBe(d.ssid);expect(parsed.password).toBe(d.password);expect(parsed.security).toBe('SAE');expect(parsed.hidden).toBe(true);
 });
 it('supports open, WPA2, WEP, and WPA3 QR formats',()=>{
  expect(parseWifiQr('WIFI:T:nopass;S:QA open;;').password).toBe('');
  expect(parseWifiQr('WIFI:T:WPA2;S:QA;P:synthetic;;').security).toBe('WPA');
  expect(parseWifiQr('WIFI:T:WEP;S:QA;P:synthetic;;').security).toBe('WEP');
  expect(parseWifiQr('WIFI:T:WPA3;S:QA;P:synthetic;;').security).toBe('SAE');
 });
 it('rejects non-WLAN, enterprise, ambiguous and incomplete codes',()=>{
  for(const payload of ['https://example.test','WIFI:T:WPA;S:QA;S:other;P:secret;;','WIFI:T:WPA;S:QA;;','WIFI:T:WPA2-EAP;S:QA;P:secret;E:PEAP;;','WIFI:T:nopass;S:QA;P:secret;;','WIFI:T:WPA;S:QA;P:secret\\'])expect(()=>parseWifiQr(payload)).toThrow();
 });
 it('allows missing password for a manual SSID draft but never generates a broken QR',()=>{
  const d={...emptyNetwork(),name:'QA',ssid:'QA',security:'WPA' as const};
  expect(validateNetwork(d)).toBeNull();expect(()=>wifiQrPayload(d)).toThrow();
  expect(validateNetwork({...d,ssid:'ü'.repeat(17)})).toMatch(/SSID/);
 });
 it('preserves ordinary vault data and stable custom field ids during editing',()=>{
  const initial=makeNetworkEntry({...emptyNetwork(),name:'QA',ssid:'QA',security:'WPA',password:'synthetic'});
  const old={...initial,categories:['WLAN','Privat'],notes:'old',fields:[...initial.fields!,makeField('Other','secret','old-secret')]};
  const next=makeNetworkEntry({...networkDraft(old),router:'192.168.0.1'},old);
  expect(next.id).toBe(old.id);expect(next.categories).toEqual(['Privat','WLAN']);
  expect(next.notes).toBe('old');expect(next.fields?.find(f=>f.label==='SSID')?.id).toBe(old.fields.find(f=>f.label==='SSID')?.id);
  expect(next.fields?.find(f=>f.label==='Other')?.value).toBe('old-secret');
 });
 it('keeps network fields available in Free but not arbitrary extra fields',()=>{
  const w=makeNetworkEntry({...emptyNetwork(),name:'QA',ssid:'QA',security:'WPA',password:'synthetic'});
  expect(isNetworkEntry(w)).toBe(true);expect(freeEntryEditError(undefined,w)).toBeNull();
  expect(freeEntryEditError(w,{...w,fields:[...w.fields!,makeField('Other','text','not allowed')]})).toMatch(/Ultra/);
  const lan=makeNetworkEntry({...emptyNetwork('lan'),name:'QA LAN',router:'192.168.0.2',username:'qa',password:'synthetic'});
  expect(networkDraft(lan).kind).toBe('lan');expect(freeEntryEditError(undefined,lan)).toBeNull();
  const v=ensureEntryCategories({version:1,entries:[w,lan]},w);
  expect(categoriesForVault(v).map(c=>[c.name,c.icon])).toEqual([['LAN','wifi'],['WLAN','wifi']]);
 });
 it('validates Android connection handoff without restricting ordinary saved entries',()=>{
  const d={...emptyNetwork(),name:'QA',ssid:'QA',security:'WPA' as const,password:'synthetic-pass'};
  expect(wifiConnectionError(d)).toBeNull();
  expect(wifiConnectionError({...d,password:''})).toMatch(/WPA/);
  expect(wifiConnectionError({...d,password:'a'.repeat(64)})).toMatch(/WPA/);
  expect(wifiConnectionError({...d,security:'WEP'})).toMatch(/Einstellungen/);
  expect(wifiConnectionError({...d,security:'unknown'})).toMatch(/Einstellungen/);
  expect(wifiConnectionError({...d,security:'SAE'})).toBeNull();
  expect(wifiConnectionError({...d,security:'nopass',password:''})).toBeNull();
  expect(wifiConnectionError({...d,kind:'lan'})).toMatch(/Nur WLAN/);
 });
 it('automatic suggestions default off and persist only the opt-in flag',()=>{
  expect(normalizePreferences({}).wifiSuggestionsEnabled).toBe(false);
  expect(normalizePreferences({wifiSuggestionsEnabled:true}).wifiSuggestionsEnabled).toBe(true);
  expect(normalizePreferences({wifiSuggestionsEnabled:'yes'}).wifiSuggestionsEnabled).toBe(false);
 });
});
