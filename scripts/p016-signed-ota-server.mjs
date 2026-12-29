// Local-only test server. No production keys, hosts or deployment commands.
import {createServer} from 'node:http';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {readdirSync,readFileSync} from 'node:fs';
import {join,relative,sep} from 'node:path';
import {build} from 'esbuild';
import yazl from 'yazl';
const harness=(await build({entryPoints:['scripts/p016-signed-ota-harness.ts'],bundle:true,write:false,
  format:'iife',platform:'browser',define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'}})).outputFiles[0].text;
const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const publicJwk=publicKey.export({format:'jwk'});
const run=String(Math.floor(Date.now()/1000));
const hash=b=>createHash('sha256').update(b).digest('hex');
function files(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(dir,e.name)):[join(dir,e.name)]);}
async function zip(kind) {
  const archive=new yazl.ZipFile(),chunks=[];
  const result=new Promise((resolve,reject)=>{archive.outputStream.on('data',b=>chunks.push(b));archive.outputStream.on('end',()=>resolve(Buffer.concat(chunks)));archive.outputStream.on('error',reject);});
  if(kind==='broken') {
    archive.addBuffer(Buffer.from('<!doctype html><script src="qa-marker.js"></script>'),'index.html');
    archive.addBuffer(Buffer.from('window.parolaQaBundle="broken'+run+'";'),'qa-marker.js');
  }
  else for(const path of files('dist')) {
    const name=relative('dist',path).split(sep).join('/');
    let data=readFileSync(path);
    if(name==='index.html')data=Buffer.from(data.toString().replace('<head>','<head><script src="/qa-marker.js"></script>'));
    archive.addBuffer(data,name);
  }
  if(kind==='good')archive.addBuffer(Buffer.from('window.parolaQaBundle="good'+run+'";'),'qa-marker.js');
  archive.end();return result;
}
const bundles={good:await zip('good'),broken:await zip('broken')};
const port=Number(process.argv[2]||18765);
let mode='good',interruptedStarted=false;
function config() {
  const bytes=bundles[mode==='broken'?'broken':'good'],version='0.7.'+(Number(run)+(mode==='good'?0:mode==='broken'?1:mode==='tampered'?2:3));
  const release={version,minNativeCode:39,maxNativeCode:39,publishedAt:'2026-12-29T12:00:00.000Z',
    zipUrl:'https://parola.shadowless-studios.eu/ota/android/bundles/test-'+mode+'.zip',
    sha256:hash(bytes),sizeBytes:bytes.length,notes:'Synthetic isolated test'};
  const canonical=JSON.stringify(['parola-ota-manifest-v1',release.version,release.minNativeCode,release.maxNativeCode,
    release.publishedAt,release.zipUrl,release.sha256,release.sizeBytes,release.notes]);
  const signature=sign('sha256',Buffer.from(canonical),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
  return {mode,manifest:{schema:1,release,signature},publicKey:publicJwk,localUrl:'http://10.0.2.2:'+port+'/'+mode+'.zip'};
}
createServer((req,res)=>{
  if(req.url==='/mode/broken' && req.method==='POST'){mode='broken';res.end('ok');return;}
  if(req.url==='/mode/tampered' && req.method==='POST'){mode='tampered';res.end('ok');return;}
  if(req.url==='/mode/interrupted' && req.method==='POST'){mode='interrupted';res.end('ok');return;}
  if(req.url==='/status'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({good:'good'+run,broken:'broken'+run,interruptedStarted}));return;}
  if(req.url==='/harness.js'){res.end(harness);return;}
  if(req.url==='/config'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(config()));return;}
  if(req.url==='/good.zip' || req.url==='/broken.zip'){res.end(bundles[req.url.slice(1,-4)]);return;}
  if(req.url==='/tampered.zip'){res.end(Buffer.concat([bundles.good,Buffer.from([0])]));return;}
  if(req.url==='/interrupted.zip'){
    interruptedStarted=true;res.writeHead(200,{'Content-Length':bundles.good.length});
    res.write(bundles.good.subarray(0,4096));const timer=setTimeout(()=>res.destroy(),60000);
    res.on('close',()=>clearTimeout(timer));return;
  }
  res.writeHead(404);res.end();
}).listen(port,'127.0.0.1',()=>console.log('P016_LOCAL_SERVER_READY'));
