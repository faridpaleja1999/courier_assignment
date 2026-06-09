import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppException } from '../common/exceptions/app.exception';
import { ErrorCode } from '../common/enums/error-code.enum';
import { BatchStatus } from '../common/enums/batch-status.enum';
import { ShipmentStatus } from '../common/enums/shipment-status.enum';
import { CourierRegistryService } from '../couriers/registry/courier-registry.service';
import { BulkBatchEntity } from './entities/bulk-batch.entity';
import { OrderEntity } from './entities/order.entity';
import { TrackingHistoryEntity } from './entities/tracking-history.entity';
import {
  BulkCreateOrdersDto,
  CancelOrderDto,
  CreateOrderDto,
} from './dto/order.dto';
import {
  mapOrderToResponse,
  toCreateShipmentRequest,
} from './mappers/order.mapper';

export interface BulkOrderJobPayload {
  batchId: string;
  orderDto: CreateOrderDto;
  requestId: string;
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepository: Repository<OrderEntity>,
    @InjectRepository(TrackingHistoryEntity)
    private readonly trackingRepository: Repository<TrackingHistoryEntity>,
    @InjectRepository(BulkBatchEntity)
    private readonly batchRepository: Repository<BulkBatchEntity>,
    private readonly courierRegistry: CourierRegistryService,
  ) {}

  async createOrder(dto: CreateOrderDto, requestId: string) {
    const existing = await this.orderRepository.findOne({
      where: { orderId: dto.order_id },
    });

    if (existing) {
      if (existing.status === ShipmentStatus.FAILED) {
        return mapOrderToResponse(existing);
      }
      throw new AppException(
        ErrorCode.DUPLICATE_ORDER,
        `Order with order_id '${dto.order_id}' already exists`,
        HttpStatus.CONFLICT,
        { order_id: dto.order_id, internal_id: existing.id },
      );
    }

    const adapter = this.courierRegistry.resolve(dto.courier_partner);
    const shipmentRequest = toCreateShipmentRequest(dto);

    const order = this.orderRepository.create({
      orderId: dto.order_id,
      courierPartner: dto.courier_partner.toLowerCase(),
      status: ShipmentStatus.CREATED,
    });

    try {
      const result = await adapter.createShipment(shipmentRequest, requestId);
      order.courierOrderId = result.courierOrderId;
      order.awbNumber = result.awbNumber;
      order.status = result.status;
      order.requestPayload = result.requestPayload;
      order.responsePayload = result.responsePayload;
    } catch (error) {
      order.status = ShipmentStatus.FAILED;
      order.lastError = this.serializeError(error);
      await this.orderRepository.save(order);
      throw error;
    }

    const saved = await this.orderRepository.save(order);
    await this.appendTrackingHistory(
      saved.id,
      saved.status,
      'Shipment created',
      saved.responsePayload ?? {},
    );

    return mapOrderToResponse(saved);
  }

  async trackOrder(
    orderId: string,
    courierPartner: string,
    refresh: boolean,
    requestId: string,
  ) {
    const order = await this.findOrderOrThrow(orderId, courierPartner);
    let currentStatus = order.status;
    let awbNumber = order.awbNumber;

    if (refresh && order.courierOrderId) {
      const adapter = this.courierRegistry.resolve(order.courierPartner);
      try {
        const trackResult = await adapter.trackShipment(
          order.courierOrderId,
          order.awbNumber,
          requestId,
        );
        currentStatus = trackResult.status;
        awbNumber = trackResult.awbNumber ?? order.awbNumber;
        order.status = currentStatus;
        order.awbNumber = awbNumber;
        order.responsePayload = trackResult.responsePayload;
        await this.orderRepository.save(order);

        for (const event of trackResult.events) {
          await this.appendTrackingHistory(
            order.id,
            event.status,
            event.description,
            trackResult.responsePayload,
            event.location,
          );
        }
      } catch (error) {
        order.lastError = this.serializeError(error);
        await this.orderRepository.save(order);
        throw error;
      }
    }

    const history = await this.trackingRepository.find({
      where: { orderId: order.id },
      order: { recordedAt: 'ASC' },
    });

    return {
      success: true,
      data: {
        order_id: order.orderId,
        courier_partner: order.courierPartner,
        courier_order_id: order.courierOrderId,
        awb_number: awbNumber,
        status: currentStatus,
        tracking_history: history.map((item) => ({
          status: item.status,
          description: item.description,
          location: item.location,
          recorded_at: item.recordedAt.toISOString(),
        })),
      },
    };
  }

  async cancelOrder(
    orderId: string,
    dto: CancelOrderDto,
    requestId: string,
  ) {
    const order = await this.findOrderOrThrow(orderId, dto.courier_partner);

    if (order.status === ShipmentStatus.CANCELLED) {
      return mapOrderToResponse(order);
    }

    if (!order.courierOrderId) {
      throw new AppException(
        ErrorCode.COURIER_CLIENT_ERROR,
        'Cannot cancel order because courier shipment was never created',
        HttpStatus.BAD_REQUEST,
      );
    }

    const adapter = this.courierRegistry.resolve(order.courierPartner);

    try {
      const result = await adapter.cancelShipment(
        order.courierOrderId,
        order.awbNumber,
        dto.reason,
        requestId,
      );
      order.status = result.status;
      order.requestPayload = {
        ...(order.requestPayload ?? {}),
        cancel: result.requestPayload,
      };
      order.responsePayload = {
        ...(order.responsePayload ?? {}),
        cancel: result.responsePayload,
      };
    } catch (error) {
      order.lastError = this.serializeError(error);
      await this.orderRepository.save(order);
      throw error;
    }

    const saved = await this.orderRepository.save(order);
    await this.appendTrackingHistory(
      saved.id,
      ShipmentStatus.CANCELLED,
      dto.reason ?? 'Order cancelled',
      saved.responsePayload ?? {},
    );

    return mapOrderToResponse(saved);
  }

  async createBulkBatch(dto: BulkCreateOrdersDto, requestId: string) {
    const batch = await this.batchRepository.save(
      this.batchRepository.create({
        status: BatchStatus.PENDING,
        totalCount: dto.orders.length,
      }),
    );

    return {
      batch,
      requestId,
    };
  }

  async processBulkOrder(payload: BulkOrderJobPayload): Promise<void> {
    const batch = await this.batchRepository.findOne({
      where: { id: payload.batchId },
    });
    if (!batch) {
      return;
    }

    if (batch.status === BatchStatus.PENDING) {
      batch.status = BatchStatus.PROCESSING;
      await this.batchRepository.save(batch);
    }

    try {
      const existing = await this.orderRepository.findOne({
        where: { orderId: payload.orderDto.order_id },
      });

      if (existing && existing.status !== ShipmentStatus.FAILED) {
        batch.successCount += 1;
      } else {
        const orderEntity = this.orderRepository.create({
          orderId: payload.orderDto.order_id,
          courierPartner: payload.orderDto.courier_partner.toLowerCase(),
          batchId: payload.batchId,
          status: ShipmentStatus.CREATED,
        });

        const adapter = this.courierRegistry.resolve(
          payload.orderDto.courier_partner,
        );
        const shipmentRequest = toCreateShipmentRequest(payload.orderDto);
        const result = await adapter.createShipment(
          shipmentRequest,
          payload.requestId,
        );

        orderEntity.courierOrderId = result.courierOrderId;
        orderEntity.awbNumber = result.awbNumber;
        orderEntity.status = result.status;
        orderEntity.requestPayload = result.requestPayload;
        orderEntity.responsePayload = result.responsePayload;

        const saved = await this.orderRepository.save(orderEntity);
        await this.appendTrackingHistory(
          saved.id,
          saved.status,
          'Shipment created via bulk batch',
          saved.responsePayload ?? {},
        );
        batch.successCount += 1;
      }
    } catch (error) {
      batch.failureCount += 1;
      await this.persistBulkFailure(payload, error);
      this.logger.error(
        `[${payload.requestId}] Bulk order failed order=${payload.orderDto.order_id} courier=${payload.orderDto.courier_partner}`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    const processed = batch.successCount + batch.failureCount;
    if (processed >= batch.totalCount) {
      batch.status =
        batch.failureCount === 0
          ? BatchStatus.COMPLETED
          : batch.successCount === 0
            ? BatchStatus.FAILED
            : BatchStatus.PARTIAL;
    }

    await this.batchRepository.save(batch);
  }

  async getBulkBatchStatus(batchId: string) {
    const batch = await this.batchRepository.findOne({ where: { id: batchId } });
    if (!batch) {
      throw new AppException(
        ErrorCode.BATCH_NOT_FOUND,
        `Bulk batch '${batchId}' not found`,
        HttpStatus.NOT_FOUND,
      );
    }

    const orders = await this.orderRepository.find({
      where: { batchId },
      order: { createdAt: 'ASC' },
    });

    const results = orders.map((order) => ({
      order_id: order.orderId,
      courier_partner: order.courierPartner,
      success: order.status !== ShipmentStatus.FAILED,
      status: order.status,
      awb_number: order.awbNumber,
      error: order.lastError,
    }));

    return {
      success: true,
      data: {
        batch_id: batch.id,
        status: batch.status,
        total: batch.totalCount,
        succeeded: batch.successCount,
        failed: batch.failureCount,
        results,
        created_at: batch.createdAt.toISOString(),
        updated_at: batch.updatedAt.toISOString(),
      },
    };
  }

  private async persistBulkFailure(
    payload: BulkOrderJobPayload,
    error: unknown,
  ): Promise<void> {
    const existing = await this.orderRepository.findOne({
      where: { orderId: payload.orderDto.order_id },
    });

    if (existing) {
      existing.status = ShipmentStatus.FAILED;
      existing.lastError = this.serializeError(error);
      existing.batchId = payload.batchId;
      await this.orderRepository.save(existing);
      return;
    }

    await this.orderRepository.save(
      this.orderRepository.create({
        orderId: payload.orderDto.order_id,
        courierPartner: payload.orderDto.courier_partner.toLowerCase(),
        batchId: payload.batchId,
        status: ShipmentStatus.FAILED,
        lastError: this.serializeError(error),
      }),
    );
  }

  private async findOrderOrThrow(
    orderId: string,
    courierPartner: string,
  ): Promise<OrderEntity> {
    const order = await this.orderRepository.findOne({
      where: {
        orderId,
        courierPartner: courierPartner.toLowerCase(),
      },
    });

    if (!order) {
      throw new AppException(
        ErrorCode.ORDER_NOT_FOUND,
        `Order '${orderId}' not found for courier '${courierPartner}'`,
        HttpStatus.NOT_FOUND,
      );
    }

    return order;
  }

  private async appendTrackingHistory(
    orderId: string,
    status: ShipmentStatus,
    description: string,
    rawPayload: Record<string, unknown>,
    location?: string,
  ): Promise<void> {
    await this.trackingRepository.save(
      this.trackingRepository.create({
        orderId,
        status,
        description,
        location: location ?? null,
        rawPayload,
      }),
    );
  }

  private serializeError(error: unknown): Record<string, unknown> {
    if (error instanceof AppException) {
      return {
        code: error.errorCode,
        message: error.message,
        details: error.details,
      };
    }

    if (error instanceof Error) {
      return {
        message: error.message,
        stack: error.stack,
      };
    }

    return { message: String(error) };
  }
}
