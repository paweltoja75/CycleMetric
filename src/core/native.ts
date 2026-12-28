/** Własna wtyczka Androida „CmWidgets”: widgety, mowa (TextToSpeech) i otwieranie aplikacji z widgetu. */
import { Capacitor, registerPlugin } from '@capacitor/core';

export interface CmWidgetsPlugin {
  update(o: { json: string }): Promise<void>;
  /** Mowa: natywny syntezator Androida (TextToSpeech). */
  speak(o: { text: string; lang: string; rate?: number }): Promise<void>;
  stopSpeak(): Promise<void>;
  /** Jednorazowo: z czym otworzono aplikację z widgetu (np. „morning”). */
  takeOpen(): Promise<{ open?: string }>;
  addListener(ev: 'open', fn: (d: { open?: string }) => void): Promise<{ remove: () => void }>;
  addListener(ev: 'ttsDone', fn: () => void): Promise<{ remove: () => void }>;
}
export const CmWidgets = registerPlugin<CmWidgetsPlugin>('CmWidgets');

/** Zamek Kuli Śnieżnej (KulaLock.java): stan JARVISA, PIN lub odcisk palca i osłona ekranu. Decyduje kod natywny. */
export interface CmLockPlugin {
  /** Pełna droga wejścia. ok = osłona jest już włączona i wolno rysować kwoty. */
  enter(o: { what: 'kula' | 'backup'; lang?: string }): Promise<{ ok: boolean; reason?: string }>;
  /** Kwot nie ma już w HTML: zdejmij osłonę i obudź JARVISA. */
  leave(): Promise<void>;
  /** Pisanie na klawiaturze też liczy się jako dotyk. */
  touch(): Promise<void>;
  addListener(ev: 'lockClose', fn: (d: { reason?: string }) => void): Promise<{ remove: () => void }>;
}
export const CmLock = registerPlugin<CmLockPlugin>('CmLock');
export const isNative = (): boolean => Capacitor.isNativePlatform();
