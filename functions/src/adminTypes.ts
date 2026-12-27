import type {
  AddressStatus,
  PaymentStatus,
  PaymentVerificationSource,
  PricingSnapshot,
  RegistrationStatus,
} from "./registrationTypes";

export type AdminStatusFilter = "all" | "pending_payment" | "paid";

export type AdminRegistrationAction =
  | "suspend_address"
  | "reactivate_address"
  | "manual_mark_paid";

export interface AdminListCustomersInput {
  limit: number;
  cursor: string | null;
  statusFilter: AdminStatusFilter;
}

export interface AdminGetCustomerInput {
  registrationId: string;
}

export interface AdminUpdateRegistrationStatusInput {
  registrationId: string;
  action: AdminRegistrationAction;
  adminAuditNote: string;
}

export interface AdminCustomerSummary {
  registrationId: string;
  fullName: string;
  email: string;
  phone: string;
  registrationStatus: RegistrationStatus;
  paymentStatus: PaymentStatus;
  addressStatus: AddressStatus;
  mumbaiAddress: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AdminCustomerDetail extends AdminCustomerSummary {
  notes: string | null;
  pricing: PricingSnapshot;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  paymentVerifiedVia: PaymentVerificationSource | null;
  paidAt: string | null;
}

export interface AdminStateSnapshot {
  registrationStatus: RegistrationStatus;
  paymentStatus: PaymentStatus;
  addressStatus: AddressStatus;
}

export interface AdminAuditLogEntry {
  logId: string;
  adminUid: string;
  registrationId: string;
  action: AdminRegistrationAction;
  previousState: AdminStateSnapshot;
  nextState: AdminStateSnapshot;
  adminAuditNote: string;
  createdAt: string | null;
}

export interface AdminSummaryCounts {
  totalCount: number;
  paidCount: number;
  pendingPaymentCount: number;
  activeAddressCount: number;
}
