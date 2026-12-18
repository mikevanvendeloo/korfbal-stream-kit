import {describe, expect, it} from 'vitest';
import {bridgeStatisticsUrl} from './venueBridge';

describe('bridgeStatisticsUrl', () => {
  it('puts /statistieken behind the bridge page address', () => {
    expect(bridgeStatisticsUrl('http://10.12.0.20:3340')).toBe('http://10.12.0.20:3340/statistieken');
    expect(bridgeStatisticsUrl('https://bridge.zaal.example/')).toBe('https://bridge.zaal.example/statistieken');
  });

  it('gives nothing without a usable http(s) address', () => {
    for (const value of [null, undefined, '', 'javascript:alert(1)', 'ftp://x', 'not a url']) expect(bridgeStatisticsUrl(value), String(value)).toBeNull();
  });
});
