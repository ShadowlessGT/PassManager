import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { failedUnlocks, registerFailedUnlock, resetFailedUnlocks } from './securityAttempts';
import { DEFAULT_PREFERENCES, normalizePreferences, CLIPBOARD_OPTIONS } from './preferences';

describe('Parola security settings', () => {
  const data = new Map<string,string>();
  beforeEach(() => {
    data.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k,v),
      removeItem: (k: string) => data.delete(k)
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('defaults to secure screen and screen-off locking, with destructive mode off', () => {
    const p = normalizePreferences(null);
    expect(p.screenshotsAllowed).toBe(false);
    expect(p.screenOffLock).toBe(true);
    expect(p.selfDestructEnabled).toBe(false);
    expect(p.clipboardClearMs).toBe(120_000);
    expect(DEFAULT_PREFERENCES).toMatchObject(p);
  });

  it('rejects unsafe local preference values on load', () => {
    const p = normalizePreferences({
      screenOffLock: 'false',
      screenshotsAllowed: 'true',
      selfDestructEnabled: 'true',
      selfDestructMaxAttempts: 1,
      clipboardClearMs: -10
    });
    expect(p.screenOffLock).toBe(true);
    expect(p.screenshotsAllowed).toBe(false);
    expect(p.selfDestructEnabled).toBe(false);
    expect(p.selfDestructMaxAttempts).toBe(10);
    expect(p.clipboardClearMs).toBe(120_000);
    expect(CLIPBOARD_OPTIONS).toHaveLength(5);
  });

  it('counts local attempts without enabling destructive mode', () => {
    expect(failedUnlocks()).toBe(0);
    for (let i=0;i<4;i++) registerFailedUnlock();
    registerFailedUnlock();
    expect(failedUnlocks()).toBe(5);
    expect(normalizePreferences({selfDestructEnabled:true}).selfDestructEnabled).toBe(false);
    resetFailedUnlocks();
    expect(failedUnlocks()).toBe(0);
  });

  it('does not enable destructive mode for malformed thresholds', () => {
    expect(normalizePreferences({selfDestructEnabled:true,selfDestructMaxAttempts:-1}).selfDestructEnabled).toBe(false);
  });
});
