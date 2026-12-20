import { sources } from "@wallet/regulations";
/** Calendar-month arithmetic in UTC, clamped to the last day of the target month. */
export function addMonths(date: string, months: number) {
  const [y, m, d] = date.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}
export function regulatoryDeadlines(
  journeyDate: string,
  regime: "EU" | "UK",
  requestDate?: string,
) {
  if (regime !== "EU" || journeyDate < sources.reform.applicationDate)
    return {
      items: [],
      uncertainty:
        "National limitation periods and administrative windows require jurisdiction-specific review.",
    };
  const items = [
    {
      kind: "Compensation request window",
      date: addMonths(journeyDate, 9),
      source: sources.reform.url,
    },
  ];
  if (requestDate) {
    const d = new Date(requestDate + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + 30);
    items.push({
      kind: "Carrier response target",
      date: d.toISOString().slice(0, 10),
      source: sources.reform.url,
    });
  }
  return {
    items,
    uncertainty:
      "Article 7(9) addresses compensation requests. Court limitation periods require separate review.",
  };
}
