/**
 * Ryzyko on-chain 0–1 z danych w aplikacji (te same wagi co karta „Ryzyko on-chain”).
 * Jedno miejsce dla karty, ryzyka łącznego, alertu „poniżej 0,10” i panelu historii.
 */
import { divide, onchainRisk, type OnchainRiskResult } from '../math/onchainRisk';
import type { Point } from '../math/stats';
import { getData } from './store';

export const OCR_WKEY = 'cm_ocr_w';
export function ocrWeights(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(OCR_WKEY) || '{}'); } catch { return {}; }
}

let memo: { key: string; v: OnchainRiskResult | null } | null = null;

export function chainRiskNow(): OnchainRiskResult | null {
  const D = getData();
  const s = D.onchain?.series ?? {};
  if (!s['mvrv-zscore']) return null;
  const w = ocrWeights();
  const key = `${D.onchain?.fetchedAt}|${D.closes.length}|${D.closes.at(-1)?.[1]}|${JSON.stringify(w)}`;
  if (memo?.key === key) return memo.v;
  const all: Record<string, Point[]> = { ...s, mvrv: divide(D.closes, s['realized-price'] ?? []), 'sth-mvrv': divide(D.closes, s['sth-realized-price'] ?? []) };
  const v = onchainRisk(all, w);
  memo = { key, v };
  return v;
}
