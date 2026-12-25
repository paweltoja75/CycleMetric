import { describe, expect, it } from 'vitest';
import { calc4CAiStage } from '../src/math/aiFramework';

describe('calc4CAiStage', () => {
  it('returns baseline for empty completed lessons', () => {
    const res = calc4CAiStage([]);
    expect(res.score).toBe(0);
    expect(res.total).toBe(4);
    expect(res.stageLabel).toBe('Początkujący (Wyszukiwacz)');
    expect(res.context).toBe(false);
  });

  it('identifies Consultant stage with partial completed lessons', () => {
    const res = calc4CAiStage(['ai-context', 'ai-control']);
    expect(res.score).toBe(2);
    expect(res.stageLabel).toBe('Konsultant AI');
    expect(res.context).toBe(true);
    expect(res.control).toBe(true);
    expect(res.critique).toBe(false);
  });

  it('identifies Coach stage when all 4C lessons are done', () => {
    const res = calc4CAiStage(['ai-context', 'ai-control', 'ai-challenge', 'ai-continuity']);
    expect(res.score).toBe(4);
    expect(res.stageLabel).toBe('Trener AI (Coach)');
    expect(res.continuity).toBe(true);
  });
});
