import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { distance, evaluate, type Facts } from "../packages/rights-engine/src";
const f: Facts = {
  distanceKm: 1000,
  arrivalDelay: 180,
  departureDelay: 120,
  regime: "EU",
  cause: "ordinary",
  disruption: "delay",
  noticeDays: null,
  passengers: 1,
  settled: false,
  passengerQualified: true,
  singleTicket: true,
  date: "2026-12-19",
};
describe("rights assessment", () => {
  it("handles delay threshold and future date", () => {
    expect(evaluate(f).amountMinor).toBe(25000);
    expect(evaluate({ ...f, arrivalDelay: 179 }).amountMinor).toBe(0);
    expect(evaluate({ ...f, date: "2027-10-23" }).ruleVersion).toBe(
      "EU2026-2202",
    );
  });
  it("requires evidence for unknown causes", () =>
    expect(evaluate({ ...f, cause: "unknown" }).state).toBe(
      "Pending evidence",
    ));
  it("keeps distance symmetric and bounded", () =>
    fc.assert(
      fc.property(
        fc.double({ min: -90, max: 90, noNaN: true }),
        fc.double({ min: -180, max: 180, noNaN: true }),
        (a, b) => {
          const d = distance([a, b], [0, 0]);
          return (
            d >= 0 &&
            d < 20016 &&
            Math.abs(d - distance([0, 0], [a, b])) < 0.001
          );
        },
      ),
    ));
});
