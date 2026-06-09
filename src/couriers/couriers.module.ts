import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { HttpRetryClient } from '../common/services/http-retry.client';
import { CouriersController } from './couriers.controller';
import { CourierRegistryService } from './registry/courier-registry.service';
import { UrbaneBoltAdapter } from './urbanebolt/urbanebolt.adapter';
import { MockCourierAdapter } from './mock/mock-courier.adapter';

@Module({
  imports: [HttpModule.register({})],
  controllers: [CouriersController],
  providers: [
    HttpRetryClient,
    CourierRegistryService,
    UrbaneBoltAdapter,
    MockCourierAdapter,
  ],
  exports: [CourierRegistryService, HttpRetryClient],
})
export class CouriersModule {}
