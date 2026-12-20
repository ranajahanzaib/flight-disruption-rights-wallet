import { sources } from "@wallet/regulations";
/** Article 10 screening. The fare must be the price attributable to the downgraded flight. */
export function evaluateDowngrade(f: {
  regime: "EU" | "UK";
  date: string;
  distanceKm: number;
  intraEU: boolean | null;
  fareMinor: number | null;
  outermostException: boolean | null;
}) {
  const future = f.regime === "EU" && f.date >= sources.reform.applicationDate;
  const source = future
    ? sources.reform.url
    : f.regime === "EU"
      ? sources.EU.url
      : sources.UK.url;
  if (
    f.fareMinor == null ||
    f.fareMinor < 0 ||
    !Number.isInteger(f.fareMinor) ||
    (f.regime === "EU" &&
      f.distanceKm > 3500 &&
      (f.intraEU == null || f.outermostException == null))
  ) {
    return { state: "Pending evidence", amountMinor: null, source };
  }
  const middle =
    f.distanceKm <= 3500 ||
    (f.regime === "EU" && f.intraEU && !f.outermostException);
  const percent = f.distanceKm <= 1500 ? 30 : middle ? 50 : 75;
  return {
    state: "Potentially eligible",
    amountMinor: Math.round((f.fareMinor * percent) / 100),
    percent,
    source,
  };
}
