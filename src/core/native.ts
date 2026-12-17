/** Własna wtyczka Androida „CmWidgets”: widgety, mowa (TextToSpeech) i otwieranie aplikacji z widgetu. */
import { registerPlugin } from '@capacitor/core';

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
