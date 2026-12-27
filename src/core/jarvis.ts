/** Most do okienka dla JARVISA (CmJarvisPlugin.java). Zgody i dane trzyma strona natywna, nie localStorage. */
import { registerPlugin } from '@capacitor/core';

export interface JarvisFlags { read: boolean; show: boolean }
export interface CmJarvisPlugin {
  flags(): Promise<JarvisFlags>;
  /** Wyłączenie `read` od razu kasuje migawkę i serie. */
  setFlag(o: { name: keyof JarvisFlags; on: boolean }): Promise<JarvisFlags>;
  putSnapshot(o: { json: string }): Promise<void>;
  /** json = pełna seria; pusty tekst usuwa serię. */
  putSeries(o: { id: string; json: string }): Promise<void>;
  /** Zostawia tylko serie z listy. */
  keepSeries(o: { ids: string[] }): Promise<void>;
  putView(o: { json: string }): Promise<void>;
  takeOpen(): Promise<{ id?: string; from?: string; to?: string }>;
  addListener(ev: 'jvOpen', fn: (d: { id?: string; from?: string; to?: string }) => void): Promise<{ remove: () => void }>;
  /** on = JARVIS pytał o widok w ostatnich 5 s, a aplikacja jest na wierzchu. */
  addListener(ev: 'jvWatch', fn: (d: { on: boolean }) => void): Promise<{ remove: () => void }>;
}
export const CmJarvis = registerPlugin<CmJarvisPlugin>('CmJarvis');
export const JARVIS_EVENT = 'cm-jarvis';
