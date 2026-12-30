import {build} from 'vite';
import {renameSync} from 'node:fs';
await build({configFile:false,esbuild:{jsx:'automatic'},build:{outDir:'dist-p024-lab',emptyOutDir:true,
  target:'es2022',rollupOptions:{input:'p024-lab.html'}}});
renameSync('dist-p024-lab/p024-lab.html','dist-p024-lab/index.html');
