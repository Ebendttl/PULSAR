// Tiny event bus: anything that observes on-chain activity can make the
// hero pulsar react, without coupling components together.

export const PULSE_EVENT = "pulsar:pulse";

export interface PulseDetail {
  tone?: "solar" | "signal";
  strength?: number;
}

export function emitPulse(detail: PulseDetail = {}): void {
  window.dispatchEvent(new CustomEvent<PulseDetail>(PULSE_EVENT, { detail }));
}
