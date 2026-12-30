/**
 * Vorschlagsliste unter einem Eingabefeld (ARIA-Combobox): Pfeiltasten, Enter, Escape, Maus, Touch.
 * Ohne JavaScript bleibt es ein normales Textfeld.
 */
export interface Suggestion {
  /** Haupttext, z.B. "Bahnhofstrasse 1" */
  main: string;
  /** Zusatz, z.B. "5630 Muri AG" */
  detail?: string;
  pick: () => void;
}

export interface SuggestOptions {
  /** Liefert Vorschlaege zum aktuellen Text. Leere Liste = schliessen. */
  load: (signal: AbortSignal) => Suggestion[] | Promise<Suggestion[]>;
  /** Wartezeit nach dem Tippen in ms (fuer Anfragen ans Netz). */
  delay?: number;
}

export interface Suggest {
  refresh: () => void;
  close: () => void;
}

export function attachSuggest(input: HTMLInputElement, { load, delay = 0 }: SuggestOptions): Suggest {
  const list = document.createElement('ul');
  list.className = 'suggest';
  list.id = `${input.id}-suggest`;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Vorschläge');
  list.hidden = true;
  input.insertAdjacentElement('afterend', list);

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', list.id);
  input.setAttribute('aria-expanded', 'false');

  let items: Suggestion[] = [];
  let active = -1;
  let timer: number | undefined;
  let request: AbortController | undefined;

  const setActive = (index: number) => {
    active = index;
    [...list.children].forEach((el, i) => el.setAttribute('aria-selected', String(i === index)));
    if (index >= 0) {
      input.setAttribute('aria-activedescendant', `${list.id}-${index}`);
      list.children[index].scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  };

  const close = () => {
    window.clearTimeout(timer);
    request?.abort();
    items = [];
    list.hidden = true;
    list.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
    setActive(-1);
  };

  const choose = (index: number) => {
    const item = items[index];
    close();
    item?.pick();
  };

  const show = (next: Suggestion[]) => {
    if (next.length === 0) return close();
    items = next;
    list.replaceChildren(
      ...next.map((item, i) => {
        const option = document.createElement('li');
        option.id = `${list.id}-${i}`;
        option.setAttribute('role', 'option');
        const main = document.createElement('span');
        main.textContent = item.main;
        option.append(main);
        if (item.detail) {
          const detail = document.createElement('small');
          detail.textContent = item.detail;
          option.append(detail);
        }
        option.addEventListener('mousedown', (event) => event.preventDefault()); // Fokus im Feld behalten
        option.addEventListener('click', () => choose(i));
        return option;
      }),
    );
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    setActive(-1);
  };

  const refresh = () => {
    window.clearTimeout(timer);
    request?.abort();
    const controller = new AbortController();
    request = controller;
    timer = window.setTimeout(async () => {
      try {
        const next = await load(controller.signal);
        if (!controller.signal.aborted && document.activeElement === input) show(next);
      } catch {
        // Vorschlaege sind nur eine Hilfe: ohne Netz einfach weitertippen.
        if (!controller.signal.aborted) close();
      }
    }, delay);
  };

  input.addEventListener('input', (event) => {
    // Auto-Ausfuellen des Browsers und eigene Aenderungen loesen keine Liste aus.
    if (event instanceof InputEvent && event.inputType !== 'insertReplacementText') refresh();
    else close();
  });

  input.addEventListener('keydown', (event) => {
    if (list.hidden || event.isComposing) return;
    if (event.key === 'ArrowDown') setActive((active + 1) % items.length);
    else if (event.key === 'ArrowUp') setActive(active <= 0 ? items.length - 1 : active - 1);
    else if (event.key === 'Enter') active >= 0 ? choose(active) : close(); // nicht gleich absenden
    else if (event.key === 'Escape') close();
    else return;
    event.preventDefault();
  });

  input.addEventListener('blur', close);
  // iOS nimmt beim Tippen neben das Feld den Fokus nicht immer weg
  document.addEventListener('pointerdown', (event) => {
    const target = event.target as Node;
    if (!list.hidden && target !== input && !list.contains(target)) close();
  });

  return { refresh, close };
}
