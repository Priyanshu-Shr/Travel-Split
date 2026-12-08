import { EventEmitter } from 'node:events';

export interface TripRealtimeEvent {
  tripId: string;
  entity: 'trip' | 'member' | 'stop' | 'expense' | 'transfer' | 'settlement' | 'budget';
  action: string;
  timestamp: string;
  actorId?: string;
}

const globalForEvents = globalThis as unknown as {
  __tripsplitBus?: EventEmitter;
};

function getBus(): EventEmitter {
  if (!globalForEvents.__tripsplitBus) {
    const bus = new EventEmitter();
    bus.setMaxListeners(200);
    globalForEvents.__tripsplitBus = bus;
  }
  return globalForEvents.__tripsplitBus;
}

export function emitTripEvent(event: Omit<TripRealtimeEvent, 'timestamp'>): void {
  const fullEvent: TripRealtimeEvent = {
    ...event,
    timestamp: new Date().toISOString(),
  };
  getBus().emit(`trip:${event.tripId}`, fullEvent);
}

export function subscribeTripEvents(
  tripId: string,
  listener: (event: TripRealtimeEvent) => void
): () => void {
  const bus = getBus();
  const channel = `trip:${tripId}`;
  bus.on(channel, listener);
  return () => {
    bus.off(channel, listener);
  };
}
