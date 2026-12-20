export type Observation = {
  flight: string;
  date: string;
  status: "delayed" | "cancelled" | "scheduled" | "unknown";
  source: "synthetic";
  observedAt: string;
  departureDelay: number | null;
  arrivalDelay: number | null;
};
export interface FlightProvider {
  get(flight: string, date: string): Promise<Observation | null>;
}
export class SeededFlightProvider implements FlightProvider {
  async get(flight: string, date: string): Promise<Observation | null> {
    if (flight !== "DEMO 101" || date !== "2026-12-19") return null;
    return {
      flight,
      date,
      status: "delayed",
      source: "synthetic",
      observedAt: "2026-12-19T12:00:00Z",
      departureDelay: 190,
      arrivalDelay: 205,
    };
  }
}
export {
  airports,
  airportSource,
  findAirport,
  searchAirports,
  type Airport,
} from "./airports";
