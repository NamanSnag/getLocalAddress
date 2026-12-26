import { describe, expect, it } from "vitest";
import {
  formatInrFromPaise,
  getRegistrationPricing,
  SITE_CONFIG,
} from "../src/lib/siteConfig";

describe("siteConfig", () => {
  it("computes ₹499 + 18% GST in paise matching the backend formula", () => {
    const pricing = getRegistrationPricing();
    expect(pricing).toEqual({
      currency: "INR",
      baseAmountPaise: 49900,
      gstPercent: 18,
      gstAmountPaise: 8982,
      totalAmountPaise: 58882,
      isPlaceholder: false,
    });
  });

  it("formats INR values cleanly from paise", () => {
    expect(formatInrFromPaise(49900)).toBe("₹499");
    expect(formatInrFromPaise(8982)).toBe("₹89.82");
    expect(formatInrFromPaise(58882)).toBe("₹588.82");
    expect(SITE_CONFIG.mumbaiHubPlaceholder.isPlaceholder).toBe(true);
  });
});
