import type { PurchaseType } from '../types';

export interface PricingOption {
  type: PurchaseType;
  label: string;
  glyph: string;
  amount: number;
  currencySymbol: string;
  description: string;
}

/**
 * Fixed prices for the trust-based UPI flow. Not editable from the UI by
 * design — the amount shown to the guest always comes from here, never from
 * user input, so it can never be changed inside the booth.
 */
export const PRICING: Record<PurchaseType, PricingOption> = {
  soft: {
    type: 'soft',
    label: 'Soft copy',
    glyph: '📱',
    amount: 20,
    currencySymbol: '₹',
    description: 'Receive your photo digitally via email'
  },
  hard: {
    type: 'hard',
    label: 'Hard copy',
    glyph: '🖨️',
    amount: 30,
    currencySymbol: '₹',
    description: 'Get a physical printed photo'
  }
};

export function formatPrice(option: PricingOption): string {
  return `${option.currencySymbol}${option.amount}`;
}
