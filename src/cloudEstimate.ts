import {CLOUD_PART_SIZE,CLOUD_MAX_PARTS} from './vaultLimits';

/** Illustrative Frankfurt Standard pricing, before free quotas and taxes. */
export function estimateCloudCost(plaintextBytes:number,changes=30) {
  const ciphertextChars=4*Math.ceil((plaintextBytes+16)/3);
  const parts=Math.ceil(ciphertextChars/CLOUD_PART_SIZE);
  const gib=ciphertextChars/1073741824;
  const fits=parts<=CLOUD_MAX_PARTS;
  const storage=50*(gib*1.05+2048/1073741824)*0.117;
  const operations=changes*1.1*((5*parts+20)*0.039+(parts+4)*0.117)/100000
    +changes*(parts+1)*0.013/100000;
  const transfer=changes*gib*2*1.1*0.12;
  const functions=changes*2*0.0000264;
  return {ciphertextChars,parts,fits,monthlyUsd:storage+operations+transfer+functions};
}
