import {it,expect} from 'vitest';
import {deriveVaultKey,newSalt} from './crypto';
import {blankEntry,newVault} from './types';
import {encryptBackupFrames,readBackupFile} from './streamBackup';

// Opt-in qualification. Each invocation uses a separate worker process.
const mib=Number(process.env.P024_TEST_MIB||0);
it.skipIf(![50,100,250,500].includes(mib))('round-trips '+mib+' MiB of synthetic image data',async()=>{
  const images=Array.from({length:mib},(_,i)=>'data:image/png;base64,'+String.fromCharCode(65+i%26).repeat(1048576));
  const v={...newVault(),entries:[{...blankEntry(),title:'Synthetic',images,passwordHistory:[{value:'old',replacedAt:123}]}]};
  const salt=newSalt(),key=await deriveVaultKey('synthetic qualification only',salt);
  const parts:BlobPart[]=[];
  for await(const part of encryptBackupFrames(v,key,salt))parts.push(new Uint8Array(part).buffer);
  const file=new Blob(parts);
  const restored=await readBackupFile(file,'synthetic qualification only');
  expect(restored.entries.length).toBe(1);
  expect(restored.entries[0].images.length).toBe(mib);
  for(let i=0;i<mib;i++)if(restored.entries[0].images[i]!==images[i])throw Error('Image mismatch '+i);
  expect(restored.entries[0].passwordHistory).toEqual(v.entries[0].passwordHistory);
  console.log('P024_ROUNDTRIP_OK MiB='+mib+' encryptedBytes='+file.size);
},600000);
