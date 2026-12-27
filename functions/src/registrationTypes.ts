export type RegistrationStatus = "pending_payment" | "paid";
export type PaymentStatus = "unpaid" | "failed" | "paid";
export type AddressStatus = "pending_activation" | "active" | "suspended";
export type PaymentVerificationSource =
  | "checkout_hmac"
  | "webhook"
  | "manual_admin";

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

export interface VerifyPaymentInput {
  registrationId: string;
  statusToken: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface PricingSnapshot {
  currency: "INR";
  baseAmountPaise: number;
  gstPercent: number;
  gstAmountPaise: number;
  totalAmountPaise: number;
  isPlaceholder: boolean;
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
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  paymentVerifiedVia?: PaymentVerificationSource | null;
  paidAt?: string | null;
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
  paidAt?: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export type ValidationField =
  | "fullName"
  | "email"
  | "phone"
  | "notes"
  | "registrationId"
  | "statusToken"
  | "razorpay_order_id"
  | "razorpay_payment_id"
  | "razorpay_signature";

export type FieldErrors = Partial<Record<ValidationField, string>>;
