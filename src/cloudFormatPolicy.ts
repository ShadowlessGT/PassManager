export type CloudFormatState='legacy'|'enabled'|'frozen';
export type CloudFormatMode='legacy'|'chunked'|'read-only';
/** Missing grants never enable a migration. A migrated account stays locked on revocation. */
export function cloudFormatMode(state:unknown,migrated:boolean):CloudFormatMode {
  if(state==='enabled')return 'chunked';
  return migrated?'read-only':'legacy';
}
