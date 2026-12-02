import { IsDefined, IsNumber, IsPositive, IsUUID, Max } from 'class-validator';

export const MAX_TRANSFER_AMOUNT = 1_000_000_000;

export class CreateTransferDto {
  @IsDefined({ message: 'senderAccountId is required' })
  @IsUUID('4', { message: 'senderAccountId must be a valid account id' })
  senderAccountId: string;

  @IsDefined({ message: 'recipientAccountId is required' })
  @IsUUID('4', { message: 'recipientAccountId must be a valid account id' })
  recipientAccountId: string;

  @IsDefined({ message: 'amount is required' })
  @IsNumber(
    { maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false },
    { message: 'amount must be a number with at most 2 decimal places' },
  )
  @IsPositive({ message: 'amount must be greater than zero' })
  @Max(MAX_TRANSFER_AMOUNT, {
    message: `amount must not exceed ${MAX_TRANSFER_AMOUNT}`,
  })
  amount: number;
}
