import { expect, it } from "vitest";
import { obesityDates } from "./obesityDates";

it("counts the initial injection and the entire final week", () => {
  expect(obesityDates("2026-12-27", 68)).toEqual({ last: "2028-04-09", end: "2028-04-15" });
  expect(obesityDates("2026-12-27", 72)).toEqual({ last: "2028-05-07", end: "2028-05-13" });
  expect(obesityDates("2024-02-29", 68)).toEqual({ last: "2025-06-12", end: "2025-06-18" });
});

it("rejects missing or invalid dates", () => {
  for (const value of ["", "2026-02-29", "2027-04-31", "2027-01", "0001-01-01"]) {
    expect(obesityDates(value, 72)).toBeNull();
  }
});
