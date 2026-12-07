import {useLayoutEffect,useRef} from 'react';

// Only the foremost active layer consumes back. Busy layers consume without
// closing; priority makes nested dialogs independent of React mount order.
type Layer={priority:number;close:()=>void};
const layers:Layer[]=[];
export function registerBackLayer(priority:number,close:()=>void):()=>void{
 const layer={priority,close};layers.push(layer);
 return()=>{const i=layers.indexOf(layer);if(i>=0)layers.splice(i,1);};
}
export function closeTopBackLayer():boolean{
 let top:Layer|undefined;
 for(const layer of layers)if(!top||layer.priority>=top.priority)top=layer;
 if(!top)return false;
 top.close();return true;
}
export function useBackLayer(close:()=>void,enabled=true,priority=10){
 const latest=useRef(close);latest.current=close;
 useLayoutEffect(()=>enabled?registerBackLayer(priority,()=>latest.current()):undefined,[enabled,priority]);
}
export type BackScreen={unlocked:boolean;working:boolean;tab:string;query:string;categoryFilter:string|null;personFilter:string|null};
export function backDestination(s:BackScreen):'stay'|'minimize'|'clear-query'|'clear-filter'|'vault'|'lock'{
 if(!s.unlocked)return s.working?'stay':'minimize';
 if(s.query)return 'clear-query';
 if(s.categoryFilter||s.personFilter)return 'clear-filter';
 if(s.tab!=='vault')return 'vault';
 return 'lock';
}
