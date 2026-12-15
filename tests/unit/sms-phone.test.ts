import { describe, expect, it } from "vitest";
import { normalizeCotedIvoirePhone } from "@/lib/sms/phone";

describe("normalizeCotedIvoirePhone", () => {
  it.each([
    "0700000000",
    "+2250700000000",
    "002250700000000",
    "07-00-00-00-00",
    "tel:+225 07 00 00 00 00",
  ])("normalizes %s to the same Côte d'Ivoire number", (input) => {
    expect(normalizeCotedIvoirePhone(input)).toEqual({
      valid: true,
      normalizedPhone: "+2250700000000",
      providerAddress: "tel:+2250700000000",
    });
  });

  it("rejects incomplete, non-Ivorian, and malformed numbers distinctly", () => {
    expect(normalizeCotedIvoirePhone("07000000")).toEqual({
      valid: false,
      reason: "incomplete",
    });
    expect(normalizeCotedIvoirePhone("+33123456789")).toEqual({
      valid: false,
      reason: "wrong_country",
    });
    expect(normalizeCotedIvoirePhone("07ABC00000")).toEqual({
      valid: false,
      reason: "invalid_format",
    });
  });
});
