import {readFileSync} from 'node:fs';
import {unzipSync} from 'fflate';
import {identities} from './p016-production-test-identities.mjs';
const a=identities();
const forbidden=[...Object.values(a).flatMap(x=>[x.uid,x.email,x.password]),'parolaCloudMigrationAdmin'];
const files=unzipSync(new Uint8Array(readFileSync('tools/play-release/out/Parola-v0.7.22-vc40-SIGNED.aab')));
for(const bytes of Object.values(files))if(forbidden.some(s=>Buffer.from(bytes).includes(Buffer.from(s))))throw Error('Test identity or admin claim in AAB');
console.log('PASS no synthetic credentials, UIDs or migration admin claim in AAB');
