# Design Document — Multi-Courier Integration Platform

## 1. Architecture Overview

The system is a **courier integration gateway**. Internal consumers (OMS, frontend, WMS) interact with a single REST surface. The gateway translates normalized requests into courier-specific API calls and persists audit data.

```
┌─────────────┐     Unified REST API      ┌──────────────────────┐
│ OMS / Web   │ ──────────────────────────► │ OrdersController     │
└─────────────┘                             │ OrdersService        │
                                            └──────────┬───────────┘
                                                       │
                                            ┌──────────▼───────────┐
                                            │ CourierRegistry      │
                                            └──────────┬───────────┘
                         ┌─────────────────────────────┼─────────────────────────────┐
                         ▼                             ▼                             ▼
                 UrbaneBoltAdapter            MockCourierAdapter              FutureAdapter
                         │                             │
                         ▼                             ▼
                 UrbaneBolt UAT API              In-memory mock
```

## 2. Design Pattern: Strategy + Registry

**Why Strategy?** Each courier has different authentication, payloads, status codes, and tracking formats. Encapsulating that variance behind `ICourierAdapter` keeps the core domain courier-agnostic.

**Why Registry?** At runtime, `OrdersService` resolves the adapter by `courier_partner` string. New couriers register themselves at module init without changing callers.

```typescript
interface ICourierAdapter {
  readonly partnerId: string;
  createShipment(...): Promise<CreateShipmentResult>;
  trackShipment(...): Promise<TrackShipmentResult>;
  cancelShipment(...): Promise<CancelShipmentResult>;
}
```

This satisfies the assignment constraint: adding Delhivery tomorrow means adding `DelhiveryAdapter` + registration — not editing controllers, DTOs, or order business logic.

## 3. Database Schema

### `orders`

| Column | Type | Purpose |
|--------|------|---------|
| id | UUID PK | Internal order ID |
| order_id | VARCHAR UNIQUE | Client idempotency key |
| courier_partner | VARCHAR | e.g. `urbanebolt` |
| courier_order_id | VARCHAR | Partner shipment ID |
| awb_number | VARCHAR | Tracking / AWB number |
| status | ENUM | Normalized shipment status |
| request_payload | JSONB | Payload sent to courier |
| response_payload | JSONB | Raw partner response |
| last_error | JSONB | Failure details for reconciliation |
| batch_id | UUID nullable | Bulk batch reference |
| created_at / updated_at | TIMESTAMP | Audit timestamps |

### `tracking_history` (append-only)

| Column | Type | Purpose |
|--------|------|---------|
| id | UUID PK | Event ID |
| order_id | UUID FK | Parent order |
| status | ENUM | Normalized status at event time |
| description | TEXT | Human-readable event |
| location | VARCHAR | Optional location |
| raw_payload | JSONB | Full courier tracking payload |
| recorded_at | TIMESTAMP | Event timestamp |

### `bulk_batches`

| Column | Type | Purpose |
|--------|------|---------|
| id | UUID PK | batch_id returned to client |
| status | ENUM | PENDING → PROCESSING → COMPLETED/PARTIAL/FAILED |
| total_count | INT | Orders submitted |
| success_count / failure_count | INT | Aggregates |
| created_at / updated_at | TIMESTAMP | Audit |

## 4. Bulk Processing Flow

1. Client POSTs up to 100 orders
2. API validates, creates `bulk_batches` row, enqueues one BullMQ job per order
3. API returns `202 Accepted` + `batch_id`
4. Workers process jobs concurrently (configurable concurrency)
5. Client polls `GET /orders/bulk/:batch_id` for per-order success/failure

**Idempotency:** unique index on `orders.order_id`. Duplicate submissions increment batch success without re-calling the courier.

## 5. Error Handling Layers

| Layer | Behavior |
|-------|----------|
| Validation (class-validator) | HTTP 400, field-level `VALIDATION_ERROR` |
| Unknown courier | HTTP 400 + supported courier list |
| Courier 4xx | Mapped to `COURIER_CLIENT_ERROR`, no raw partner body exposed |
| Courier 5xx / timeout | Retry with exponential backoff, then `COURIER_SERVER_ERROR` / `COURIER_TIMEOUT` |
| Auth failure (401) | Re-authenticate once, retry request |
| Unhandled | HTTP 500 `INTERNAL_ERROR` |

All layers log: `order_id`, `courier_partner`, `request_id`, error type, stack trace.

## 6. Configuration

All integration settings are env-driven (`configuration.ts`):

- Database, Redis, retry counts, timeouts
- UrbaneBolt base URL, auth/create/track/cancel paths, credentials
- Bulk limits and worker concurrency

Nothing is hardcoded for production use.

## 7. Trade-offs & Assumptions

| Decision | Rationale | Trade-off |
|----------|-----------|-----------|
| Async bulk + polling | Keeps HTTP responsive at 100 orders | Clients must poll |
| JSONB audit payloads | Full debugging without schema migrations | Larger storage |
| TypeORM synchronize (non-prod) | Faster local setup | Production should use migrations |
| Normalized status enum | Stable consumer contract | Mapping logic per courier |
| Configurable UrbaneBolt paths | UAT docs may differ by tenant | Requires correct env setup |

## 8. Extension Guide (New Courier Checklist)

1. Implement `ICourierAdapter`
2. Add mapper for partner ↔ normalized models
3. Register in `CouriersModule` + `CourierRegistryService`
4. Add config block + `.env.example` entries
5. Add partner to `SUPPORTED_COURIERS`
6. Add Postman examples

No changes required to unified DTOs, controllers, or `OrdersService`.

## 9. Bonus: MockCourier

`MockCourierAdapter` simulates create/track/cancel in memory with configurable latency and failure rate. It proves the registry and unified API work without external dependencies — the same code path used for UrbaneBolt.
