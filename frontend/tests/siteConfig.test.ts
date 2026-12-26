import { describe, expect, it } from "vitest";
import {
  formatInrFromPaise,
  getPlaceholderPricing,
  SITE_CONFIG,
} from "../src/lib/siteConfig";

describe("siteConfig", () => {
  it("computes placeholder GST and total in paise matching the backend formula", () => {
    const pricing = getPlaceholderPricing(99900, 18);
    expect(pricing).toEqual({
      currency: "INR",
      baseAmountPaise: 99900,
      gstPercent: 18,
      gstAmountPaise: 17982,
      totalAmountPaise: 117882,
      isPlaceholder: true,
    });
  });

  it("formats INR values cleanly from paise", () => {
    expect(formatInrFromPaise(99900)).toBe("₹999");
    expect(formatInrFromPaise(17982)).toBe("₹179.82");
    expect(formatInrFromPaise(117882)).toBe("₹1,178.82");
    expect(SITE_CONFIG.mumbaiHubPlaceholder.isPlaceholder).toBe(true);
  });
});
