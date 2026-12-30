import {createServer} from 'vite';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
const page=`<!doctype html><meta charset="utf-8"><script type="module">
import {imageForSync} from '/src/imageSync.ts';
try {
  const c=document.createElement('canvas');c.width=3200;c.height=1800;
  const x=c.getContext('2d'),img=x.createImageData(c.width,c.height);let seed=42;
  for(let i=0;i<img.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;
    const n=(seed>>>24)&15;img.data[i]=(i/4%c.width/13+n)%256;
    img.data[i+1]=(Math.floor(i/4/c.width)/8+n)%256;img.data[i+2]=n*12;img.data[i+3]=255;}
  x.putImageData(img,0,0);
  const jpeg=c.toDataURL('image/jpeg',0.98),high=await imageForSync(jpeg,'high'),compact=await imageForSync(jpeg,'compact');
  if(!high.startsWith('data:image/webp;')||!compact.startsWith('data:image/webp;')||high.length>=jpeg.length||compact.length>=high.length)throw Error('compression');
  const png=c.toDataURL('image/png');if(await imageForSync(png,'compact')!==png || await imageForSync(jpeg,'original')!==jpeg)throw Error('original');
  const a=new Image();a.src=compact;await a.decode();if(a.naturalWidth!==1600)throw Error('dimensions');
  await fetch('/result',{method:'POST',body:JSON.stringify({ok:true,jpeg:jpeg.length,high:high.length,compact:compact.length})});
}catch{await fetch('/result',{method:'POST',body:'{"ok":false}'});}
</script>`;
let finish,timer,child,server;
const dir=mkdtempSync(join(tmpdir(),'parola-p021-images-'));
try{
  const result=new Promise(resolve=>{finish=resolve;});
  server=await createServer({configFile:false,envDir:false,optimizeDeps:{noDiscovery:true,include:[]},server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
    plugins:[{name:'image-test',configureServer(s){s.middlewares.use((req,res,next)=>{
      if(req.url==='/image-test'){res.setHeader('Content-Type','text/html');res.end(page);return;}
      if(req.url==='/result'&&req.method==='POST'){let body='';req.on('data',c=>body+=c);req.on('end',()=>{try{finish(JSON.parse(body));}catch{finish({ok:false});}res.end();});return;}
      next();
    });}}]});
  await server.listen();const port=server.httpServer.address().port;
  child=spawn(process.env.P017_EDGE??'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    ['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost','--user-data-dir='+dir,
      'http://127.0.0.1:'+port+'/image-test'],{stdio:'ignore',windowsHide:true});
  child.on('error',()=>finish({ok:false}));
  const r=await Promise.race([result,new Promise(resolve=>timer=setTimeout(()=>resolve({ok:false}),60000))]);
  if(!r.ok)throw Error('IMAGE_TEST_FAILED');
  console.log('P021_IMAGE_OK '+JSON.stringify(r));
}finally{
  clearTimeout(timer);
  if(child?.pid){if(process.platform==='win32')spawnSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});else child.kill();}
  if(server)await server.close();
  if(resolve(dir).startsWith(resolve(tmpdir())+sep+'parola-p021-images-'))try{rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:150});}catch{}
}
