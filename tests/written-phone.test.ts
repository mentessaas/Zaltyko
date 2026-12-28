import { describe, expect, it } from "vitest";

import { readWrittenPhone } from "@/modules/families/domain/guardian-contact-normalization";

describe("a telephone as it is written in a list", () => {
  it.each([
    ["ES", "612 34 56 78", "+34612345678"], ["ES", "0034 612-345-678", "+34612345678"], ["ES", "34612345678", "+34612345678"], ["ES", "952 00 11 22", "+34952001122"],
    ["ES", "612 34 56 / 623456789", "+34623456789"], ["ES", "+44 7911 123456", "+447911123456"],
    ["MX", "55 1234 5678", "+525512345678"], ["MX", "+52 1 55 1234 5678", "+525512345678"], ["ES", "+52 1 55 1234 5678", "+525512345678"],
    ["PE", "987 654 321", "+51987654321"], ["PE", "+51 1 234 5678", "+5112345678"],
  ])("%s: %s", (country, written, stored) => expect(readWrittenPhone(written, country)).toBe(stored));

  it.each([["ES", "612 34 56"], ["ES", "+34 61234567"], ["ES", "llamar tarde"], ["PE", "1 234 5678"], ["AR", "11 2345 6789"], [null, "612 34 56 78"], ["ES", ""]])(
    "%s: «%s» is not whole, and nothing is made up", (country, written) => expect(readWrittenPhone(written, country)).toBeNull()
  );
});
