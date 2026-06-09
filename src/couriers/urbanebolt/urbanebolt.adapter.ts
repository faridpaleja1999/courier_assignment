import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpRetryClient } from '../../common/services/http-retry.client';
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
import { mapCreateOrderToUrbaneBolt } from './urbanebolt.mapper';

interface UrbaneBoltAuthResponse {
  token?: string;
  accessToken?: string;
  data?: {
    token?: string;
    accessToken?: string;
  };
}

interface UrbaneBoltCreateResponse {
  orderId?: string;
  shipmentId?: string;
  awbNumber?: string;
  awb?: string;
  status?: string;
  data?: Record<string, unknown>;
}

interface UrbaneBoltTrackResponse {
  awbNumber?: string;
  awb?: string;
  status?: string;
  trackingHistory?: Array<Record<string, unknown>>;
  data?: Record<string, unknown>;
}

@Injectable()
export class UrbaneBoltAdapter implements ICourierAdapter {
  readonly partnerId = COURIER_PARTNERS.URBANEBOLT;
  private readonly logger = new Logger(UrbaneBoltAdapter.name);
  private token: string | null = null;
  private tokenExpiresAt = 0;

  constructor(
    private readonly configService: ConfigService,
    private readonly httpRetryClient: HttpRetryClient,
  ) {}

  async createShipment(
    request: CreateShipmentRequest,
    requestId: string,
  ): Promise<CreateShipmentResult> {
    const payload = mapCreateOrderToUrbaneBolt(request);
    const response = await this.authenticatedRequest<UrbaneBoltCreateResponse>(
      'POST',
      this.configService.get<string>('urbanebolt.createPath', '/api/Shipment/Create'),
      payload,
      requestId,
      request.orderId,
      'createShipment',
    );

    const data = (response.data ?? response) as Record<string, unknown>;
    const courierOrderId = String(
      response.orderId ??
        response.shipmentId ??
        data.orderId ??
        data.shipmentId ??
        request.orderId,
    );
    const awbNumber = String(
      response.awbNumber ?? response.awb ?? data.awbNumber ?? data.awb ?? '',
    );

    return {
      courierOrderId,
      awbNumber,
      status: this.mapStatus(String(response.status ?? data.status ?? 'CREATED')),
      requestPayload: payload,
      responsePayload: response as unknown as Record<string, unknown>,
    };
  }

  async trackShipment(
    courierOrderId: string,
    awbNumber: string | null,
    requestId: string,
  ): Promise<TrackShipmentResult> {
    const trackPath = this.configService.get<string>(
      'urbanebolt.trackPath',
      '/api/Shipment/Track',
    );
    const payload = {
      orderId: courierOrderId,
      awbNumber: awbNumber ?? undefined,
    };

    const response = await this.authenticatedRequest<UrbaneBoltTrackResponse>(
      'POST',
      trackPath,
      payload,
      requestId,
      courierOrderId,
      'trackShipment',
    );

    const data = (response.data ?? response) as Record<string, unknown>;
    const history = (response.trackingHistory ??
      data.trackingHistory ??
      []) as Array<Record<string, unknown>>;

    const events: TrackingEvent[] = history.map((item) => ({
      status: this.mapStatus(String(item.status ?? item.eventStatus ?? 'IN_TRANSIT')),
      description: String(item.description ?? item.remark ?? item.status ?? 'Status update'),
      location: item.location ? String(item.location) : undefined,
      occurredAt: String(
        item.timestamp ?? item.date ?? item.occurredAt ?? new Date().toISOString(),
      ),
    }));

    const currentStatus = this.mapStatus(
      String(response.status ?? data.status ?? events.at(-1)?.status ?? 'IN_TRANSIT'),
    );

    return {
      status: currentStatus,
      awbNumber: String(response.awbNumber ?? response.awb ?? awbNumber ?? ''),
      events,
      requestPayload: payload,
      responsePayload: response as unknown as Record<string, unknown>,
    };
  }

