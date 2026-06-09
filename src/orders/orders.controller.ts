import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../common/exceptions/app.exception';
import { ErrorCode } from '../common/enums/error-code.enum';
import { SUPPORTED_COURIERS } from '../common/constants/courier.constants';
import {
  BulkCreateOrdersDto,
  CancelOrderDto,
  CreateOrderDto,
  TrackOrderQueryDto,
} from './dto/order.dto';
import { BulkOrdersProducer } from './bulk-orders.processor';
import { OrdersService } from './orders.service';

@ApiTags('orders')
@Controller('api/v1/orders')
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly bulkOrdersProducer: BulkOrdersProducer,
    private readonly configService: ConfigService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a shipment with the selected courier partner' })
  @ApiResponse({ status: 201, description: 'Order created successfully' })
  async createOrder(@Body() dto: CreateOrderDto, @Req() req: Request) {
    const requestId = req.headers['x-request-id'] as string;
    return this.ordersService.createOrder(dto, requestId);
  }

  @Get('bulk/:batch_id')
  @ApiOperation({ summary: 'Get bulk batch processing status and per-order results' })
  async getBulkStatus(@Param('batch_id') batchId: string) {
    return this.ordersService.getBulkBatchStatus(batchId);
  }

  @Get(':order_id/track')
  @ApiOperation({ summary: 'Track shipment status and history' })
  async trackOrder(
    @Param('order_id') orderId: string,
    @Query() query: TrackOrderQueryDto,
    @Req() req: Request,
  ) {
    const requestId = req.headers['x-request-id'] as string;
    return this.ordersService.trackOrder(
      orderId,
      query.courier_partner,
      query.refresh === true,
      requestId,
    );
  }

  @Post('bulk')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Create up to 100 orders asynchronously',
    description:
      'Returns a batch_id immediately. Poll GET /api/v1/orders/bulk/:batch_id for per-order results.',
  })
  async createBulkOrders(
    @Body() dto: BulkCreateOrdersDto,
    @Req() req: Request,
  ) {
    const maxOrders = this.configService.get<number>('bulk.maxOrders', 100);
    if (dto.orders.length === 0) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'At least one order is required',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (dto.orders.length > maxOrders) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        `Bulk request exceeds maximum of ${maxOrders} orders`,
        HttpStatus.BAD_REQUEST,
      );
    }

    for (const order of dto.orders) {
      if (!SUPPORTED_COURIERS.includes(order.courier_partner as never)) {
        throw new AppException(
          ErrorCode.UNKNOWN_COURIER,
          `Unknown courier partner '${order.courier_partner}'. Supported couriers: ${SUPPORTED_COURIERS.join(', ')}`,
          HttpStatus.BAD_REQUEST,
          { supported_couriers: SUPPORTED_COURIERS },
        );
      }
    }

    const requestId = req.headers['x-request-id'] as string;
    const { batch } = await this.ordersService.createBulkBatch(dto, requestId);
    await this.bulkOrdersProducer.enqueueOrders(
      batch.id,
      dto.orders,
      requestId,
    );

    return {
      success: true,
      data: {
        batch_id: batch.id,
        status: batch.status,
        total: batch.totalCount,
        message:
          'Batch accepted for asynchronous processing. Poll the batch status endpoint for results.',
      },
    };
  }

  @Post(':order_id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a shipment' })
  async cancelOrder(
    @Param('order_id') orderId: string,
    @Body() dto: CancelOrderDto,
    @Req() req: Request,
  ) {
    const requestId = req.headers['x-request-id'] as string;
    return this.ordersService.cancelOrder(orderId, dto, requestId);
  }
}
