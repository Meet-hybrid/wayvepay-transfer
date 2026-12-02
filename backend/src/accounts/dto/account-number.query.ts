import { IsDefined, Matches } from 'class-validator';

export class AccountNumberQuery {
  @IsDefined({ message: 'accountNumber is required' })
  @Matches(/^[0-9]{10}$/, { message: 'accountNumber must be 10 digits' })
  accountNumber: string;
}
