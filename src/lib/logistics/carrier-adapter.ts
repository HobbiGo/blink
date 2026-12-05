export type CarrierShipmentStatus = "in_transit" | "exception" | "returned" | "delivered";

export type CarrierRegion = "indonesia" | "global";

export type CarrierRateRequest = {
  origin: {
    countryCode: string;
    postalCode?: string;
    city?: string;
  };
  destination: {
    countryCode: string;
    postalCode?: string;
    city?: string;
  };
  parcels: Array<{
    weightGrams: number;
    lengthCm?: number;
    widthCm?: number;
    heightCm?: number;
    declaredValue?: number;
    currency: string;
  }>;
};

export type CarrierRateQuote = {
  provider: string;
  serviceCode: string;
  serviceName: string;
  amount: string;
  currency: string;
  estimatedDeliveryAt?: string | null;
  expiresAt?: string | null;
  rawReference?: string | null;
};

export type CarrierBookingRequest = CarrierRateRequest & {
  orderId: string;
  serviceCode: string;
  recipient: {
    name: string;
    phone: string;
    address: string;
  };
  sender: {
    name: string;
    phone: string;
    address: string;
  };
};

export type CarrierBookingResult = {
  provider: string;
  carrier: string;
  trackingNumber: string;
  trackingUrl?: string | null;
  labelUrl?: string | null;
  providerShipmentId?: string | null;
};

export type NormalizedCarrierEvent = {
  provider: string;
  eventId: string;
  trackingNumber: string;
  status: CarrierShipmentStatus;
  note?: string;
  location?: string;
  occurredAt?: string;
};

export type CarrierWebhookRequest = {
  rawBody: string;
  headers: Headers;
};

/**
 * Provider implementations translate external APIs into this contract.
 * Keep secrets inside the implementation; never return credentials to the browser.
 */
export interface CarrierProviderAdapter {
  readonly code: string;
  readonly region: CarrierRegion;
  quoteRates(request: CarrierRateRequest): Promise<CarrierRateQuote[]>;
  createShipment(request: CarrierBookingRequest): Promise<CarrierBookingResult>;
  getTracking(trackingNumber: string): Promise<NormalizedCarrierEvent[]>;
  cancelShipment(providerShipmentId: string): Promise<{ cancelled: boolean; message?: string }>;
  verifyAndNormalizeWebhook(request: CarrierWebhookRequest): Promise<NormalizedCarrierEvent>;
}

/**
 * No provider is registered yet by design. Manual shipment recording and
 * normalized signed carrier events remain available until providers are chosen.
 */
const carrierAdapters = new Map<string, CarrierProviderAdapter>();

export function registerCarrierAdapter(adapter: CarrierProviderAdapter) {
  if (carrierAdapters.has(adapter.code)) {
    throw new Error(`Carrier adapter "${adapter.code}" is already registered.`);
  }
  carrierAdapters.set(adapter.code, adapter);
}

export function getCarrierAdapter(code: string) {
  return carrierAdapters.get(code) ?? null;
}

export function listCarrierAdapters() {
  return Array.from(carrierAdapters.values()).map((adapter) => ({
    code: adapter.code,
    region: adapter.region,
  }));
}
