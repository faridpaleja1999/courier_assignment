import {
  CancelShipmentResult,
  CreateShipmentRequest,
  CreateShipmentResult,
  TrackShipmentResult,
} from './courier.types';

export interface ICourierAdapter {
  readonly partnerId: string;

  createShipment(
    request: CreateShipmentRequest,
    requestId: string,
  ): Promise<CreateShipmentResult>;

  trackShipment(
    courierOrderId: string,
    awbNumber: string | null,
    requestId: string,
  ): Promise<TrackShipmentResult>;

  cancelShipment(
    courierOrderId: string,
    awbNumber: string | null,
    reason: string | undefined,
    requestId: string,
  ): Promise<CancelShipmentResult>;
}

export const COURIER_ADAPTER = Symbol('COURIER_ADAPTER');
