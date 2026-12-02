import { existsSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import pg from 'pg';

const customers = [
  { name: 'Adaeze Okafor', email: 'adaeze@example.com', balance: 100_000_00 },
  { name: 'Tunde Bakare', email: 'tunde@example.com', balance: 50_000_00 },
  { name: 'Chioma Eze', email: 'chioma@example.com', balance: 250_000_00 },
  { name: 'Musa Ibrahim', email: 'musa@example.com', balance: 5_000_00 },
];

function accountNumber(): string {
  return String(randomInt(10 ** 9, 10 ** 10));
}

export async function seed(databaseUrl: string): Promise<void> {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    for (const customer of customers) {
      const user = await client.query<{ id: string }>(
        `INSERT INTO users (name, email) VALUES ($1, $2)
         ON CONFLICT (lower(email)) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [customer.name, customer.email],
      );
      const userId = user.rows[0].id;
      const existing = await client.query(
        'SELECT 1 FROM accounts WHERE user_id = $1',
        [userId],
      );
      if (existing.rowCount) continue;

      await client.query(
        `INSERT INTO accounts (user_id, account_number, balance, currency)
         VALUES ($1, $2, $3, 'NGN')`,
        [userId, accountNumber(), customer.balance],
      );
    }
  } finally {
    await client.end();
  }
}

if (import.meta.main) {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  await seed(url);
  console.log(`Seeded ${customers.length} customers`);
}
