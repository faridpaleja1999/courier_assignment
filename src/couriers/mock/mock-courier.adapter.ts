import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { COURIER_PARTNERS } from '../../common/constants/courier.constants';
import { ShipmentStatus } from '../../common/enums/shipment-status.enum';
import { ICourierAdapter } from '../interfaces/courier-adapter.interface';
import {
  CancelShipmentResult,
  CreateShipmentRequest,
  CreateShipmentResult,
  TrackShipmentResult,
  TrackingEvent,
} from '../interfaces/courier.types';

@Injectable()
export class MockCourierAdapter implements ICourierAdapter {
  readonly partnerId = COURIER_PARTNERS.MOCK;
  private readonly shipments = new Map<
    string,
    {
      awbNumber: string;
      status: ShipmentStatus;
      events: TrackingEvent[];
    }
  >();

  constructor(private readonly configService: ConfigService) {}

  async createShipment(
    request: CreateShipmentRequest,
    _requestId: string,
  ): Promise<CreateShipmentResult> {
    await this.simulateDelay();
    this.maybeFail(request.orderId);

    const awbNumber = `MOCK${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
    const courierOrderId = `MOCK-ORD-${request.orderId}`;
    const requestPayload = { ...request };
    const responsePayload = {
      orderId: courierOrderId,
      awbNumber,
      status: ShipmentStatus.CREATED,
    };

    this.shipments.set(courierOrderId, {
      awbNumber,
      status: ShipmentStatus.CREATED,
      events: [
        {
          status: ShipmentStatus.CREATED,
          description: 'Shipment created in MockCourier',
          occurredAt: new Date().toISOString(),
        },
      ],
    });

    return {
      courierOrderId,
      awbNumber,
      status: ShipmentStatus.CREATED,
      requestPayload: requestPayload as unknown as Record<string, unknown>,
      responsePayload,
    };
  }

  async trackShipment(
    courierOrderId: string,
    awbNumber: string | null,
    _requestId: string,
  ): Promise<TrackShipmentResult> {
    await this.simulateDelay();
    const shipment = this.shipments.get(courierOrderId);
    if (!shipment) {
      return {
        status: ShipmentStatus.IN_TRANSIT,
        awbNumber: awbNumber ?? undefined,
        events: [],
        requestPayload: { courierOrderId, awbNumber },
        responsePayload: { message: 'Shipment not found in mock store' },
      };
    }

    if (shipment.status === ShipmentStatus.CREATED) {
      shipment.status = ShipmentStatus.IN_TRANSIT;
      shipment.events.push({
        status: ShipmentStatus.IN_TRANSIT,
        description: 'Shipment picked up',
        location: 'Mock Hub',
        occurredAt: new Date().toISOString(),
      });
    }

    return {
      status: shipment.status,
      awbNumber: shipment.awbNumber,
      events: shipment.events,
      requestPayload: { courierOrderId, awbNumber },
      responsePayload: { status: shipment.status, events: shipment.events },
    };
  }

  async cancelShipment(
    courierOrderId: string,
    awbNumber: string | null,
    reason: string | undefined,
    _requestId: string,
  ): Promise<CancelShipmentResult> {
    await this.simulateDelay();
    const shipment = this.shipments.get(courierOrderId);
    if (shipment) {
      shipment.status = ShipmentStatus.CANCELLED;
      shipment.events.push({
        status: ShipmentStatus.CANCELLED,
        description: reason ?? 'Cancelled',
        occurredAt: new Date().toISOString(),
      });
    }

    return {
      status: ShipmentStatus.CANCELLED,
      requestPayload: { courierOrderId, awbNumber, reason },
      responsePayload: { cancelled: true },
    };
  }

  private async simulateDelay(): Promise<void> {
    const delay = this.configService.get<number>(
      'mockCourier.simulatedDelayMs',
      200,
    );
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  private maybeFail(orderId: string): void {
    const failureRate = this.configService.get<number>(
      'mockCourier.failureRate',
      0,
    );
    if (failureRate > 0 && Math.random() < failureRate) {
      throw new Error(`MockCourier simulated failure for order ${orderId}`);
    }
  }
}
