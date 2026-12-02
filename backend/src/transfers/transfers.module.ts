import { Module } from '@nestjs/common';
import { TransfersController } from './transfers.controller.js';
import { TransfersRepository } from './transfers.repository.js';
import { TransfersService } from './transfers.service.js';

@Module({
  controllers: [TransfersController],
  providers: [TransfersService, TransfersRepository],
  exports: [TransfersRepository],
})
export class TransfersModule {}
