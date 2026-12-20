export type CarrierRegion = "EU" | "UK" | "other" | "unknown";
export type JurisdictionFacts = {
  originCountry: string;
  destinationCountry: string;
  operatingCarrierRegion: CarrierRegion;
  singleTicket: boolean | null;
  passengerQualified: boolean | null;
  benefitsReceived: boolean | null;
};
const eu = new Set([
  "AT",
  "BE",
  "BG",
  "HR",
  "CY",
  "CZ",
  "DK",
  "EE",
  "FI",
  "FR",
  "DE",
  "GR",
  "HU",
  "IE",
  "IT",
  "LV",
  "LT",
  "LU",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SK",
  "SI",
  "ES",
  "SE",
]);
/** Country-level screening. Territorial exceptions and connecting itineraries need review. */
export function resolveJurisdiction(f: JurisdictionFacts) {
  const regimes: ("EU" | "UK")[] = [];
  const notes: string[] = [];
  if (
    eu.has(f.originCountry) ||
    (eu.has(f.destinationCountry) && f.operatingCarrierRegion === "EU")
  )
    regimes.push("EU");
  if (
    f.originCountry === "GB" ||
    (f.destinationCountry === "GB" &&
      (f.operatingCarrierRegion === "UK" || f.operatingCarrierRegion === "EU"))
  )
    regimes.push("UK");
  const missing: string[] = [];
  if (f.operatingCarrierRegion === "unknown")
    missing.push("Operating carrier jurisdiction");
  if (f.singleTicket === null) missing.push("Ticket arrangement");
  if (f.passengerQualified === null)
    missing.push("Passenger booking and check-in qualification");
  if (f.benefitsReceived === null) missing.push("Benefits already received");
  if (!f.singleTicket)
    notes.push("Separate tickets require segment-by-segment review.");
  if (f.benefitsReceived)
    notes.push("Review previous benefits before claiming.");
  if (regimes.length > 1)
    notes.push("Overlapping regimes do not create duplicate compensation.");
  notes.push(
    "Country screening excludes territorial and special itinerary exceptions.",
  );
  return {
    regimes,
    missing,
    notes,
    review:
      missing.length > 0 ||
      !f.singleTicket ||
      f.passengerQualified !== true ||
      f.benefitsReceived !== false,
  };
}
