/**
 * Czytanie na głos. Na Androidzie natywny syntezator (WebView nie ma Web Speech API),
 * w przeglądarce `speechSynthesis`. Jeden mówca naraz.
 */
import { Capacitor } from '@capacitor/core';
import { CmWidgets } from './native';

let speaking = false;
let onEnd: (() => void) | null = null;
let listening = false;

const done = (): void => {
  speaking = false;
  const f = onEnd;
  onEnd = null;
  f?.();
};

export const isSpeaking = (): boolean => speaking;

export function canSpeak(): boolean {
  return Capacitor.isNativePlatform() || (typeof window !== 'undefined' && 'speechSynthesis' in window);
}

export async function speak(text: string, lang: 'pl' | 'en', end?: () => void): Promise<boolean> {
  stopSpeaking();
  onEnd = end ?? null;
  const tag = lang === 'pl' ? 'pl-PL' : 'en-US';
  try {
    if (Capacitor.isNativePlatform()) {
      if (!listening) {
        listening = true;
        void CmWidgets.addListener('ttsDone', done);
      }
      speaking = true;
      await CmWidgets.speak({ text, lang: tag, rate: 1 });
      return true;
    }
    if (!('speechSynthesis' in window)) return false;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = tag;
    const v = speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith(lang));
    if (v) u.voice = v;
    u.onend = done;
    u.onerror = done;
    speaking = true;
    speechSynthesis.speak(u);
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
  try {
    if (Capacitor.isNativePlatform()) void CmWidgets.stopSpeak().catch(() => undefined);
    else if ('speechSynthesis' in window) speechSynthesis.cancel();
  } catch {
    /* nic */
  }
}
