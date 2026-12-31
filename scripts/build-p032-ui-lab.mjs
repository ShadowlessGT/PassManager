import {build} from 'vite';
// Separate debug application ID, no production Firebase configuration.
Object.assign(process.env,{
  VITE_FIREBASE_API_KEY:'',VITE_FIREBASE_AUTH_DOMAIN:'',VITE_FIREBASE_APP_ID:'',
  VITE_FIREBASE_PROJECT_ID:'demo-parola-ui',VITE_PAROLA_ACCOUNT_SYNC:'false',
  VITE_P017_LOCAL_LAB:'false',VITE_P017_EMULATORS:'false'
});
// The isolated synthetic UI lab opts into screenshots through its preferences.
// This transform is never used for release builds.
const syntheticScreenshots={name:'synthetic-ui-screenshots',enforce:'pre',transform(source,id){
  if(!id.replaceAll('\\','/').endsWith('/src/preferences.ts'))return;
  return source.replace('export function loadPreferences()', 'function labLoadPreferences()')+
    '\nexport function loadPreferences():UserPreferences { return {...labLoadPreferences(),screenshotsAllowed:true}; }';
}};
await build({mode:'p032-lab',plugins:[syntheticScreenshots],build:{outDir:'dist-p032-lab',emptyOutDir:true}});
