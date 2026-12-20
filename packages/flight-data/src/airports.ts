import dataset from "../../../data/airports/airports.json";
export type Airport = (typeof dataset.airports)[number];
export const airports = dataset.airports;
export const airportSource = {
  source: dataset.source,
  license: dataset.license,
  retrievedAt: dataset.retrievedAt,
};
export function findAirport(code: string) {
  const q = code.trim().toUpperCase();
  return airports.find((a) => a.iata === q || a.icao === q);
}
export function searchAirports(query: string, limit = 20) {
  const q = query.trim().toLowerCase();
  return airports
    .filter((a) =>
      [a.iata, a.icao, a.city, a.name].some((v) => v.toLowerCase().includes(q)),
    )
    .slice(0, Math.max(1, Math.min(100, limit)));
}
