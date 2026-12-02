import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DatabaseService } from '../src/database/database.service.js';
import { createAccount, createTestApp, resetDatabase } from './helpers.js';

describe('Accounts', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let alice: string;
  let bola: string;
  let chidi: string;

  const api = () => request(app.getHttpServer());
  const send = (
    senderAccountId: string,
    recipientAccountId: string,
    amount: number,
  ) =>
    api()
      .post('/transfers')
      .send({ senderAccountId, recipientAccountId, amount });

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
    chidi = await createAccount(db, 10);
  });

  it('lists accounts without balances', async () => {
    const res = await api().get('/accounts').expect(200);

    expect(res.body).toHaveLength(3);
    expect(res.body[0]).toEqual({
      id: expect.any(String),
      accountNumber: expect.stringMatching(/^\d{10}$/),
      accountName: 'Test Customer',
      currency: 'NGN',
    });
  });

  it('returns an account with its balance', async () => {
    const res = await api().get(`/accounts/${alice}`).expect(200);

    expect(res.body).toMatchObject({
      id: alice,
      balance: 100_000,
      currency: 'NGN',
      accountName: 'Test Customer',
    });
    await api()
      .get(`/accounts/${alice}/balance`)
      .expect(200, { accountId: alice, balance: 100_000, currency: 'NGN' });
  });

  it('answers 404 for an unknown account and 400 for a malformed id', async () => {
    const missing = await api()
      .get('/accounts/00000000-0000-4000-8000-000000000000')
      .expect(404);
    const malformed = await api()
      .get('/accounts/not-an-id/balance')
      .expect(400);

    expect(missing.body.error.code).toBe('ACCOUNT_NOT_FOUND');
    expect(malformed.body.error.code).toBe('INVALID_REQUEST');
  });

  describe('lookup by account number', () => {
    it('finds the account and its holder', async () => {
      const { body: account } = await api().get(`/accounts/${bola}`);

      const res = await api()
        .get(`/accounts/lookup?accountNumber=${account.accountNumber}`)
        .expect(200);

      expect(res.body).toEqual({
        id: bola,
        accountNumber: account.accountNumber,
        accountName: 'Test Customer',
        currency: 'NGN',
      });
    });

    it('rejects a malformed number and reports an unknown one', async () => {
      await api().get('/accounts/lookup?accountNumber=123').expect(400);
      const res = await api()
        .get('/accounts/lookup?accountNumber=0000000000')
        .expect(404);

      expect(res.body.error.code).toBe('ACCOUNT_NOT_FOUND');
    });
  });

  describe('transaction history', () => {
    it('shows debits and credits from the account’s point of view, newest first', async () => {
      await send(alice, bola, 1_000).expect(201);
      await send(bola, alice, 250).expect(201);

      const res = await api()
        .get(`/accounts/${alice}/transactions`)
        .expect(200);

      expect(
        res.body.data.map((row: { direction: string; amount: number }) => [
          row.direction,
          row.amount,
        ]),
      ).toEqual([
        ['CREDIT', 250],
        ['DEBIT', 1_000],
      ]);
      expect(res.body.data[0].counterparty).toMatchObject({
        accountId: bola,
        accountName: 'Test Customer',
      });
      expect(res.body.pagination).toEqual({
        page: 1,
        limit: 20,
        total: 2,
        totalPages: 1,
      });
    });

    it('pages through the results', async () => {
      for (let i = 1; i <= 5; i++) {
        await send(alice, bola, i).expect(201);
      }

      const page2 = await api()
        .get(`/accounts/${alice}/transactions?page=2&limit=2`)
        .expect(200);
      const page3 = await api()
        .get(`/accounts/${alice}/transactions?page=3&limit=2`)
        .expect(200);

      expect(
        page2.body.data.map((row: { amount: number }) => row.amount),
      ).toEqual([3, 2]);
      expect(
        page3.body.data.map((row: { amount: number }) => row.amount),
      ).toEqual([1]);
      expect(page3.body.pagination).toEqual({
        page: 3,
        limit: 2,
        total: 5,
        totalPages: 3,
      });
    });

    it('shows a failed attempt to the sender only', async () => {
      await send(chidi, alice, 5_000).expect(422);

      const sender = await api()
        .get(`/accounts/${chidi}/transactions`)
        .expect(200);
      const recipient = await api()
        .get(`/accounts/${alice}/transactions`)
        .expect(200);

      expect(sender.body.data).toEqual([
        expect.objectContaining({
          status: 'FAILED',
          failureReason: 'INSUFFICIENT_FUNDS',
        }),
      ]);
      expect(recipient.body.data).toEqual([]);
    });

    it.each(['page=0', 'limit=101', 'page=abc'])(
      'rejects %s',
      async (query) => {
        const res = await api()
          .get(`/accounts/${alice}/transactions?${query}`)
          .expect(400);

        expect(res.body.error.code).toBe('INVALID_REQUEST');
      },
    );
  });

  it('includes both parties in a transfer’s details', async () => {
    const { body: transfer } = await send(alice, bola, 500).expect(201);

    const res = await api().get(`/transfers/${transfer.reference}`).expect(200);

    expect(res.body.sender).toEqual({
      accountNumber: expect.stringMatching(/^\d{10}$/),
      accountName: 'Test Customer',
    });
    expect(res.body.recipient.accountNumber).toMatch(/^\d{10}$/);
  });
});
