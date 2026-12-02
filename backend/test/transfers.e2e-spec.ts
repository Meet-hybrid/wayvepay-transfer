import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DatabaseService } from '../src/database/database.service.js';
import {
  balanceOf,
  createAccount,
  createTestApp,
  resetDatabase,
  transactionCount,
} from './helpers.js';

describe('Transfers', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let alice: string;
  let bola: string;

  beforeAll(async () => {
    ({ app, db } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(db);
    alice = await createAccount(db, 100_000);
    bola = await createAccount(db, 50_000);
  });

  const transfer = (body: object, idempotencyKey?: string) => {
    const req = request(app.getHttpServer()).post('/transfers');
    if (idempotencyKey) req.set('Idempotency-Key', idempotencyKey);
    return req.send(body);
  };

  describe('a successful transfer', () => {
    it('moves the money and records the transaction', async () => {
      const res = await transfer({
        senderAccountId: alice,
        recipientAccountId: bola,
        amount: 20_000,
      }).expect(201);

      expect(res.body).toEqual({
        success: true,
        reference: expect.stringMatching(/^TRX-[0-9A-Z]{26}$/),
        status: 'SUCCESS',
      });
      expect(await balanceOf(db, alice)).toBe(80_000);
      expect(await balanceOf(db, bola)).toBe(70_000);

      const record = await request(app.getHttpServer())
        .get(`/transfers/${res.body.reference}`)
        .expect(200);
      expect(record.body).toMatchObject({
        reference: res.body.reference,
        senderAccountId: alice,
        recipientAccountId: bola,
        amount: 20_000,
        currency: 'NGN',
        status: 'SUCCESS',
      });
    });

    it('handles kobo without rounding errors', async () => {
      await transfer({
        senderAccountId: alice,
        recipientAccountId: bola,
        amount: 0.1,
      }).expect(201);
      await transfer({
        senderAccountId: alice,
        recipientAccountId: bola,
        amount: 0.2,
      }).expect(201);

      expect(await balanceOf(db, alice)).toBe(99_999.7);
      expect(await balanceOf(db, bola)).toBe(50_000.3);
    });
  });

  describe('is declined', () => {
    it('when the sender has insufficient funds, keeping a failed record', async () => {
      const res = await transfer({
        senderAccountId: alice,
        recipientAccountId: bola,
        amount: 100_000.01,
      }).expect(422);

      expect(res.body).toMatchObject({
        success: false,
        status: 'FAILED',
        error: {
          code: 'INSUFFICIENT_FUNDS',
          message: 'Insufficient account balance',
        },
      });
      expect(await balanceOf(db, alice)).toBe(100_000);
      expect(await balanceOf(db, bola)).toBe(50_000);

      const record = await request(app.getHttpServer())
        .get(`/transfers/${res.body.reference}`)
        .expect(200);
      expect(record.body).toMatchObject({
        status: 'FAILED',
        failureReason: 'INSUFFICIENT_FUNDS',
      });
    });

    it('when the currencies differ', async () => {
      const dollars = await createAccount(db, 1_000, 'USD');

      const res = await transfer({
        senderAccountId: alice,
        recipientAccountId: dollars,
        amount: 10,
      }).expect(422);

      expect(res.body.error.code).toBe('CURRENCY_MISMATCH');
      expect(await balanceOf(db, alice)).toBe(100_000);
    });
  });

  describe('is rejected', () => {
    it.each([
      ['sorts before the real one', '00000000-0000-4000-8000-000000000000'],
      ['sorts after the real one', 'ffffffff-ffff-4fff-bfff-ffffffffffff'],
    ])(
      'when an account does not exist (its id %s)',
      async (_order, missing) => {
        const toMissing = await transfer({
          senderAccountId: alice,
          recipientAccountId: missing,
          amount: 10,
        }).expect(404);
        const fromMissing = await transfer({
          senderAccountId: missing,
          recipientAccountId: bola,
          amount: 10,
        }).expect(404);

        expect(toMissing.body.error).toEqual({
          code: 'ACCOUNT_NOT_FOUND',
          message: 'Recipient account not found',
        });
        expect(fromMissing.body.error).toEqual({
          code: 'ACCOUNT_NOT_FOUND',
          message: 'Sender account not found',
        });
        expect(await balanceOf(db, alice)).toBe(100_000);
        expect(await balanceOf(db, bola)).toBe(50_000);
        expect(await transactionCount(db)).toBe(0);
      },
    );

    it('when the sender and recipient are the same account', async () => {
      const res = await transfer({
        senderAccountId: alice,
        recipientAccountId: alice,
        amount: 10,
      }).expect(400);

      expect(res.body.error.code).toBe('INVALID_REQUEST');
      expect(await balanceOf(db, alice)).toBe(100_000);
    });

    it.each([
      ['senderAccountId is missing', { recipientAccountId: 'b', amount: 10 }],
      ['recipientAccountId is missing', { senderAccountId: 'a', amount: 10 }],
      ['amount is missing', { senderAccountId: 'a', recipientAccountId: 'b' }],
      ['amount is zero', { amount: 0 }],
      ['amount is negative', { amount: -50 }],
      ['amount has more than two decimals', { amount: 1.005 }],
      ['amount is a string', { amount: '100' }],
    ])('when %s', async (_case, overrides) => {
      const body = {
        senderAccountId: alice,
        recipientAccountId: bola,
        amount: 10,
        ...overrides,
      };

      const res = await transfer(body).expect(400);

      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('INVALID_REQUEST');
      expect(await transactionCount(db)).toBe(0);
    });
  });

  describe('when something fails half-way', () => {
    beforeEach(async () => {
      await db.query(`
        CREATE FUNCTION fail_credit() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'simulated failure while crediting'; END $$`);
      await db.query(`
        CREATE TRIGGER fail_credit BEFORE UPDATE ON accounts
        FOR EACH ROW WHEN (NEW.balance > OLD.balance) EXECUTE FUNCTION fail_credit()`);
    });

    afterEach(async () => {
      await db.query('DROP TRIGGER fail_credit ON accounts');
      await db.query('DROP FUNCTION fail_credit()');
    });

    it('rolls back the debit and records nothing', async () => {
      const res = await transfer({
        senderAccountId: alice,
        recipientAccountId: bola,
        amount: 20_000,
      }).expect(500);

      expect(res.body.error.code).toBe('TRANSFER_FAILED');
      expect(await balanceOf(db, alice)).toBe(100_000);
      expect(await balanceOf(db, bola)).toBe(50_000);
      expect(await transactionCount(db)).toBe(0);
    });
  });

  describe('with an Idempotency-Key', () => {
    it('returns the original result for a retry instead of debiting twice', async () => {
      const body = {
        senderAccountId: alice,
        recipientAccountId: bola,
        amount: 20_000,
      };

      const first = await transfer(body, 'retry-1').expect(201);
      const retry = await transfer(body, 'retry-1').expect(200);

      expect(retry.body).toEqual(first.body);
      expect(retry.headers['idempotent-replayed']).toBe('true');
      expect(await balanceOf(db, alice)).toBe(80_000);
      expect(await transactionCount(db)).toBe(1);
    });

    it('debits once when the same request arrives several times at once', async () => {
      const body = {
        senderAccountId: alice,
        recipientAccountId: bola,
        amount: 20_000,
      };

      const responses = await Promise.all(
        Array.from({ length: 5 }, () => transfer(body, 'burst-1')),
      );

      expect(new Set(responses.map((res) => res.body.reference)).size).toBe(1);
      expect(responses.every((res) => res.body.success)).toBe(true);
      expect(await balanceOf(db, alice)).toBe(80_000);
      expect(await transactionCount(db)).toBe(1);
    });

    it('rejects the key when it is reused for a different transfer', async () => {
      await transfer(
        { senderAccountId: alice, recipientAccountId: bola, amount: 20_000 },
        'reused',
      ).expect(201);

      const res = await transfer(
        { senderAccountId: alice, recipientAccountId: bola, amount: 30_000 },
        'reused',
      ).expect(409);

      expect(res.body.error.code).toBe('DUPLICATE_REQUEST');
      expect(await balanceOf(db, alice)).toBe(80_000);
    });

    it('replays a declined transfer as declined, with the same reference', async () => {
      const body = {
        senderAccountId: alice,
        recipientAccountId: bola,
        amount: 500_000,
      };

      const first = await transfer(body, 'too-much').expect(422);
      const retry = await transfer(body, 'too-much').expect(422);

      expect(retry.body.reference).toBe(first.body.reference);
      expect(await transactionCount(db, 'FAILED')).toBe(1);
    });

    it('treats the same key from different senders as different requests', async () => {
      await transfer(
        { senderAccountId: alice, recipientAccountId: bola, amount: 100 },
        'shared',
      ).expect(201);
      await transfer(
        { senderAccountId: bola, recipientAccountId: alice, amount: 100 },
        'shared',
      ).expect(201);

      expect(await transactionCount(db, 'SUCCESS')).toBe(2);
    });

    it('rejects a malformed key', async () => {
      await transfer(
        { senderAccountId: alice, recipientAccountId: bola, amount: 100 },
        'has spaces',
      ).expect(400);
    });
  });

  describe('under concurrent requests', () => {
    it('never lets two transfers spend the same money', async () => {
      const [a, b] = await Promise.all([
        transfer({
          senderAccountId: alice,
          recipientAccountId: bola,
          amount: 80_000,
        }),
        transfer({
          senderAccountId: alice,
          recipientAccountId: bola,
          amount: 70_000,
        }),
      ]);

      expect([a.status, b.status]).toEqual(expect.arrayContaining([201, 422]));
      const remaining = await balanceOf(db, alice);
      expect([20_000, 30_000]).toContain(remaining);
      expect(remaining + (await balanceOf(db, bola))).toBe(150_000);
    });

    it('keeps the total balance intact with transfers in both directions', async () => {
      const requests = Array.from({ length: 40 }, (_, i) =>
        i % 2 === 0
          ? transfer({
              senderAccountId: alice,
              recipientAccountId: bola,
              amount: 1_000,
            })
          : transfer({
              senderAccountId: bola,
              recipientAccountId: alice,
              amount: 500,
            }),
      );

      const responses = await Promise.all(requests);

      expect(responses.every((res) => res.status === 201)).toBe(true);
      expect(await balanceOf(db, alice)).toBe(100_000 - 20 * 1_000 + 20 * 500);
      expect(await balanceOf(db, bola)).toBe(50_000 + 20 * 1_000 - 20 * 500);
    });
  });

  it('returns 404 for an unknown reference', async () => {
    const res = await request(app.getHttpServer())
      .get('/transfers/TRX-UNKNOWN')
      .expect(404);

    expect(res.body.error.code).toBe('TRANSFER_NOT_FOUND');
  });
});
