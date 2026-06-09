import { InjectQueue } from '@nestjs/bullmq';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, Queue } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BulkOrderJobPayload,
  OrdersService,
} from './orders.service';

export const BULK_ORDERS_QUEUE = 'bulk-orders';

@Injectable()
export class BulkOrdersProducer {
  constructor(
    @InjectQueue(BULK_ORDERS_QUEUE) private readonly bulkQueue: Queue,
    private readonly configService: ConfigService,
  ) {}

  async enqueueOrders(
    batchId: string,
    orders: BulkOrderJobPayload['orderDto'][],
    requestId: string,
  ): Promise<void> {
    await this.bulkQueue.addBulk(
      orders.map((orderDto) => ({
        name: 'process-order',
        data: {
          batchId,
          orderDto,
          requestId,
        } satisfies BulkOrderJobPayload,
        opts: {
          attempts: 1,
          removeOnComplete: true,
          removeOnFail: false,
        },
      })),
    );
  }
}

@Processor(BULK_ORDERS_QUEUE, { concurrency: 10 })
export class BulkOrdersProcessor extends WorkerHost {
  private readonly logger = new Logger(BulkOrdersProcessor.name);

  constructor(private readonly ordersService: OrdersService) {
    super();
  }

  async process(job: Job<BulkOrderJobPayload>): Promise<void> {
    this.logger.debug(
      `Processing bulk order ${job.data.orderDto.order_id} in batch ${job.data.batchId}`,
    );
    await this.ordersService.processBulkOrder(job.data);
  }
}
