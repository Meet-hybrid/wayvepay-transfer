import { HttpException, HttpStatus } from '@nestjs/common';

export type ErrorCode =
  | 'INVALID_REQUEST'
  | 'ACCOUNT_NOT_FOUND'
  | 'INSUFFICIENT_FUNDS'
  | 'CURRENCY_MISMATCH'
  | 'DUPLICATE_REQUEST'
  | 'TRANSFER_FAILED'
  | 'TRANSFER_NOT_FOUND'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR';

export class ApiError extends HttpException {
  constructor(
    readonly code: ErrorCode,
    message: string,
    status: HttpStatus,
    readonly details?: unknown,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message, status);
  }
}
