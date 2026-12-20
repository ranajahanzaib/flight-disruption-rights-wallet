import { z } from "zod";
export const factsSchema = z.object({
  distanceKm: z.number().positive(),
  arrivalDelay: z.number().nonnegative().nullable(),
  departureDelay: z.number().nonnegative().nullable(),
  regime: z.enum(["EU", "UK", "none"]),
  cause: z.enum(["ordinary", "extraordinary", "unknown"]),
  disruption: z.enum(["delay", "cancellation", "denied-boarding"]),
  boardingInvoluntary: z.boolean().nullable().optional(),
  boardingReasonValid: z.boolean().nullable().optional(),
  noticeDays: z.number().nonnegative().nullable(),
  passengers: z.number().int().min(1).max(100),
  settled: z.boolean().nullable(),
  passengerQualified: z.boolean().nullable().optional(),
  singleTicket: z.boolean().nullable().optional(),
  date: z.iso.date(),
  intraEU: z.boolean().nullable().optional(),
  alternativeOffered: z.boolean().nullable().optional(),
  alternativeTaken: z.boolean().nullable().optional(),
  alternativeArrivalDelay: z.number().nullable().optional(),
  alternativeDepartureAdvance: z.number().nonnegative().nullable().optional(),
});
export const segmentSchema = z.object({
  from: z.string().regex(/^[A-Z]{3}$/),
  to: z.string().regex(/^[A-Z]{3}$/),
  carrier: z.string().max(80),
  flight: z.string().min(1).max(30),
  scheduledDeparture: z.iso.datetime({ offset: true }).nullable(),
  scheduledArrival: z.iso.datetime({ offset: true }).nullable(),
  actualDeparture: z.iso.datetime({ offset: true }).nullable(),
  actualArrival: z.iso.datetime({ offset: true }).nullable(),
});
export const journeyDetailsSchema = z.object({
  from: z.string().regex(/^[A-Z]{3}$/),
  to: z.string().regex(/^[A-Z]{3}$/),
  flight: z.string().min(1).max(30),
  date: z.iso.date(),
  segments: z.array(segmentSchema).max(12).optional(),
  passengers: z.array(z.string().min(1).max(100)).max(100).optional(),
  bookingReference: z.string().max(30).optional(),
});
export type JourneyDetails = z.infer<typeof journeyDetailsSchema>;
export type Segment = z.infer<typeof segmentSchema>;
