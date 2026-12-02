import { migrate } from '../scripts/migrate.js';

export default async function globalSetup() {
  process.loadEnvFile?.('.env');
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set');
  await migrate(url);
}
