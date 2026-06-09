import { HttpStatus, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { AppException } from '../../common/exceptions/app.exception';
import { ErrorCode } from '../../common/enums/error-code.enum';
import {
  COURIER_PARTNERS,
  SUPPORTED_COURIERS,
} from '../../common/constants/courier.constants';
import { ICourierAdapter } from '../interfaces/courier-adapter.interface';
import { UrbaneBoltAdapter } from '../urbanebolt/urbanebolt.adapter';
import { MockCourierAdapter } from '../mock/mock-courier.adapter';

@Injectable()
export class CourierRegistryService implements OnModuleInit {
  private readonly logger = new Logger(CourierRegistryService.name);
  private readonly adapters = new Map<string, ICourierAdapter>();

  constructor(private readonly moduleRef: ModuleRef) {}

  onModuleInit(): void {
    this.registerAdapter(this.moduleRef.get(UrbaneBoltAdapter, { strict: false }));
    this.registerAdapter(
      this.moduleRef.get(MockCourierAdapter, { strict: false }),
    );
    this.logger.log(
      `Registered couriers: ${Array.from(this.adapters.keys()).join(', ')}`,
    );
  }

  registerAdapter(adapter: ICourierAdapter): void {
    this.adapters.set(adapter.partnerId.toLowerCase(), adapter);
  }

  resolve(partnerId: string): ICourierAdapter {
    const adapter = this.adapters.get(partnerId.toLowerCase());
    if (!adapter) {
      throw new AppException(
        ErrorCode.UNKNOWN_COURIER,
        `Unknown courier partner '${partnerId}'. Supported couriers: ${SUPPORTED_COURIERS.join(', ')}`,
        HttpStatus.BAD_REQUEST,
        { supported_couriers: SUPPORTED_COURIERS },
      );
    }
    return adapter;
  }

  listSupported(): string[] {
    return [...SUPPORTED_COURIERS];
  }

  isSupported(partnerId: string): boolean {
    return (
      partnerId.toLowerCase() === COURIER_PARTNERS.URBANEBOLT ||
      partnerId.toLowerCase() === COURIER_PARTNERS.MOCK
    );
  }
}
