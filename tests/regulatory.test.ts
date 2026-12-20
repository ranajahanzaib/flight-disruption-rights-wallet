import { describe, expect, it } from "vitest";
import {
  addMonths,
  compareEU,
  evaluate,
  evaluateUSRefund,
  evaluateVoucher,
  regulatoryDeadlines,
  resolveJurisdiction,
  type Facts,
} from "../packages/rights-engine/src";
const base: Facts = {
  distanceKm: 1500,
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
describe("EU 261 articles 5–9 and CJEU C-474/22", () => {
  it("uses exact distance and arrival boundaries", () => {
    expect(evaluate(base).amountMinor).toBe(25000);
    expect(evaluate({ ...base, distanceKm: 1501 }).amountMinor).toBe(40000);
    expect(
      evaluate({ ...base, distanceKm: 4000, intraEU: true }).amountMinor,
    ).toBe(40000);
    expect(
      evaluate({ ...base, distanceKm: 4000, intraEU: false, arrivalDelay: 210 })
        .amountMinor,
    ).toBe(30000);
    expect(evaluate({ ...base, arrivalDelay: 179 }).amountMinor).toBe(0);
    expect(evaluate({ ...base, passengers: 3 }).amountMinor).toBe(75000);
  });
  it("withholds unknown and settled compensation", () => {
    expect(evaluate({ ...base, distanceKm: 4000 }).state).toBe(
      "Pending evidence",
    );
    expect(evaluate({ ...base, settled: true }).amountMinor).toBe(0);
    expect(evaluate({ ...base, cause: "extraordinary" }).state).toBe(
      "Disputed",
    );
    expect(evaluate({ ...base, arrivalDelay: null }).state).toBe(
      "Pending evidence",
    );
  });
  it("evaluates cancellation notice and rerouting", () => {
    const f = {
      ...base,
      disruption: "cancellation" as const,
      noticeDays: 8,
      alternativeOffered: true,
      alternativeDepartureAdvance: 120,
      alternativeArrivalDelay: 239,
    };
    expect(evaluate(f).state).toBe("Not eligible");
    expect(evaluate({ ...f, alternativeArrivalDelay: 240 }).amountMinor).toBe(
      25000,
    );
    expect(evaluate({ ...f, noticeDays: 14 }).state).toBe("Not eligible");
    expect(evaluate({ ...f, alternativeOffered: null }).state).toBe(
      "Pending evidence",
    );
  });
  it("selects the revised article only on its application date", () => {
    expect(evaluate({ ...base, date: "2027-10-22" }).amountMinor).toBe(25000);
    expect(evaluate({ ...base, date: "2027-10-23" }).amountMinor).toBe(0);
    expect(compareEU(base).simulation).toBe(true);
  });
});
describe("UK, US and other screening", () => {
  it("uses sterling bands", () =>
    expect(
      evaluate({ ...base, regime: "UK", distanceKm: 3600 }).amountMinor,
    ).toBe(26000));
  it("does not infer a refund when facts are unknown", () =>
    expect(
      evaluateUSRefund({
        covered: null,
        cancelled: true,
        significantChange: null,
        acceptedAlternative: false,
      }).state,
    ).toBe("Pending evidence"));
  it("flags overlapping jurisdictions", () =>
    expect(
      resolveJurisdiction({
        originCountry: "GB",
        destinationCountry: "FR",
        operatingCarrierRegion: "EU",
        singleTicket: true,
        passengerQualified: true,
        benefitsReceived: false,
      }).regimes,
    ).toEqual(["EU", "UK"]));
  it("flags voucher waivers", () =>
    expect(
      evaluateVoucher({
        valueMinor: 100,
        cashMinor: 200,
        expires: null,
        transferable: false,
        restricted: true,
        refundable: false,
        waiver: true,
      }).reviewRequired,
    ).toBe(true));
  it("clamps calendar months and restricts new deadlines to the revised period", () => {
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(regulatoryDeadlines("2027-10-23", "EU").items[0].date).toBe(
      "2028-07-23",
    );
    expect(regulatoryDeadlines("2027-10-22", "EU").items).toHaveLength(0);
  });
});
