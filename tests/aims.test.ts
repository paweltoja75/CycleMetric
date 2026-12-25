import { describe, it, expect } from 'vitest';
import { buildAimsPrompt } from '../src/math/aims';

describe('aims', () => {
  it('builds prompt correctly', () => {
    const res = buildAimsPrompt({ actor: 'Analyst', input: 'Data', mission: 'Check', shape: 'List' });
    expect(res).toContain('Act as: Analyst');
    expect(res).toContain('Input: Data');
  });

  it('uses fallbacks when empty', () => {
    const res = buildAimsPrompt({ actor: '', input: '', mission: '', shape: '' });
    expect(res).toContain('Act as: Ekspert kryptowalutowy');
  });
});
