export default () => ({
  app: {
    port: parseInt(process.env.PORT ?? '3000', 10),
    nodeEnv: process.env.NODE_ENV ?? 'development',
  },
  database: {
    host: process.env.DB_HOST ?? 'localhost',
    port: parseInt(process.env.DB_PORT ?? '5432', 10),
    username: process.env.DB_USERNAME ?? 'courier',
    password: process.env.DB_PASSWORD ?? 'courier',
    name: process.env.DB_NAME ?? 'courier_platform',
  },
  redis: {
    host: process.env.REDIS_HOST ?? 'localhost',
    port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
  },
  retry: {
    maxAttempts: parseInt(process.env.RETRY_MAX_ATTEMPTS ?? '3', 10),
    initialDelayMs: parseInt(process.env.RETRY_INITIAL_DELAY_MS ?? '500', 10),
    maxDelayMs: parseInt(process.env.RETRY_MAX_DELAY_MS ?? '5000', 10),
    timeoutMs: parseInt(process.env.HTTP_TIMEOUT_MS ?? '15000', 10),
  },
  bulk: {
    maxOrders: parseInt(process.env.BULK_MAX_ORDERS ?? '100', 10),
    concurrency: parseInt(process.env.BULK_CONCURRENCY ?? '10', 10),
  },
  urbanebolt: {
    baseUrl:
      process.env.URBANEBOLT_BASE_URL ??
      'https://customer-api-uat.urbanebolt.com',
    authPath: process.env.URBANEBOLT_AUTH_PATH ?? '/api/Auth/GenerateToken',
    createPath: process.env.URBANEBOLT_CREATE_PATH ?? '/api/Shipment/Create',
    trackPath: process.env.URBANEBOLT_TRACK_PATH ?? '/api/Shipment/Track',
    cancelPath: process.env.URBANEBOLT_CANCEL_PATH ?? '/api/Shipment/Cancel',
    email: process.env.URBANEBOLT_EMAIL ?? '',
    password: process.env.URBANEBOLT_PASSWORD ?? '',
    apiKey: process.env.URBANEBOLT_API_KEY ?? '',
  },
  mockCourier: {
    simulatedDelayMs: parseInt(
      process.env.MOCK_COURIER_DELAY_MS ?? '200',
      10,
    ),
    failureRate: parseFloat(process.env.MOCK_COURIER_FAILURE_RATE ?? '0'),
  },
});
