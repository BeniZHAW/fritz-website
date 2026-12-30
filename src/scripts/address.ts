/**
 * Adresshilfe im Bestellformular:
 * - PLZ <-> Ort aus dem amtlichen Ortschaftenverzeichnis (swisstopo), lokal in src/data/plz.json
 * - Strassen und Hausnummern live aus dem amtlichen Gebaeudeadressverzeichnis (api3.geo.admin.ch, kostenlos)
 * Alles sind nur Vorschlaege, von Hand eingegebene Adressen bleiben immer moeglich.
 */
import { attachSuggest, type Suggestion } from './suggest';

const SEARCH_URL = 'https://api3.geo.admin.ch/rest/services/api/SearchServer';
const MAX_ITEMS = 6;

interface Place {
  zip: string;
  city: string;
}

interface Address extends Place {
  street: string;
  number: string;
}

let placesPromise: Promise<Place[]> | undefined;

function loadPlaces(): Promise<Place[]> {
  placesPromise ??= import('../data/plz.json')
    .then(({ default: data }) =>
      Object.entries(data as Record<string, string[]>).flatMap(([zip, cities]) => cities.map((city) => ({ zip, city }))),
    )
    .catch((error) => {
      placesPromise = undefined; // beim naechsten Tippen nochmals versuchen
      throw error;
    });
  return placesPromise;
}

