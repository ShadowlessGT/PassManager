import type {OtaRelease} from './otaManifest';

type InstallPorts={
  download:(release:OtaRelease)=>Promise<{id:string;version:string}>;
  preserve:()=>Promise<void>;
  activate:(id:string)=>Promise<unknown>;
};
/** Called only with an authenticated, compatible release. */
export async function stageVerifiedOta(release:OtaRelease,ports:InstallPorts):Promise<void> {
  const bundle=await ports.download(release);
  if(bundle.version!==release.version || !bundle.id)throw new Error('Das heruntergeladene Update ist ungültig.');
  await ports.preserve();
  await ports.activate(bundle.id);
}
