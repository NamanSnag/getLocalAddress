export type RegistrationStatus = "pending_payment";
export type PaymentStatus = "unpaid";
export type AddressStatus = "pending_activation";

export interface RegistrationInput {
  fullName: string;
  email: string;
  phone: string;
  notes: string | null;
}

export interface StatusLookupInput {
  registrationId: string;
  statusToken: string;
}

export interface PricingSnapshot {
  currency: "INR";
  baseAmountPaise: number;
  gstPercent: number;
  gstAmountPaise: number;
  totalAmountPaise: number;
  isPlaceholder: true;
}

export interface RegistrationRecord {
  registrationId: string;
  fullName: string;
  email: string;
  phone: string;
  notes: string | null;
  statusTokenHash: string;
  registrationStatus: RegistrationStatus;
  paymentStatus: PaymentStatus;
  addressStatus: AddressStatus;
  pricing: PricingSnapshot;
  source: "web_guest";
  createdAt: string | null;
  updatedAt: string | null;
  mumbaiAddress?: string | null;
}

export interface SanitizedRegistrationStatus {
  registrationId: string;
  displayName: string;
  maskedEmail: string;
  maskedPhone: string;
  registrationStatus: string;
  paymentStatus: string;
  addressStatus: string;
  pricing: PricingSnapshot;
  mumbaiAddress: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export type ValidationField =
  | "fullName"
  | "email"
  | "phone"
  | "notes"
  | "registrationId"
  | "statusToken";

export type FieldErrors = Partial<Record<ValidationField, string>>;
