import { sources } from "@wallet/regulations";
export type Facts = {
  distanceKm: number;
  arrivalDelay: number | null;
  departureDelay: number | null;
  regime: "EU" | "UK" | "none";
  cause: "ordinary" | "extraordinary" | "unknown";
  disruption: "delay" | "cancellation" | "denied-boarding";
  boardingInvoluntary?: boolean | null;
  boardingReasonValid?: boolean | null;
  noticeDays: number | null;
  passengers: number;
  settled: boolean | null;
  date: string;
  passengerQualified?: boolean | null;
  singleTicket?: boolean | null;
  intraEU?: boolean | null;
  alternativeOffered?: boolean | null;
  alternativeTaken?: boolean | null;
  alternativeArrivalDelay?: number | null;
  alternativeDepartureAdvance?: number | null;
};
export function distance(a: [number, number], b: [number, number]) {
  const r = Math.PI / 180,
    dlat = (b[0] - a[0]) * r,
    dlon = (b[1] - a[1]) * r;
  const h =
    Math.sin(dlat / 2) ** 2 +
    Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dlon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h))));
}
export function evaluate(f: Facts) {
  return evaluateVersion(
    f,
    f.regime === "EU" && f.date >= sources.reform.applicationDate,
  );
}
/** Informational comparison for supported EU delay and cancellation facts only. */
export function compareEU(f: Facts) {
  const input = { ...f, regime: "EU" as const };
  return {
    current: evaluateVersion(input, false),
    reform: evaluateVersion(input, true),
    simulation: true,
  };
}
function evaluateVersion(f: Facts, future: boolean) {
  const source = future
    ? sources.reform.url
    : f.regime === "UK"
      ? sources.UK.url
      : sources.EU.url;
  let state = "Potentially eligible",
    amount = 0;
  const trace: string[] = [];
  const missing: string[] = [];
  const unsupported =
    f.regime === "none" ||
    (f.regime === "EU" && f.date < "2005-02-17") ||
    (f.regime === "UK" && f.date < "2021-01-01");
  const band = f.distanceKm <= 1500 ? 0 : f.distanceKm <= 3500 ? 1 : 2;
  const euBandUnknown = f.regime === "EU" && band === 2 && f.intraEU == null;
  const amountBand = f.regime === "EU" && f.intraEU && band === 2 ? 1 : band;
  const base = (
    f.regime === "UK" ? [22000, 35000, 52000] : [25000, 40000, 60000]
  )[amountBand];
  if (unsupported) {
    state = "Requires specialist review";
    trace.push(
      f.regime === "none"
        ? "Jurisdiction has not been established."
        : "The journey predates this supported rule version.",
    );
  } else if (f.passengerQualified === false) {
    state = "Not eligible";
    trace.push("Passenger qualification was not met.");
  } else if (
    f.passengerQualified == null ||
    f.singleTicket == null ||
    f.settled == null
  ) {
    state = "Pending evidence";
    if (f.passengerQualified == null) missing.push("Passenger qualification");
    if (f.singleTicket == null) missing.push("Ticket arrangement");
    if (f.settled == null) missing.push("Previous settlement");
  } else if (!f.singleTicket) {
    state = "Requires specialist review";
    trace.push("Separate tickets require individual segment assessment.");
  } else if (f.settled) {
    state = "Requires specialist review";
    trace.push("Review previous settlements to avoid duplicate recovery.");
  } else if (
    f.disruption === "denied-boarding" &&
    f.boardingInvoluntary === false
  ) {
    state = "Not eligible";
    trace.push("Voluntary surrender requires review of the agreed benefits.");
  } else if (
    f.disruption === "denied-boarding" &&
    f.boardingReasonValid === true
  ) {
    state = "Requires specialist review";
    trace.push("A safety, security or documentation reason requires review.");
  } else if (
    f.disruption === "denied-boarding" &&
    (f.boardingInvoluntary == null || f.boardingReasonValid == null)
  ) {
    state = "Pending evidence";
    missing.push("Boarding refusal circumstances");
  } else if (
    f.disruption === "cancellation" &&
    f.noticeDays !== null &&
    f.noticeDays >= 14
  ) {
    state = "Not eligible";
    trace.push(
      "Cancellation notice was given at least 14 days before departure.",
    );
  } else if (f.disruption === "delay" && f.arrivalDelay === null) {
    state = "Pending evidence";
    missing.push("Actual arrival delay");
  } else if (
    f.disruption === "delay" &&
    (future ? f.arrivalDelay! <= 180 : f.arrivalDelay! < 180)
  ) {
    state = "Not eligible";
    trace.push(
      future
        ? "Arrival delay does not exceed 180 minutes under revised Article 6."
        : "Arrival delay is below 180 minutes.",
    );
  } else if (f.cause === "extraordinary") {
    state = "Disputed";
    trace.push(
      "The carrier must establish the extraordinary circumstance and reasonable measures.",
    );
  } else if (f.cause === "unknown") {
    state = "Pending evidence";
    missing.push("Disruption cause");
  } else if (f.disruption === "cancellation" && f.noticeDays === null) {
    state = "Pending evidence";
    missing.push("Cancellation notice timing");
  } else if (euBandUnknown) {
    state = "Pending evidence";
    missing.push("Whether the flight is intra-EU");
  } else {
    let exempt = false;
    if (f.disruption === "cancellation") {
      const early = future ? 60 : f.noticeDays! >= 7 ? 120 : 60,
        late = future ? 120 : f.noticeDays! >= 7 ? 240 : 120;
      if (
        f.alternativeOffered === true &&
        f.alternativeArrivalDelay != null &&
        f.alternativeDepartureAdvance != null &&
        f.alternativeDepartureAdvance <= early &&
        f.alternativeArrivalDelay < late
      ) {
        exempt = true;
        state = "Not eligible";
        trace.push(
          "The offered rerouting meets the cancellation notice exception.",
        );
      } else if (
        f.alternativeOffered == null ||
        (f.alternativeOffered === true &&
          (f.alternativeArrivalDelay == null ||
            f.alternativeDepartureAdvance == null))
      ) {
        state = "Pending evidence";
        missing.push("Rerouting offer and timings");
        exempt = true;
      }
    }
    if (!exempt) {
      let reduction = false;
      const threshold = [120, 180, 240][amountBand];
      if (
        f.disruption === "cancellation" &&
        f.alternativeOffered === true &&
        f.alternativeArrivalDelay != null &&
        f.alternativeArrivalDelay <= threshold &&
        (!future || amountBand === 2)
      )
        reduction = true;
      if (
        f.disruption === "delay" &&
        amountBand === 2 &&
        f.arrivalDelay != null &&
        f.arrivalDelay <= (future ? 240 : 239.999)
      )
        reduction = true;
      let factor = reduction ? 0.5 : 1;
      if (
        future &&
        f.disruption === "cancellation" &&
        f.alternativeTaken === true &&
        f.alternativeDepartureAdvance != null &&
        f.alternativeDepartureAdvance > 60 &&
        f.alternativeDepartureAdvance < 180
      ) {
        factor = Math.min(
          factor,
          f.alternativeDepartureAdvance < 120 ? 0.5 : 0.75,
        );
        trace.push(
          "Revised Article 7(3) permits a reduction for an earlier rerouted journey.",
        );
      }
      amount = base * factor;
      trace.push(
        `Distance ${f.distanceKm} km selects band ${amountBand + 1}.`,
        reduction
          ? "A 50% reduction applies to the supplied arrival timing."
          : "Base compensation before any unrecorded rerouting reduction.",
      );
    }
  }
  if (missing.length)
    trace.push("Missing information: " + missing.join(", ") + ".");
  const careThreshold = amountBand === 0 ? 120 : amountBand === 1 ? 180 : 240;
  const care = unsupported
    ? "Requires specialist review"
    : f.disruption === "denied-boarding"
      ? "Potentially eligible"
      : future
        ? "Potentially eligible"
        : f.disruption === "cancellation"
          ? "Potentially eligible"
          : f.departureDelay === null
            ? "Pending evidence"
            : f.departureDelay >= careThreshold
              ? "Potentially eligible"
              : "Not eligible";
  if (future)
    trace.push(
      "Revised EU rules apply from 23 October 2027. Article 7 permits reduction for the long-haul band.",
    );
  const refund = unsupported
    ? "Requires specialist review"
    : f.disruption !== "delay"
      ? "Potentially eligible"
      : f.departureDelay == null
        ? "Pending evidence"
        : f.departureDelay >= 300
          ? "Potentially eligible"
          : "Not eligible";
  const rights = {
    compensation: { state, article: "5, 7", source },
    care: { state: care, article: "9", source },
    refund: { state: refund, article: "8", source },
    rerouting: {
      state: unsupported
        ? "Requires specialist review"
        : f.disruption === "delay"
          ? "Requires specialist review"
          : "Potentially eligible",
      article: "8",
      source,
    },
    expenses: {
      state:
        care === "Potentially eligible"
          ? "Pending evidence"
          : "Requires specialist review",
      article: "9",
      source,
    },
  };
  return {
    rights,
    state,
    amountMinor: amount * f.passengers,
    currency: f.regime === "UK" ? "GBP" : "EUR",
    care,
    trace,
    source,
    missing,
    ruleVersion: future
      ? sources.reform.id
      : f.regime === "UK"
        ? sources.UK.id
        : sources.EU.id,
  };
}
export { addMonths, regulatoryDeadlines } from "./deadlines";
export { evaluateDowngrade } from "./downgrade";
export {
  resolveJurisdiction,
  type CarrierRegion,
  type JurisdictionFacts,
} from "./jurisdiction";
export { evaluateUSRefund } from "./us";
export function evaluateVoucher(v: {
  valueMinor: number;
  cashMinor: number | null;
  expires: string | null;
  transferable: boolean | null;
  restricted: boolean;
  refundable: boolean | null;
  waiver: boolean;
}) {
  const risks: string[] = [];
  if (v.cashMinor !== null && v.valueMinor < v.cashMinor)
    risks.push("Voucher value is below the cash alternative.");
  if (v.expires) risks.push("Check the expiry date and booking restrictions.");
  if (v.transferable === false) risks.push("Voucher is not transferable.");
  if (v.restricted) risks.push("Usage restrictions apply.");
  if (v.refundable === false) risks.push("Voucher is not refundable.");
  if (v.waiver)
    risks.push("Review settlement or waiver language before accepting.");
  return {
    risks,
    reviewRequired: v.waiver || v.cashMinor === null,
    source: sources.EU.url,
  };
}
