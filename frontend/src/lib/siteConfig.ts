export interface RegistrationPricingSummary {
  currency: "INR";
  baseAmountPaise: number;
  gstPercent: number;
  gstAmountPaise: number;
  totalAmountPaise: number;
  isPlaceholder: boolean;
}

export const SITE_CONFIG = {
  brandName: "Get Local Address",
  tagline: "Your Mumbai local delivery address, verified and managed online.",
  mumbaiHubPlaceholder: {
    label: "Mumbai Receiving Hub (Address issued after payment activation)",
    areaNote: "Andheri West Hub, Mumbai, Maharashtra 400053 (Placeholder Street Address)",
    isPlaceholder: true as const,
  },
  supportPlaceholder: {
    email: "support@getlocaladdress.example",
    hours: "Mon–Sat, 10:00 AM – 6:30 PM IST",
    isPlaceholder: true as const,
  },
} as const;

/**
 * Computes registration pricing in paise matching the backend formula (₹499 + 18% GST).
 */
export function getRegistrationPricing(
  baseAmountPaise = 49900,
  gstPercent = 18
): RegistrationPricingSummary {
  const gstAmountPaise = Math.round((baseAmountPaise * gstPercent) / 100);
  return {
    currency: "INR",
    baseAmountPaise,
    gstPercent,
    gstAmountPaise,
    totalAmountPaise: baseAmountPaise + gstAmountPaise,
    isPlaceholder: false,
  };
}

export function formatInrFromPaise(amountPaise: number): string {
  const rupees = amountPaise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
  }).format(rupees);
}
