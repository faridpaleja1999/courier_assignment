# Multi-Courier Integration Platform

Production-oriented NestJS backend for a courier-agnostic logistics integration layer. Consumers call **one unified API** and pass a `courier_partner` identifier (`urbanebolt`, `mockcourier`, …). Adding a new courier requires only a new adapter module — no controller, DTO, or service changes.

## Features

- Unified REST API: create, track, cancel, and bulk-create shipments
- Pluggable courier adapters via **Strategy + Registry** pattern
- **UrbaneBolt** UAT integration (configurable endpoints/credentials)
- **MockCourier** bonus adapter to demonstrate plug-in architecture
- PostgreSQL persistence for orders and append-only tracking history
- Async bulk processing with **BullMQ + Redis** (returns `batch_id` immediately)
- Configurable retry/backoff, auth refresh, normalized errors, request IDs

## Tech Stack

- Node.js 20+, NestJS 11, TypeScript
- TypeORM + PostgreSQL
- BullMQ + Redis
- Docker / Docker Compose
- Swagger at `/api/docs`

## Quick Start

### 1. Prerequisites

- Node.js 20+
- Docker Desktop (recommended) or local PostgreSQL + Redis

### 2. Configure environment

```bash
cp .env.example .env
```

Set UrbaneBolt UAT credentials from the assignment / Postman environment:

- API docs: https://documenter.getpostman.com/view/19172174/2sAYHzFhxb
- Short link: https://bit.ly/ease-commerce-assignment

Adjust `URBANEBOLT_*` paths if your UAT collection uses different routes.

### 3. Run with Docker (recommended)

```bash
docker compose up --build
```

API: http://localhost:3000  
Swagger: http://localhost:3000/api/docs

### 4. Run locally

```bash
# Start dependencies
docker compose up postgres redis -d

npm install
npm run start:dev
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/couriers/supported` | List supported courier partners |
| POST | `/api/v1/orders` | Create shipment |
| GET | `/api/v1/orders/:order_id/track` | Track shipment (`?courier_partner=&refresh=`) |
| POST | `/api/v1/orders/:order_id/cancel` | Cancel shipment |
| POST | `/api/v1/orders/bulk` | Bulk create up to 100 orders (async) |
| GET | `/api/v1/orders/bulk/:batch_id` | Poll bulk batch status |

Every mutating request body includes `courier_partner`. Payloads use the **internal normalized schema** (see Swagger).

## Example (MockCourier)

```bash
curl -X POST http://localhost:3000/api/v1/orders \
  -H "Content-Type: application/json" \
  -d '{
    "courier_partner": "mockcourier",
    "order_id": "ORD-2024-001",
    "pickup_address": {
      "name": "Warehouse A",
      "phone": "9876543210",
      "line1": "12 Industrial Area",
      "city": "Bengaluru",
      "state": "Karnataka",
      "pincode": "560001"
    },
    "delivery_address": {
      "name": "Customer One",
      "phone": "9123456780",
      "line1": "45 Residency Road",
      "city": "Bengaluru",
      "state": "Karnataka",
      "pincode": "560025"
    },
    "package": { "weight_kg": 1.2, "description": "Sample package" },
    "payment": { "mode": "PREPAID" }
  }'
```

Import `postman/courier-platform.postman_collection.json` for full examples.

## Bulk Processing Design Choice

`POST /api/v1/orders/bulk` returns **HTTP 202** with a `batch_id` immediately. Orders are enqueued to BullMQ and processed concurrently by workers.

**Why async?** Calling up to 100 courier APIs sequentially would block the HTTP request for minutes and risk timeouts. Async processing keeps the API responsive while workers handle retries and partial failures.

**Trade-offs**

| Approach | Pros | Cons |
|----------|------|------|
| Async batch + polling (chosen) | Fast API response, scalable, per-order retry | Client must poll batch status |
| Synchronous parallel | Simple client UX | Risk of gateway timeout, poor UX at scale |
| Streaming SSE | Live progress | More complex clients, harder with load balancers |

**Idempotency:** `order_id` is unique in the database. Re-submitting the same `order_id` does not create a duplicate shipment.

## Error Response Shape

All errors use the same envelope:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [{ "message": "order_id should not be empty" }],
    "request_id": "uuid",
    "timestamp": "2026-06-09T12:00:00.000Z"
  }
}
```

Courier raw errors are **never** returned to API consumers.

## How to Add a New Courier

1. Create `src/couriers/<partner>/<partner>.adapter.ts` implementing `ICourierAdapter`
2. Map unified requests/responses in a dedicated mapper file
3. Register the adapter provider in `CouriersModule`
4. Register it in `CourierRegistryService.onModuleInit()`
5. Add the partner id to `SUPPORTED_COURIERS` in `courier.constants.ts`
6. Add env config in `configuration.ts` and `.env.example`

**Do not modify:** controllers, unified DTOs, or `OrdersService` business logic.

See `DESIGN.md` for architecture details.

## Testing

```bash
# Unit tests
npm test

# Build
npm run build
```

Use `mockcourier` for local end-to-end flows without UrbaneBolt credentials.

## Assumptions

- UrbaneBolt UAT endpoint paths are configurable via env (defaults mirror common Customer API layout)
- `order_id` is client-supplied and used as the idempotency key
- TypeORM `synchronize: true` is enabled only outside production
- Redis is required for bulk processing; single-order APIs work without enqueueing

## Project Structure

```
src/
  couriers/          # Adapter layer (UrbaneBolt, MockCourier, registry)
  orders/            # Unified API, persistence, bulk queue
  common/            # Errors, filters, retry HTTP client
  config/            # Env-driven configuration
```

## License

UNLICENSED — interview assignment project.
