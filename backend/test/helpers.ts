import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomInt } from 'node:crypto';
import { AppModule } from '../src/app.module.js';
import { DatabaseService } from '../src/database/database.service.js';
import { setupApp } from '../src/setup-app.js';

export async function createTestApp(): Promise<{
  app: INestApplication;
  db: DatabaseService;
}> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  setupApp(app);
  await app.init();
  return { app, db: app.get(DatabaseService) };
}

export async function resetDatabase(db: DatabaseService): Promise<void> {
  await db.query('TRUNCATE transactions, accounts, users');
}

export async function createAccount(
  db: DatabaseService,
  nairaBalance: number,
  currency = 'NGN',
): Promise<string> {
  const [user] = await db.query<{ id: string }>(
    'INSERT INTO users (name, email) VALUES ($1, $2) RETURNING id',
    ['Test Customer', `customer-${randomInt(1e9)}@example.com`],
  );
  const [account] = await db.query<{ id: string }>(
    `INSERT INTO accounts (user_id, account_number, balance, currency)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      user.id,
      String(randomInt(10 ** 9, 10 ** 10)),
      nairaBalance * 100,
      currency,
    ],
  );
  return account.id;
}

export async function balanceOf(
  db: DatabaseService,
  accountId: string,
): Promise<number> {
  const [row] = await db.query<{ balance: number }>(
    'SELECT balance FROM accounts WHERE id = $1',
    [accountId],
  );
  return row.balance / 100;
}

export async function transactionCount(
  db: DatabaseService,
  status?: 'SUCCESS' | 'FAILED',
): Promise<number> {
  const [row] = await db.query<{ count: number }>(
    'SELECT count(*)::int AS count FROM transactions WHERE $1::text IS NULL OR status = $1',
    [status ?? null],
  );
  return row.count;
}
