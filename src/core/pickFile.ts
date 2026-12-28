/** Wybór pliku z telefonu. Pole nie należy do żadnej karty, więc wynik przychodzi także, gdy ekran w tle się zamknął. */
export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = accept;
    i.hidden = true;
    const done = (f: File | null): void => { i.remove(); resolve(f); };
    i.onchange = () => done(i.files?.[0] ?? null);
    i.addEventListener('cancel', () => done(null));
    document.body.appendChild(i);
    i.click();
  });
}
