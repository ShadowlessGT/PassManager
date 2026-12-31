export type CloudSettingsMode='legacy'|'active'|'available'|'not-authorized'|'frozen'|'unknown';
export function cloudSettingsMode(enabled:boolean,uid:string|null,
  status:{uid:string;state:Exclude<CloudSettingsMode,'legacy'>}|null,confirmedUid:string|null):CloudSettingsMode {
  if(!enabled)return 'legacy';
  if(!uid)return 'unknown';
  const current=status?.uid===uid?status.state:null;
  if(current==='frozen')return 'frozen';
  if(current==='active' || confirmedUid===uid)return 'active';
  return current??'unknown';
}
