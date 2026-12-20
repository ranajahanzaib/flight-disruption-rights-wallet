import { usRefundSource } from "@wallet/regulations";
export function evaluateUSRefund(f: {
  covered: boolean | null;
  cancelled: boolean;
  significantChange: boolean | null;
  acceptedAlternative: boolean | null;
}) {
  let state = "Pending evidence";
  if (f.covered === false) state = "Not applicable";
  else if (f.covered === true && f.acceptedAlternative === true)
    state = "Not eligible";
  else if (f.covered === true && f.acceptedAlternative === false) {
    if (f.cancelled || f.significantChange === true)
      state = "Potentially eligible";
    else if (f.significantChange === false) state = "Not eligible";
  }
  return {
    state,
    source: usRefundSource,
    explanation:
      "A covered cancellation or significant change may qualify for a refund when the passenger declines alternatives.",
  };
}
