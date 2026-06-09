import { CreateShipmentRequest } from '../interfaces/courier.types';

export function mapCreateOrderToUrbaneBolt(
  request: CreateShipmentRequest,
): Record<string, unknown> {
  return {
    customerOrderNumber: request.orderId,
    referenceNumber: request.reference ?? request.orderId,
    pickupAddress: {
      name: request.pickupAddress.name,
      contactPhone: request.pickupAddress.phone,
      email: request.pickupAddress.email,
      addressLine1: request.pickupAddress.line1,
      addressLine2: request.pickupAddress.line2,
      city: request.pickupAddress.city,
      state: request.pickupAddress.state,
      postalCode: request.pickupAddress.pincode,
      countryCode: request.pickupAddress.country,
    },
    deliveryAddress: {
      name: request.deliveryAddress.name,
      contactPhone: request.deliveryAddress.phone,
      email: request.deliveryAddress.email,
      addressLine1: request.deliveryAddress.line1,
      addressLine2: request.deliveryAddress.line2,
      city: request.deliveryAddress.city,
      state: request.deliveryAddress.state,
      postalCode: request.deliveryAddress.pincode,
      countryCode: request.deliveryAddress.country,
    },
    packageDetails: {
      weight: request.package.weightKg,
      length: request.package.lengthCm,
      width: request.package.widthCm,
      height: request.package.heightCm,
      description: request.package.description,
      quantity: request.package.quantity,
      declaredValue: request.package.value,
    },
    paymentType: request.payment.mode,
    codAmount: request.payment.codAmount ?? 0,
    isCOD: request.payment.mode === 'COD' ? 1 : 0,
  };
}
