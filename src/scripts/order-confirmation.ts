/**
 * Reicht die Angaben fuer die Bestaetigung vom Formular an die Seite /merci weiter.
 * Liegt nur im Browser-Tab (sessionStorage) und verschwindet, wenn der Tab geschlossen wird.
 */
export interface OrderConfirmation {
  firstName: string;
  email: string;
  /** z. B. "2× FRITZ Dose" */
  lines: string;
  /** z. B. "CHF 22.00" */
  total: string;
}

const KEY = 'fritz-bestellung';

export function saveConfirmation(confirmation: OrderConfirmation): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(confirmation));
  } catch {
    // Speicher gesperrt: /merci dankt dann ohne Details
  }
}

export function readConfirmation(): OrderConfirmation | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as OrderConfirmation | null;
  } catch {
    return null;
  }
}