/** Vergleichsform: klein, ohne Akzente ("Genève" = "geneve", "Zürich" = "zurich"). */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** "Bahnhofstrasse 12a <b>5630 Muri AG</b>" -> Bestandteile. Hausnummer "#" = Adresse ohne Nummer. */
function parseLabel(label: string): Address | null {
  const match = /^(.*?)\s*<b>(\d{4}) (.*)<\/b>$/.exec(label);
  if (!match) return null;
  const [, line, zip, city] = match;
  const parts = /^(.*?)\s+(#|\d\S*)$/.exec(line);
  const street = parts ? parts[1] : line;
  const number = parts && parts[2] !== '#' ? parts[2] : '';
  return street ? { street, number, zip, city } : null;
}

const cache = new Map<string, Address[]>();

async function searchAddresses(text: string, signal: AbortSignal): Promise<Address[]> {
  const cached = cache.get(text);
  if (cached) return cached;
  const params = new URLSearchParams({ type: 'locations', origins: 'address', limit: '50', searchText: text });
  const response = await fetch(`${SEARCH_URL}?${params}`, { signal, referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error(`Adresssuche: ${response.status}`);
  const data = (await response.json()) as { results?: { attrs: { label: string } }[] };
  const addresses = (data.results ?? []).map((r) => parseLabel(r.attrs.label)).filter((a) => a !== null);
  cache.set(text, addresses);
  return addresses;
}

export function setupAddress(fields: { zip: HTMLInputElement; city: HTMLInputElement; street: HTMLInputElement }): void {
  const { zip, city, street } = fields;
  /** Zuletzt von uns eingesetzter Ort: den duerfen wir wieder ueberschreiben, eine Eingabe von Hand nicht. */
  let filledCity = '';

  const setValue = (input: HTMLInputElement, value: string) => {
    if (input.value === value) return;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true })); // Fehleranzeige aktualisieren
  };

  const setCity = (value: string) => {
    filledCity = value;
    setValue(city, value);
  };

  const setPlace = (place: Place) => {
    setCity(place.city);
    setValue(zip, place.zip);
  };

  const placeItems = (places: Place[]): Suggestion[] =>
    places.slice(0, MAX_ITEMS).map((place) => ({
      main: `${place.zip} ${place.city}`,
      pick: () => setPlace(place),
    }));

  // Verzeichnis laden, sobald jemand mit der Adresse beginnt
  const preload = () => void loadPlaces().catch(() => {});
  [zip, city, street].forEach((input) => input.addEventListener('focus', preload, { once: true }));

  zip.addEventListener('input', () => {
    const digits = zip.value.replace(/\D/g, '').slice(0, 4);
    if (digits !== zip.value) zip.value = digits;
  });

  /** Vollstaendige PLZ: Ort einsetzen (bei mehreren den groessten). */
  const fillCityFromZip = async () => {
    const code = zip.value;
    if (code.length !== 4) return;
    const matches = (await loadPlaces()).filter((p) => p.zip === code);
    if (matches.length === 0 || zip.value !== code) return;
    const isOurs = city.value.trim() === '' || city.value === filledCity;
    if (isOurs && !matches.some((p) => p.city === city.value)) setCity(matches[0].city);
  };
  zip.addEventListener('input', () => void fillCityFromZip().catch(() => {}));

  attachSuggest(zip, {
    load: async () => {
      if (zip.value.length < 2) return [];
      const matches = (await loadPlaces()).filter((p) => p.zip.startsWith(zip.value));
      return placeItems(matches); // bleibt auch bei vollstaendiger PLZ offen
    },
  });

  attachSuggest(city, {
    load: async () => {
      const query = plain(city.value);
      if (query.length < 2) return [];
      const places = await loadPlaces();
      const exact = places.filter((p) => plain(p.city) === query);
      const starts = places.filter((p) => plain(p.city).startsWith(query) && plain(p.city) !== query);
      return placeItems([...exact, ...starts]);
    },
  });

  street.addEventListener('blur', () => (street.value = street.value.trim()));

  const streetSuggest = attachSuggest(street, {
    delay: 220,
    load: async (signal) => {
      const text = street.value.trim().replace(/\s+/g, ' ');
      if (text.replace(/[^\p{L}]/gu, '').length < 3) return [];
      const code = zip.value.length === 4 ? zip.value : '';
      const typedNumber = /\s\d+\S*$/.exec(text)?.[0].trim().toLowerCase() ?? '';
      const typedStreet = typedNumber ? text.slice(0, -typedNumber.length).trim() : text;
      const search = (street: string) => searchAddresses([street.replace(/\.$/, ''), code].join(' ').trim(), signal);
      const hasNumber = (a: Address) => a.number !== '' && a.number.toLowerCase().startsWith(typedNumber);
      const sameStreet = (a: Address) => plain(a.street).startsWith(plain(typedStreet.replace(/\.$/, '')));

      let found = await search(text);
      let numberKnown = true;
      if (typedNumber && !found.some((a) => hasNumber(a) && sameStreet(a) && (!code || a.zip === code))) {
        // Hausnummer nicht im Verzeichnis: Strasse mit der getippten Nummer anbieten, damit die Liste stehen bleibt
        const streets = (await search(typedStreet)).filter(sameStreet);
        if (streets.length > 0) {
          found = streets;
          numberKnown = false;
        }
      }
      const here = code ? found.filter((a) => a.zip === code) : found;
      const addresses = here.length > 0 ? here : found;

      const streetComplete = addresses.some((a) => plain(a.street) === plain(text));
      const withNumber = typedNumber !== '' || (streetComplete && code !== '');

      const items = new Map<string, Suggestion>();
      for (const a of addresses) {
        if (withNumber && numberKnown && !hasNumber(a)) continue;
        const number = numberKnown ? a.number : typedNumber;
        const main = withNumber && number ? `${a.street} ${number}` : a.street;
        const detail = `${a.zip} ${a.city}`;
        const key = `${main}|${detail}`;
        if (items.has(key)) continue;
        items.set(key, {
          main,
          detail,
          pick: () => {
            setPlace(a);
            setValue(street, withNumber ? main : `${main} `);
            // nur die Strasse gewaehlt: gleich die Hausnummern anbieten
            if (!withNumber) streetSuggest.refresh();
          },
        });
      }
      return [...items.values()].slice(0, MAX_ITEMS);
    },
  });
}

/** "0791234567", "+41 79 123 45 67" -> "079 123 45 67". Anderes bleibt, wie es ist. */
export function formatPhone(value: string): string {
  const digits = value.replace(/[^\d+]/g, '').replace(/^(\+41|0041)0?/, '0');
  const match = /^(0\d{2})(\d{3})(\d{2})(\d{2})$/.exec(digits);
  return match ? match.slice(1).join(' ') : value.trim();
}
