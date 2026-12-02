import {
  Body,
  Controller,
  Get,
  Headers,
  HttpStatus,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiError } from '../common/api-error.js';
import { CreateTransferDto } from './dto/create-transfer.dto.js';
import { toTransferResponse, TransfersService } from './transfers.service.js';

const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_.:-]{1,100}$/;

@Controller('transfers')
export class TransfersController {
  constructor(private readonly transfers: TransfersService) {}

  @Post()
  async create(
    @Body() dto: CreateTransferDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (
      idempotencyKey !== undefined &&
      !IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey)
    ) {
      throw new ApiError(
        'INVALID_REQUEST',
        'Idempotency-Key must be 1 to 100 letters, digits, dashes, underscores, dots or colons',
        HttpStatus.BAD_REQUEST,
      );
    }

    const { transaction, replayed } = await this.transfers.transfer(
      dto,
      idempotencyKey,
    );
    response.status(replayed ? HttpStatus.OK : HttpStatus.CREATED);
    if (replayed) {
      response.setHeader('Idempotent-Replayed', 'true');
    }
    return {
      success: true,
      reference: transaction.reference,
      status: transaction.status,
    };
  }

  @Get(':reference')
  async findOne(@Param('reference') reference: string) {
    return toTransferResponse(await this.transfers.findByReference(reference));
  }
}
