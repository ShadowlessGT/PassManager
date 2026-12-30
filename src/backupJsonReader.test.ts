import {describe,it,expect} from 'vitest';
import {BackupJsonReader} from './backupJsonReader';
describe('streamed backup JSON',()=>{
 it('handles every token split and preserves escaped strings',()=>{
   const value={a:['line\nquote"slash\\',true,false,null,12.5,-4],b:{unicode:'🔐'}};
   const reader=new BackupJsonReader();
   for(const c of JSON.stringify(value))reader.feed(c);
   expect(reader.finish()).toEqual(value);
 });
 it('rejects malformed, incomplete and trailing input',()=>{
   for(const text of ['{"a":1,}','[1,]','{"a" 1}','"unterminated','{}{}','[true false]']){
     const reader=new BackupJsonReader();
     expect(()=>{reader.feed(text);reader.finish();}).toThrow();
   }
 });
});
