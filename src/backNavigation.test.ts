import {describe,it,expect} from 'vitest';
import {registerBackLayer,closeTopBackLayer,backDestination} from './backNavigation';
describe('back navigation',()=>{
 it('dismisses the topmost nested layer regardless of mount order',()=>{
  const calls:string[]=[];
  let child=()=>{};
  child=registerBackLayer(40,()=>{calls.push('image');child()});
  let parent=()=>{};
  parent=registerBackLayer(10,()=>{calls.push('detail');parent()});
  try{expect(closeTopBackLayer()).toBe(true);expect(calls).toEqual(['image']);expect(closeTopBackLayer()).toBe(true);expect(calls).toEqual(['image','detail']);expect(closeTopBackLayer()).toBe(false);}finally{child();parent();}
 });
 it('consumes back on busy dialog and never closes underlying dialog',()=>{
  let called=false;const parent=registerBackLayer(10,()=>{called=true});const busy=registerBackLayer(20,()=>{});
  try{expect(closeTopBackLayer()).toBe(true);expect(called).toBe(false);}finally{busy();parent();}
 });
 it('unregisters closed layers and selects latest of equal priority',()=>{
  let name='';const first=registerBackLayer(10,()=>{name='first'}),second=registerBackLayer(10,()=>{name='second'});
  try{closeTopBackLayer();expect(name).toBe('second');second();closeTopBackLayer();expect(name).toBe('first');}finally{first();second();}
 });
 it('navigates through search, filters, screens and locked state',()=>{
  const base={unlocked:true,working:false,tab:'vault',query:'',categoryFilter:null,personFilter:null};
  expect(backDestination({...base,tab:'favorites',query:'test'})).toBe('clear-query');
  expect(backDestination({...base,tab:'categories',categoryFilter:'QA'})).toBe('clear-filter');
  expect(backDestination({...base,tab:'favorites'})).toBe('vault');
  expect(backDestination({...base,tab:'insights'})).toBe('vault');
  expect(backDestination(base)).toBe('lock');
  expect(backDestination({...base,unlocked:false,working:true})).toBe('stay');
  expect(backDestination({...base,unlocked:false})).toBe('minimize');
 });
});
