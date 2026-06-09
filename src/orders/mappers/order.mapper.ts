import { CreateOrderDto } from '../dto/order.dto';
import { CreateShipmentRequest } from '../../couriers/interfaces/courier.types';

export function toCreateShipmentRequest(
  dto: CreateOrderDto,
): CreateShipmentRequest {
  return {
    orderId: dto.order_id,
    pickupAddress: {
      name: dto.pickup_address.name,
      phone: dto.pickup_address.phone,
      email: dto.pickup_address.email,
      line1: dto.pickup_address.line1,
      line2: dto.pickup_address.line2,
      city: dto.pickup_address.city,
      state: dto.pickup_address.state,
      pincode: dto.pickup_address.pincode,
      country: dto.pickup_address.country ?? 'IN',
    },
    deliveryAddress: {
      name: dto.delivery_address.name,
      phone: dto.delivery_address.phone,
      email: dto.delivery_address.email,
      line1: dto.delivery_address.line1,
      line2: dto.delivery_address.line2,
      city: dto.delivery_address.city,
      state: dto.delivery_address.state,
      pincode: dto.delivery_address.pincode,
      country: dto.delivery_address.country ?? 'IN',
    },
    package: {
      weightKg: dto.package.weight_kg,
      lengthCm: dto.package.length_cm,
      widthCm: dto.package.width_cm,
      heightCm: dto.package.height_cm,
      description: dto.package.description,
      quantity: dto.package.quantity ?? 1,
      value: dto.package.value,
    },
    payment: {
      mode: dto.payment.mode,
      codAmount: dto.payment.cod_amount,
    },
    reference: dto.reference,
  };
}

export function mapOrderToResponse(order: {
  id: string;
  orderId: string;
  courierPartner: string;
  courierOrderId: string | null;
  awbNumber: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    success: true,
    data: {
      internal_id: order.id,
      order_id: order.orderId,
      courier_partner: order.courierPartner,
      courier_order_id: order.courierOrderId,
      awb_number: order.awbNumber,
      status: order.status,
      created_at: order.createdAt.toISOString(),
      updated_at: order.updatedAt.toISOString(),
    },
  };
}
