import {describe,expect,it} from 'vitest';
import {networkPermits} from './cloudNetwork';

describe('automatic cloud network policy',()=>{
  it('never permits an offline upload',()=>{
    expect(networkPermits(false,false,true)).toBe(false);
    expect(networkPermits(true,false,true)).toBe(false);
  });
  it('fails closed when WLAN cannot be positively identified',()=>{
    expect(networkPermits(true,true,undefined)).toBe(false);
    expect(networkPermits(true,true,false)).toBe(false);
    expect(networkPermits(true,true,true)).toBe(true);
    expect(networkPermits(false,true,undefined)).toBe(true);
  });
});
