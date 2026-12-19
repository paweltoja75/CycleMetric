import { describe, expect, it } from 'vitest';
import { ASSET_FAN, showAssetFan } from './chartBridge';
import { indicatorDef } from '../../math/indicators';

describe('wachlarz kwantylowy na wykresie Głównego aktywa', () => {
  it('tylko BTC/USD + świece + LOG', () => {
    expect(showAssetFan('BTC/USD', true, true)).toBe(true);
    expect(showAssetFan('BTC/USD', false, true)).toBe(false);
    expect(showAssetFan('BTC/USD', true, false)).toBe(false);
    expect(showAssetFan('ETH/USD', true, true)).toBe(false);
  });
  it('wskazuje istniejący wskaźnik Saz w spokojnej wersji', () => {
    expect(indicatorDef(ASSET_FAN.id)).toBeTruthy();
    expect(ASSET_FAN.params.model).toBe(1);
    expect(ASSET_FAN.params.zones).toBe(0);
  });
});
