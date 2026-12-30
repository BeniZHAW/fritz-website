/**
 * Newsletter-Anmeldung. Ohne PUBLIC_NEWSLETTER_API_URL laeuft der Prototyp-Modus: nichts wird gesendet.
 * Die Gegenstelle muss die Adresse per Mail bestaetigen lassen (Double-Opt-in) und Anfragen pro IP begrenzen.
 */
export type NewsletterResult = { ok: true; prototype: boolean } | { ok: false; message: string };

const API_URL: string = import.meta.env.PUBLIC_NEWSLETTER_API_URL ?? '';

/** `website` ist der Honeypot und muss leer bleiben. */
export async function subscribe(email: string, website: string): Promise<NewsletterResult> {
  if (API_URL === '') return { ok: true, prototype: true };
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, website }),
    });
    if (!response.ok) {
      return { ok: false, message: 'Die Anmeldung hat nicht geklappt. Bitte versuche es später nochmals.' };
    }
    return { ok: true, prototype: false };
  } catch {
    return { ok: false, message: 'Keine Verbindung. Bitte versuche es nochmals.' };
  }
}
