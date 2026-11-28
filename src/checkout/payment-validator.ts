export type CardBrand = 'VISA' | 'MASTERCARD' | 'AMEX' | 'TARJETA';

export interface CardFormData {
  holder: string;
  number: string;
  expiry: string;
  cvv: string;
}

export type CardFormErrors = Partial<Record<keyof CardFormData, string>>;

export const DEMO_CARD = {
  defaultHolder: 'Visitante Gaia',
  number: '4532 8910 4421 4242',
  expiry: '08/29',
  cvv: '842',
} as const;

function stripDigits(raw: string, maxLength: number): string {
  return raw.replace(/\D/g, '').slice(0, maxLength);
}

export function detectCardBrand(rawNumber: string): CardBrand {
  const digits = rawNumber.replace(/\D/g, '');
  if (/^4/.test(digits)) return 'VISA';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'MASTERCARD';
  if (/^3[47]/.test(digits)) return 'AMEX';
  return 'TARJETA';
}

export function formatCardNumber(raw: string): string {
  const brand = detectCardBrand(raw);
  if (brand === 'AMEX') {
    const digits = stripDigits(raw, 15);
    const p1 = digits.slice(0, 4);
    const p2 = digits.slice(4, 10);
    const p3 = digits.slice(10, 15);
    return [p1, p2, p3].filter(Boolean).join(' ');
  }
  const digits = stripDigits(raw, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatExpiry(raw: string): string {
  const digits = stripDigits(raw, 4);
  if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2, 4)}`;
  return digits;
}

export function formatCvv(raw: string, brand: CardBrand): string {
  return stripDigits(raw, brand === 'AMEX' ? 4 : 3);
}

export function lastFourDigits(rawNumber: string): string {
  const digits = rawNumber.replace(/\D/g, '');
  return digits.slice(-4) || '0000';
}

export function validateCardForm(data: CardFormData): CardFormErrors {
  const errors: CardFormErrors = {};
  const holder = data.holder.trim();
  if (holder.length < 3) {
    errors.holder = 'Ingresa el nombre como aparece en la tarjeta.';
  }

  const brand = detectCardBrand(data.number);
  const digits = data.number.replace(/\D/g, '');
  const expectedDigits = brand === 'AMEX' ? 15 : 16;
  if (digits.length !== expectedDigits) {
    errors.number = `Ingresa los ${expectedDigits} dígitos de la tarjeta.`;
  }

  const expiryMatch = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(data.expiry.trim());
  if (!expiryMatch) {
    errors.expiry = 'Usa formato MM/AA.';
  } else {
    const month = Number(expiryMatch[1]);
    const year = 2000 + Number(expiryMatch[2]);
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    if (year < currentYear || (year === currentYear && month < currentMonth)) {
      errors.expiry = 'La tarjeta ingresada está vencida.';
    }
  }

  const cvvDigits = data.cvv.replace(/\D/g, '');
  const expectedCvv = brand === 'AMEX' ? 4 : 3;
  if (cvvDigits.length !== expectedCvv) {
    errors.cvv = `Código de ${expectedCvv} dígitos requerido.`;
  }

  return errors;
}

export function createDemoOrderId(): string {
  return `GW-${Math.floor(100000 + Math.random() * 900000)}`;
}
