export interface BorderDefinition {
  /** Stable id stored with every photo. Do not reuse ids across designs. */
  id: string;
  name: string;
  description: string;
  /** Path relative to the app root, i.e. a file inside frontend/public. */
  src: string;
  /** Accent colour used by the UI when this frame is selected. */
  accent: string;
}

export type DeliveryChannel = 'whatsapp' | 'email' | 'print';

/** Which copy the guest is paying for. Decided before the payment screen. */
export type PurchaseType = 'soft' | 'hard';

export type WhatsAppMode = 'api' | 'dev' | 'off';

export interface BoothChannels {
  email: boolean;
  whatsapp: boolean;
  whatsappMode: WhatsAppMode;
  print: boolean;
}

export interface BoothConfig {
  eventTitle: string;
  eventDate: string;
  eventBranding: string;
  autoResetSeconds: number;
  idleResetSeconds: number;
  printDryRun: boolean;
  channels: BoothChannels;
}

export type Screen =
  | 'home'
  | 'camera'
  | 'customize'
  | 'preview'
  | 'copyType'
  | 'payment'
  | 'delivery'
  | 'contact'
  | 'success'
  | 'admin';

export interface SuccessDetails {
  heading: string;
  message: string;
  warning?: string;
}

export interface BusyState {
  active: boolean;
  label: string;
}
export type PhotoFilter =
  | 'normal'
  | 'bw'
  | 'retro80s'
  | 'vintage'
  | 'warm'
  | 'cool'
  | 'cinematic'
  | 'noir';

export interface PhotoAdjustments {
  zoom: number;
  offsetX: number;
  offsetY: number;
  filter: PhotoFilter;
}