import {build} from 'esbuild';

/** Bundle the synthetic browser fixture once so reload tests cannot be affected
 * by development-server dependency optimization or hot reloads. */
export async function bundleP017Fixture(project) {
  if(!project.startsWith('demo-'))throw Error('Demo project required');
  const env={DEV:true,PROD:false,MODE:'development',BASE_URL:'/',VITE_FIREBASE_API_KEY:'synthetic',
    VITE_FIREBASE_AUTH_DOMAIN:project+'.firebaseapp.com',VITE_FIREBASE_PROJECT_ID:project,
    VITE_FIREBASE_APP_ID:'synthetic',VITE_P017_LOCAL_LAB:'true',VITE_P017_EMULATORS:'true'};
  const result=await build({entryPoints:['scripts/fixtures/p017-browser.tsx'],bundle:true,write:false,
    platform:'browser',format:'esm',jsx:'automatic',define:{'import.meta.env':JSON.stringify(env),'process.env.NODE_ENV':'"development"'},
    logLevel:'silent'});
  return result.outputFiles[0].contents;
}
