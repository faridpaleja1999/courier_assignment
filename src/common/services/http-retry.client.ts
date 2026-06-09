import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosError, AxiosRequestConfig } from 'axios';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AppException } from '../exceptions/app.exception';
import { ErrorCode } from '../enums/error-code.enum';
import { HttpStatus } from '@nestjs/common';

export interface RetryContext {
  orderId?: string;
  courierPartner?: string;
  requestId: string;
  operation: string;
}

@Injectable()
export class HttpRetryClient {
  private readonly logger = new Logger(HttpRetryClient.name);

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  async request<T>(
    config: AxiosRequestConfig,
    context: RetryContext,
    reauth?: () => Promise<void>,
  ): Promise<T> {
    const maxAttempts = this.configService.get<number>('retry.maxAttempts', 3);
    const initialDelayMs = this.configService.get<number>(
      'retry.initialDelayMs',
      500,
    );
    const maxDelayMs = this.configService.get<number>('retry.maxDelayMs', 5000);
    const timeoutMs = this.configService.get<number>('retry.timeoutMs', 15000);

    let authRetried = false;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await firstValueFrom(
          this.httpService.request<T>({
            timeout: timeoutMs,
            ...config,
          }),
        );
        return response.data;
      } catch (error) {
        lastError = error;
        const axiosError = error as AxiosError;

        if (
          axiosError.response?.status === 401 &&
          reauth &&
          !authRetried
        ) {
          authRetried = true;
          this.logger.warn(
            `[${context.requestId}] ${context.operation} auth failed for ${context.courierPartner}, re-authenticating`,
          );
          await reauth();
          continue;
        }

        const status = axiosError.response?.status;
        const isRetryable =
          !status ||
          status >= 500 ||
          axiosError.code === 'ECONNABORTED' ||
          axiosError.code === 'ETIMEDOUT';

        this.logger.error(
          `[${context.requestId}] ${context.operation} failed (attempt ${attempt}/${maxAttempts}) order=${context.orderId ?? 'n/a'} courier=${context.courierPartner ?? 'n/a'} type=${axiosError.code ?? status ?? 'unknown'}`,
          axiosError.stack,
        );

        if (!isRetryable || attempt === maxAttempts) {
          throw this.mapAxiosError(axiosError, context);
        }

        const delay = Math.min(
          initialDelayMs * Math.pow(2, attempt - 1),
          maxDelayMs,
        );
        await this.sleep(delay);
      }
    }

    throw this.mapAxiosError(lastError as AxiosError, context);
  }

  private mapAxiosError(
    error: AxiosError,
    context: RetryContext,
  ): AppException {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return new AppException(
        ErrorCode.COURIER_TIMEOUT,
        `Courier request timed out during ${context.operation}`,
        HttpStatus.BAD_GATEWAY,
      );
    }

    const status = error.response?.status;
    if (status === 401 || status === 403) {
      return new AppException(
        ErrorCode.COURIER_AUTH_ERROR,
        `Courier authentication failed during ${context.operation}`,
        HttpStatus.BAD_GATEWAY,
      );
    }

    if (status && status >= 400 && status < 500) {
      return new AppException(
        ErrorCode.COURIER_CLIENT_ERROR,
        `Courier rejected the ${context.operation} request`,
        HttpStatus.BAD_GATEWAY,
      );
    }

    return new AppException(
      ErrorCode.COURIER_SERVER_ERROR,
      `Courier service unavailable during ${context.operation}`,
      HttpStatus.BAD_GATEWAY,
    );
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
