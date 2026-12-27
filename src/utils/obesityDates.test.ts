import { expect, it } from "vitest";
import { obesityDates, reviewDates } from "./obesityDates";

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

it("counts 52 weekly injections for OSAS", () => {
  expect(obesityDates("2026-12-27", 52)).toEqual({ last: "2027-12-19", end: "2027-12-25" });
  expect(reviewDates("2027-08-31", "OSAS")).toEqual({
    early: { from: "2027-11-30", to: "2027-12-31" },
    psg: { from: "2028-02-29", to: "2028-03-31" },
  });
});

it("returns a review date, not a stop date, for MASH", () => {
  expect(reviewDates("2028-02-29", "MASH")).toEqual({
    early: { from: "2028-05-29", to: "2028-06-29" },
    liver: "2029-02-28",
  });
  expect(reviewDates("2027-02-29", "MASH")).toBeNull();
});
