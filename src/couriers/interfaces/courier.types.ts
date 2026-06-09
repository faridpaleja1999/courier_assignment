import { ShipmentStatus } from '../../common/enums/shipment-status.enum';

export interface NormalizedAddress {
  name: string;
  phone: string;
  email?: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
}

export interface NormalizedPackage {
  weightKg: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  description?: string;
  quantity: number;
  value?: number;
}

export interface NormalizedPayment {
  mode: 'PREPAID' | 'COD';
  codAmount?: number;
}

export interface CreateShipmentRequest {
  orderId: string;
  pickupAddress: NormalizedAddress;
  deliveryAddress: NormalizedAddress;
  package: NormalizedPackage;
  payment: NormalizedPayment;
  reference?: string;
}

export interface CreateShipmentResult {
  courierOrderId: string;
  awbNumber: string;
  status: ShipmentStatus;
  requestPayload: Record<string, unknown>;
  responsePayload: Record<string, unknown>;
}

export interface TrackShipmentResult {
  status: ShipmentStatus;
  awbNumber?: string;
  events: TrackingEvent[];
  requestPayload: Record<string, unknown>;
  responsePayload: Record<string, unknown>;
}

export interface TrackingEvent {
  status: ShipmentStatus;
  description: string;
  location?: string;
  occurredAt: string;
}

export interface CancelShipmentResult {
  status: ShipmentStatus;
  requestPayload: Record<string, unknown>;
  responsePayload: Record<string, unknown>;
}
