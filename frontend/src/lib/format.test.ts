<<<<<<< HEAD
import { describe, expect, it } from "vitest";
import { formatDate, formatNumber, formatPrice } from "./format";

describe("formatPrice", () => {
  it("formats a price as Colombian pesos with thousands separators", () => {
    expect(formatPrice(89000)).toBe("$89.000");
  });
});

describe("formatNumber", () => {
  it("formats a count with Colombian thousands separators", () => {
    expect(formatNumber(1234567)).toBe("1.234.567");
  });
});

describe("formatDate", () => {
  it("formats an ISO date in Spanish without shifting the day", () => {
    expect(formatDate("2026-02-14")).toBe("14 de febrero de 2026");
  });
});
=======
import { describe, expect, it } from "vitest";
import { formatDate, formatNumber, formatPrice } from "./format";

describe("formatPrice", () => {
  it("formats a price as Colombian pesos with thousands separators", () => {
    expect(formatPrice(89000)).toBe("$89.000");
  });
});

describe("formatNumber", () => {
  it("formats a count with Colombian thousands separators", () => {
    expect(formatNumber(1234567)).toBe("1.234.567");
  });
});

describe("formatDate", () => {
  it("formats an ISO date in Spanish without shifting the day", () => {
    expect(formatDate("2026-02-14")).toBe("14 de febrero de 2026");
  });
});
>>>>>>> AZ-S3-FE-11-ampliar-dashboard-indicadores-globales-119
