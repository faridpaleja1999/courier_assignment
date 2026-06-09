import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CourierRegistryService } from '../couriers/registry/courier-registry.service';

@ApiTags('couriers')
@Controller('api/v1/couriers')
export class CouriersController {
  constructor(private readonly courierRegistry: CourierRegistryService) {}

  @Get('supported')
  @ApiOperation({ summary: 'List supported courier partners' })
  listSupported() {
    return {
      success: true,
      data: {
        supported_couriers: this.courierRegistry.listSupported(),
      },
    };
  }
}
