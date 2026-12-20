export function draftLetter(
  j: { flight: string; from: string; to: string; date: string },
  assessment?: {
    state: string;
    source: string;
    amountMinor: number;
    currency: string;
    trace: string[];
  },
) {
  const review = assessment
    ? `\n\nMy preliminary assessment is ${assessment.state.toLowerCase()}. ${assessment.trace.join(" ")}\nLegal reference: ${assessment.source}`
    : "";
  return `Dear airline,\n\nI am writing regarding flight ${j.flight} from ${j.from} to ${j.to} on ${j.date}. Please review the disruption and confirm the rights and assistance applicable to my journey.${review}\n\nPlease let me know if you need further evidence.\n\nKind regards`;
}
export { exportClaim } from "./exports";
