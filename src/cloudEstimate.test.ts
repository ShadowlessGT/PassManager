import {describe,expect,it} from 'vitest';
import {estimateCloudCost} from './cloudEstimate';
describe('cloud cost estimate',()=>{
  it('includes the GCM tag and base64 expansion',()=>{
    expect(estimateCloudCost(2).ciphertextChars).toBe(24);
  });
  it('detects the exact chunk capacity boundary',()=>{
    expect(estimateCloudCost(57_599_984).fits).toBe(true);
    expect(estimateCloudCost(57_599_985).fits).toBe(false);
  });
  it('increases with backup frequency',()=>{
    expect(estimateCloudCost(2_000_000,60).monthlyUsd).toBeGreaterThan(estimateCloudCost(2_000_000,30).monthlyUsd);
  });
});
