import {describe,it,expect} from 'vitest';
import {retentionPlan,type RetentionItem} from './vaultRetention';
const day=86400000, now=Date.UTC(2026,11,29);
describe('authenticated retention',()=>{
  it('retains the latest 20 and daily, weekly and monthly representatives',()=>{
    const items:RetentionItem[]=Array.from({length:150},(_,i)=>({id:String(i),time:now-i*day/2-1,verified:true}));
    const plan=retentionPlan(items,now);
    expect(plan.protectedIds).toEqual(['0','1']);
    for(let i=0;i<20;i++)expect(plan.remove).not.toContain(String(i));
    expect(plan.remove.length).toBeGreaterThan(0);
    const kept=items.filter(x=>!plan.remove.includes(x.id));
    for(const item of items.filter(x=>now-x.time<30*day))
      expect(kept.some(x=>Math.floor(x.time/day)===Math.floor(item.time/day))).toBe(true);
  });
  it('never deletes unverified, future, or undated copies',()=>{
    const items:RetentionItem[]=Array.from({length:40},(_,i)=>({id:String(i),time:now-i-1,verified:true}));
    items.push({id:'wrong-key',time:1,verified:false},{id:'future',time:now+1,verified:true},{id:'unknown',time:0,verified:true});
    const plan=retentionPlan(items,now);
    for(const id of ['wrong-key','future','unknown'])expect(plan.remove).not.toContain(id);
  });
  it('cannot propose deletion without two authenticated copies',()=>{
    const plan=retentionPlan([{id:'only',time:now-1,verified:true},{id:'broken',time:1,verified:false}],now);
    expect(plan.remove).toEqual([]);expect(plan.protectedIds).toEqual(['only']);
  });
});
