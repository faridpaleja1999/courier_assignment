import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AppException } from '../exceptions/app.exception';
import { ErrorCode } from '../enums/error-code.enum';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const requestId = (request.headers['x-request-id'] as string) ?? 'unknown';

    if (exception instanceof AppException) {
      this.logger.error(
        `[${requestId}] ${exception.errorCode}: ${exception.message}`,
        exception.stack,
      );
      response.status(exception.getStatus()).json({
        success: false,
        error: {
          code: exception.errorCode,
          message: exception.message,
          details: exception.details,
          request_id: requestId,
          timestamp: new Date().toISOString(),
        },
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exceptionResponse = exception.getResponse();
      const details =
        typeof exceptionResponse === 'object'
          ? (exceptionResponse as Record<string, unknown>)
          : { message: exceptionResponse };

      const message =
        typeof details.message === 'string'
          ? details.message
          : Array.isArray(details.message)
            ? 'Validation failed'
            : exception.message;

      const fieldErrors = Array.isArray(details.message)
        ? details.message.map((item: string) => ({ message: item }))
        : undefined;

      if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
        this.logger.error(
          `[${requestId}] HTTP ${status}: ${message}`,
          exception.stack,
        );
      }

      response.status(status).json({
        success: false,
        error: {
          code:
            status === HttpStatus.BAD_REQUEST
              ? ErrorCode.VALIDATION_ERROR
              : ErrorCode.INTERNAL_ERROR,
          message,
          details: fieldErrors ?? details,
          request_id: requestId,
          timestamp: new Date().toISOString(),
        },
      });
      return;
    }

    this.logger.error(
      `[${requestId}] Unhandled error`,
      exception instanceof Error ? exception.stack : String(exception),
    );

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      success: false,
      error: {
        code: ErrorCode.INTERNAL_ERROR,
        message: 'An unexpected error occurred',
        request_id: requestId,
        timestamp: new Date().toISOString(),
      },
    });
  }
}
