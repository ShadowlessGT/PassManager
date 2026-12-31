import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync,statSync} from 'node:fs';
// Fingerprint build inputs only. Local configuration and generated assets are excluded.
const paths=execFileSync('git',['ls-files','-z','--cached','--others','--exclude-standard','--',
  'src','android/app/src/main','android/app/build.gradle','public','index.html','vite.config.ts',
  'package.json','package-lock.json','scripts/build-p028-v46.mjs','scripts/p028-source-hash.mjs'],
  {maxBuffer:20_000_000}).toString('utf8').split('\0')
  .filter(p=>p&&!p.startsWith('android/app/src/main/assets/public/')&&existsSync(p)&&statSync(p).isFile());
const hash=createHash('sha256');
for(const path of [...new Set(paths)].sort()){
  let data=readFileSync(path);
  if(/\.(tsx?|jsx?|css|json|gradle|java|kt|xml|mjs|html|properties|svg)$/i.test(path))
    data=Buffer.from(data.toString('utf8').replace(/\r\n/g,'\n'));
  hash.update(path+'\0'+data.length+'\0');hash.update(data);
}
console.log(hash.digest('hex'));

