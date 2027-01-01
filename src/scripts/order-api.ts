/**
 * Uebergabe einer Bestellung an das ERP.
 * Das ERP prueft alle Felder, rechnet Preise und Versand selbst nach,
 * legt Kunde + Bestellung (Quelle "Webseite") an und verschickt die
 * Bestaetigung mit TWINT-Link.
 *
 * ACHTUNG: Ohne PUBLIC_ORDER_API_URL laeuft der Prototyp-Modus. Der Ablauf sieht aus wie echt,
 * es wird aber nichts gesendet. Vor dem Livegang muss die Adresse gesetzt sein.
 */
import type { ProductId } from '../config/shop';

export interface OrderRequest {
  customer: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    street: string;
    zip: string;
    city: string;
  };
  items: { productId: ProductId; quantity: number }[];
  note: string;
  acceptedTerms: boolean;
  /** Freiwillige Newsletter-Anmeldung. Das ERP muss die Adresse per Mail bestaetigen lassen (Double-Opt-in). */
  newsletter: boolean;
  /** Honeypot, muss leer bleiben */
  website: string;
}

export type OrderResult =
  | { ok: true; orderNumber?: string }
  | { ok: false; message: string };

const API_URL: string = import.meta.env.PUBLIC_ORDER_API_URL ?? '';

const isPrototypeMode = API_URL === '';

export async function submitOrder(order: OrderRequest): Promise<OrderResult> {
  if (isPrototypeMode) {
    await new Promise((resolve) => setTimeout(resolve, 600));
    return { ok: true };
  }

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order),
    });
    const data = (await response.json().catch(() => ({}))) as { orderNumber?: string; message?: string };
    if (!response.ok) {
      return { ok: false, message: data.message ?? 'Die Bestellung konnte nicht gesendet werden.' };
    }
    return { ok: true, orderNumber: data.orderNumber };
  } catch {
    return { ok: false, message: 'Keine Verbindung. Bitte versuche es nochmals.' };
  }
}
