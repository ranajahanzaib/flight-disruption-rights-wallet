export const sources = {
  EU: {
    id: "EU261-2004",
    url: "https://eur-lex.europa.eu/eli/reg/2004/261/oj",
  },
  UK: {
    id: "UK261",
    url: "https://www.legislation.gov.uk/eur/2004/261/contents",
  },
  reform: {
    id: "EU2026-2202",
    url: "https://eur-lex.europa.eu/eli/reg/2026/2202/oj",
    applicationDate: "2027-10-23",
  },
} as const;
export const usRefundSource =
  "https://www.transportation.gov/individuals/aviation-consumer-protection/refunds";
export type Provision = {
  id: string;
  jurisdiction: string;
  citation: string;
  url: string;
  article: string;
  published: string | null;
  effective: string | null;
  applies: string | null;
  superseded: string | null;
  verified: string;
  conditions: string;
  exceptions: string;
  uncertainty: string;
};
export const provisions: Provision[] = [
  {
    id: "eu-compensation",
    jurisdiction: "EU",
    citation: "Regulation (EC) 261/2004",
    url: sources.EU.url,
    article: "5, 7",
    published: "2004-02-17",
    effective: "2005-02-17",
    applies: "2005-02-17",
    superseded: "2027-10-23",
    verified: "2026-12-19",
    conditions:
      "Cancellation, denied boarding and qualifying long arrival delays may give rise to compensation.",
    exceptions:
      "Notice, rerouting and extraordinary circumstances can affect compensation.",
    uncertainty:
      "Court interpretation and itinerary facts can change the outcome.",
  },
  {
    id: "eu-delay-case",
    jurisdiction: "EU",
    citation: "CJEU C-474/22",
    url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=ecli:ECLI:EU:C:2024:73",
    article: "Paragraph 19",
    published: null,
    effective: null,
    applies: null,
    superseded: null,
    verified: "2026-12-19",
    conditions:
      "Arrival at the final destination three hours or more after schedule may qualify.",
    exceptions:
      "Passenger qualification and extraordinary circumstances require review.",
    uncertainty: "Arrival time and check-in evidence may be disputed.",
  },
  {
    id: "uk-compensation",
    jurisdiction: "UK",
    citation: "UK Regulation 261/2004, as amended",
    url: sources.UK.url,
    article: "5, 7",
    published: null,
    effective: null,
    applies: null,
    superseded: null,
    verified: "2026-12-19",
    conditions: "Compensation depends on distance and disruption facts.",
    exceptions:
      "Notice, rerouting and extraordinary circumstances may affect compensation.",
    uncertainty: "Territorial scope and retained case law require review.",
  },
  {
    id: "eu-reform",
    jurisdiction: "EU",
    citation: "Regulation (EU) 2026/2202",
    url: sources.reform.url,
    article: "3",
    published: "2026-10-02",
    effective: "2026-10-22",
    applies: sources.reform.applicationDate,
    superseded: null,
    verified: "2026-12-19",
    conditions: "Revised rules apply from 23 October 2027.",
    exceptions:
      "Review transitional provisions before applying to an itinerary.",
    uncertainty: "Detailed revised calculations are not yet implemented.",
  },
  {
    id: "us-refunds",
    jurisdiction: "US",
    citation: "US DOT refund guidance",
    url: usRefundSource,
    article: "Refunds",
    published: null,
    effective: null,
    applies: null,
    superseded: null,
    verified: "2026-12-19",
    conditions:
      "Covered cancellations or significant changes may qualify for a refund when alternatives are declined.",
    exceptions: "Coverage and acceptance of alternatives matter.",
    uncertainty: "Significant change criteria depend on the itinerary.",
  },
];
