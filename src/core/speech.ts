/**
 * Czytanie na głos. Na Androidzie natywny syntezator (WebView nie ma Web Speech API),
 * w przeglądarce `speechSynthesis`. Jeden mówca naraz.
 */
import { Capacitor } from '@capacitor/core';
import { CmWidgets } from './native';

let speaking = false;
let onEnd: (() => void) | null = null;
let listening = false;
/** Dłuższy tekst czytamy kawałkami: Android przyjmuje do 4000 znaków, a Chrome urywa długie wypowiedzi. */
let rest: string[] = [];
let run = 0;

const done = (): void => {
  if (!speaking) return;
  const next = rest.shift();
  if (next) { say(next); return; }
  speaking = false;
  const f = onEnd;
  onEnd = null;
  f?.();
};

/** Dzieli tekst na kawałki po całych zdaniach, do `max` znaków. */
export function chunks(text: string, max = 600): string[] {
  const out: string[] = [];
  for (const s of text.split(/(?<=[.!?…])\s+/)) {
    const last = out.length - 1;
    if (last >= 0 && out[last].length + s.length < max) out[last] += ' ' + s;
    else if (s) out.push(s);
  }
  return out;
}

let tag = 'pl-PL';
function say(text: string): void {
  if (Capacitor.isNativePlatform()) {
    CmWidgets.speak({ text, lang: tag, rate: 1 }).catch(() => { rest = []; done(); });
    return;
  }
  const u = new SpeechSynthesisUtterance(text), id = run;
  u.lang = tag;
  const v = speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith(tag.slice(0, 2)));
  if (v) u.voice = v;
  // spóźnione zdarzenie po „Zatrzymaj” nie może przerwać nowego czytania
  u.onend = () => { if (id === run) done(); };
  u.onerror = () => { if (id === run) { rest = []; done(); } };
  speechSynthesis.speak(u);
}

export const isSpeaking = (): boolean => speaking;

export function canSpeak(): boolean {
  return Capacitor.isNativePlatform() || (typeof window !== 'undefined' && 'speechSynthesis' in window);
}

export async function speak(text: string, lang: 'pl' | 'en', end?: () => void): Promise<boolean> {
  stopSpeaking();
  onEnd = end ?? null;
  tag = lang === 'pl' ? 'pl-PL' : 'en-US';
  try {
    if (Capacitor.isNativePlatform()) {
      if (!listening) {
        listening = true;
        void CmWidgets.addListener('ttsDone', done);
      }
    } else if (!('speechSynthesis' in window)) return false;
    rest = chunks(text);
    const first = rest.shift();
    if (!first) return false;
    speaking = true;
    run++;
    say(first);
    return true;
  } catch {
    speaking = false;
    onEnd = null;
    return false;
  }
}

export function stopSpeaking(): void {
  if (!speaking) return;
  speaking = false;
  onEnd = null;
  rest = [];
  run++;
  try {
    if (Capacitor.isNativePlatform()) void CmWidgets.stopSpeak().catch(() => undefined);
    else if ('speechSynthesis' in window) speechSynthesis.cancel();
  } catch {
    /* nic */
  }
}
