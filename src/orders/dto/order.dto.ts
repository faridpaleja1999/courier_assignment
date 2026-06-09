import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SUPPORTED_COURIERS } from '../../common/constants/courier.constants';

export enum PaymentMode {
  PREPAID = 'PREPAID',
  COD = 'COD',
}

export class AddressDto {
  @ApiProperty({ example: 'John Doe' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: '9876543210' })
  @IsString()
  @IsNotEmpty()
  phone!: string;

  @ApiPropertyOptional({ example: 'john@example.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ example: '123 MG Road' })
  @IsString()
  @IsNotEmpty()
  line1!: string;

  @ApiPropertyOptional({ example: 'Near Metro' })
  @IsOptional()
  @IsString()
  line2?: string;

  @ApiProperty({ example: 'Bengaluru' })
  @IsString()
  @IsNotEmpty()
  city!: string;

  @ApiProperty({ example: 'Karnataka' })
  @IsString()
  @IsNotEmpty()
  state!: string;

  @ApiProperty({ example: '560001' })
  @IsString()
  @IsNotEmpty()
  pincode!: string;

  @ApiPropertyOptional({ example: 'IN', default: 'IN' })
  @IsOptional()
  @IsString()
  country?: string = 'IN';
}

export class PackageDto {
  @ApiProperty({ example: 1.5 })
  @IsNumber()
  @Min(0.01)
  weight_kg!: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  length_cm?: number;

  @ApiPropertyOptional({ example: 15 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  width_cm?: number;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  height_cm?: number;

  @ApiPropertyOptional({ example: 'Electronics' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  quantity?: number = 1;

  @ApiPropertyOptional({ example: 999.99 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  value?: number;
}

export class PaymentDto {
  @ApiProperty({ enum: PaymentMode, example: PaymentMode.PREPAID })
  @IsEnum(PaymentMode)
  mode!: PaymentMode;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  cod_amount?: number;
}

export class CreateOrderDto {
  @ApiProperty({
    example: 'urbanebolt',
    enum: SUPPORTED_COURIERS,
  })
  @IsString()
  @IsNotEmpty()
  courier_partner!: string;

  @ApiProperty({
    example: 'ORD-2024-001',
    description: 'Client-provided unique order identifier (idempotency key)',
  })
  @IsString()
  @IsNotEmpty()
  order_id!: string;

  @ApiProperty({ type: AddressDto })
  @ValidateNested()
  @Type(() => AddressDto)
  pickup_address!: AddressDto;

  @ApiProperty({ type: AddressDto })
  @ValidateNested()
  @Type(() => AddressDto)
  delivery_address!: AddressDto;

  @ApiProperty({ type: PackageDto })
  @ValidateNested()
  @Type(() => PackageDto)
  package!: PackageDto;

  @ApiProperty({ type: PaymentDto })
  @ValidateNested()
  @Type(() => PaymentDto)
  payment!: PaymentDto;

  @ApiPropertyOptional({ example: 'Customer reference note' })
  @IsOptional()
  @IsString()
  reference?: string;
}

export class BulkCreateOrdersDto {
  @ApiProperty({ type: [CreateOrderDto], maxItems: 100 })
  @ValidateNested({ each: true })
  @Type(() => CreateOrderDto)
  orders!: CreateOrderDto[];
}

export class CancelOrderDto {
  @ApiProperty({
    example: 'urbanebolt',
    enum: SUPPORTED_COURIERS,
  })
  @IsString()
  @IsNotEmpty()
  courier_partner!: string;

  @ApiPropertyOptional({ example: 'Customer requested cancellation' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class TrackOrderQueryDto {
  @ApiProperty({
    example: 'urbanebolt',
    enum: SUPPORTED_COURIERS,
  })
  @IsString()
  @IsNotEmpty()
  courier_partner!: string;

  @ApiPropertyOptional({
    example: true,
    description: 'Refresh status from courier partner before responding',
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  refresh?: boolean;
}
