/** Extract only explicit flight identifiers and airport codes for user review. */
export function parseBooking(text: string) {
  if (text.length > 10000)
    throw new RangeError("Booking text exceeds 10,000 characters");
  const flights = [...text.matchAll(/\b([A-Z]{2})\s?(\d{1,4})\b/g)].map(
    (m) => m[1] + " " + m[2],
  );
  const route = text.match(/\b([A-Z]{3})\s*(?:→|->|to|–|-)\s*([A-Z]{3})\b/i);
  const date = text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] || "";
  return {
    flight: flights[0] || "",
    from: route?.[1].toUpperCase() || "",
    to: route?.[2].toUpperCase() || "",
    date,
  };
}
