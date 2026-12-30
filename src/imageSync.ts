import type {VaultData} from './types';

export type ImageQuality='compact'|'high'|'original';
export type ImageSyncPolicy={enabled:boolean;quality:ImageQuality};
export const DEFAULT_IMAGE_SYNC:ImageSyncPolicy={enabled:false,quality:'high'};
const limits={compact:{edge:1600,quality:0.72},high:{edge:2560,quality:0.9}};

// Keep PNG screenshots/QR codes and existing WebP unchanged. Never recompress
// a derivative or replace the source in the local vault.
export async function imageForSync(source:string,quality:ImageQuality):Promise<string> {
  if(quality==='original' || !/^data:image\/jpeg;base64,/i.test(source))return source;
  const image=new Image();
  try {
    image.src=source;await image.decode();
    if(!image.naturalWidth || !image.naturalHeight || image.naturalWidth*image.naturalHeight>40_000_000)return source;
    const {edge,quality:compression}=limits[quality],scale=Math.min(1,edge/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx=canvas.getContext('2d');if(!ctx)return source;
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const result=canvas.toDataURL('image/webp',compression);
    return result.startsWith('data:image/webp;') && result.length<source.length?result:source;
  }catch{return source;}
}

// Disabled image sync retains already committed cloud images without uploading
// newly added local originals. The original local vault is never modified here.
export async function projectSyncImages(local:VaultData,base:VaultData|null,policy:ImageSyncPolicy,
  encode:typeof imageForSync=imageForSync):Promise<VaultData> {
  const prior=new Map(base?.entries.map(e=>[e.id,e.images]));
  return {...local,entries:await Promise.all(local.entries.map(async e=>({...e,images:policy.enabled && e.images.length
    ?await Promise.all(e.images.map(image=>encode(image,policy.quality))):[...(prior.get(e.id)??[])]})))};
}

// Preserve local originals when a remote derivative matches them. With image
// sync off, remote image changes never replace the local originals.
export async function mergeSyncImages(local:VaultData,projected:VaultData,next:VaultData,policy:ImageSyncPolicy):Promise<VaultData> {
  const originals=new Map(local.entries.map(e=>[e.id,e.images])),views=new Map(projected.entries.map(e=>[e.id,e.images]));
  const nextIds=new Set(next.entries.map(e=>e.id));
  if(local.entries.some(e=>e.images.length && !nextIds.has(e.id)))throw Error('SYNC_IMAGE_CONFLICT');
  return {...next,entries:next.entries.map(e=>{
    const source=originals.get(e.id)??[],view=views.get(e.id)??[];
    if(!policy.enabled)return {...e,images:[...source]};
    const images=e.images.map(image=>{const index=view.indexOf(image);return index>=0?source[index]??image:image;});
    // Preserve unrepresented originals. Require an explicit local decision
    // before a remote removal can discard any local image.
    if(view.some((image,index)=>!e.images.includes(image) && source[index] && source[index]!==image))
      throw Error('SYNC_IMAGE_CONFLICT');
    return {...e,images};
  })};
}