  async cancelShipment(
    courierOrderId: string,
    awbNumber: string | null,
    reason: string | undefined,
    requestId: string,
  ): Promise<CancelShipmentResult> {
    const payload = {
      orderId: courierOrderId,
      awbNumber: awbNumber ?? undefined,
      reason: reason ?? 'Cancelled by merchant',
    };

    const response = await this.authenticatedRequest<Record<string, unknown>>(
      'POST',
      this.configService.get<string>(
        'urbanebolt.cancelPath',
        '/api/Shipment/Cancel',
      ),
      payload,
      requestId,
      courierOrderId,
      'cancelShipment',
    );

    return {
      status: ShipmentStatus.CANCELLED,
      requestPayload: payload,
      responsePayload: response,
    };
  }

  private async authenticatedRequest<T>(
    method: 'GET' | 'POST',
    path: string,
    data: Record<string, unknown> | undefined,
    requestId: string,
    orderId: string,
    operation: string,
  ): Promise<T> {
    const token = await this.getToken(requestId);
    const baseUrl = this.configService.get<string>('urbanebolt.baseUrl');
    const url = `${baseUrl}${path}`;

    return this.httpRetryClient.request<T>(
      {
        method,
        url,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        data,
      },
      {
        requestId,
        orderId,
        courierPartner: this.partnerId,
        operation,
      },
      async () => {
        await this.authenticate(requestId, true);
      },
    );
  }

  private async getToken(requestId: string): Promise<string> {
    if (this.token && Date.now() < this.tokenExpiresAt) {
      return this.token;
    }
    return this.authenticate(requestId);
  }

  private async authenticate(
    requestId: string,
    force = false,
  ): Promise<string> {
    if (!force && this.token && Date.now() < this.tokenExpiresAt) {
      return this.token;
    }

    const baseUrl = this.configService.get<string>('urbanebolt.baseUrl');
    const authPath = this.configService.get<string>('urbanebolt.authPath');
    const email = this.configService.get<string>('urbanebolt.email');
    const password = this.configService.get<string>('urbanebolt.password');
    const apiKey = this.configService.get<string>('urbanebolt.apiKey');

    const payload = apiKey
      ? { apiKey }
      : { email, password };

    const response = await this.httpRetryClient.request<UrbaneBoltAuthResponse>(
      {
        method: 'POST',
        url: `${baseUrl}${authPath}`,
        headers: { 'Content-Type': 'application/json' },
        data: payload,
      },
      {
        requestId,
        courierPartner: this.partnerId,
        operation: 'authenticate',
      },
    );

    const token =
      response.token ??
      response.accessToken ??
      response.data?.token ??
      response.data?.accessToken;

    if (!token) {
      this.logger.error(
        `[${requestId}] UrbaneBolt auth response missing token`,
      );
      throw new Error('UrbaneBolt authentication response did not include a token');
    }

    this.token = token;
    this.tokenExpiresAt = Date.now() + 55 * 60 * 1000;
    return token;
  }

  private mapStatus(rawStatus: string): ShipmentStatus {
    const normalized = rawStatus.toUpperCase().replace(/\s+/g, '_');
    const mapping: Record<string, ShipmentStatus> = {
      CREATED: ShipmentStatus.CREATED,
      BOOKED: ShipmentStatus.CREATED,
      MANIFESTED: ShipmentStatus.CREATED,
      PICKED_UP: ShipmentStatus.PICKED_UP,
      PICKUP: ShipmentStatus.PICKED_UP,
      IN_TRANSIT: ShipmentStatus.IN_TRANSIT,
      OUT_FOR_DELIVERY: ShipmentStatus.OUT_FOR_DELIVERY,
      DELIVERED: ShipmentStatus.DELIVERED,
      CANCELLED: ShipmentStatus.CANCELLED,
      CANCELED: ShipmentStatus.CANCELLED,
      FAILED: ShipmentStatus.FAILED,
      RTO: ShipmentStatus.FAILED,
    };

    return mapping[normalized] ?? ShipmentStatus.IN_TRANSIT;
  }
}
