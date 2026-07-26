import type { ReceiptTrip } from "@/lib/receipt-resolve";

let lastTrip: ReceiptTrip | null = null;

export function setReceiptTrip(trip: ReceiptTrip): void {
  lastTrip = trip;
}

export function getReceiptTrip(): ReceiptTrip | null {
  return lastTrip;
}

export function clearReceiptTrip(): void {
  lastTrip = null;
}
