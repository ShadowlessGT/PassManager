export type IncrementalStatus='active'|'available'|'not-authorized'|'frozen';

// A head records history, never permission to write.
export function resolveIncrementalStatus(state:unknown,hasHead:boolean):IncrementalStatus {
  if(state==='frozen')return 'frozen';
  if(state!=='enabled')return hasHead?'frozen':'not-authorized';
  return hasHead?'active':'available';
}
