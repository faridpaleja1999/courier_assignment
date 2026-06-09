export const COURIER_PARTNERS = {
  URBANEBOLT: 'urbanebolt',
  MOCK: 'mockcourier',
} as const;

export type CourierPartnerId =
  (typeof COURIER_PARTNERS)[keyof typeof COURIER_PARTNERS];

export const SUPPORTED_COURIERS: CourierPartnerId[] = [
  COURIER_PARTNERS.URBANEBOLT,
  COURIER_PARTNERS.MOCK,
];
