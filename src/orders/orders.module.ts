import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { CouriersModule } from '../couriers/couriers.module';
import { BulkBatchEntity } from './entities/bulk-batch.entity';
import { OrderEntity } from './entities/order.entity';
import { TrackingHistoryEntity } from './entities/tracking-history.entity';
import {
  BULK_ORDERS_QUEUE,
  BulkOrdersProcessor,
  BulkOrdersProducer,
} from './bulk-orders.processor';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      OrderEntity,
      TrackingHistoryEntity,
      BulkBatchEntity,
    ]),
    BullModule.registerQueue({
      name: BULK_ORDERS_QUEUE,
    }),
    CouriersModule,
  ],
  controllers: [OrdersController],
  providers: [OrdersService, BulkOrdersProducer, BulkOrdersProcessor],
})
export class OrdersModule {}
