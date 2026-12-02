import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { AccountsService } from './accounts.service.js';
import { AccountNumberQuery } from './dto/account-number.query.js';
import { PaginationQuery } from './dto/pagination.query.js';

@Controller('accounts')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get()
  list() {
    return this.accounts.list();
  }

  @Get('lookup')
  lookup(@Query() query: AccountNumberQuery) {
    return this.accounts.lookup(query.accountNumber);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.accounts.get(id);
  }

  @Get(':id/balance')
  balance(@Param('id', ParseUUIDPipe) id: string) {
    return this.accounts.balance(id);
  }

  @Get(':id/transactions')
  history(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PaginationQuery,
  ) {
    return this.accounts.history(id, query.page, query.limit);
  }
}
