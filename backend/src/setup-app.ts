import { INestApplication } from '@nestjs/common';
import { ApiExceptionFilter } from './common/api-exception.filter.js';
import { validationPipe } from './common/validation.js';

export function setupApp(app: INestApplication): void {
  app.useGlobalPipes(validationPipe);
  app.useGlobalFilters(new ApiExceptionFilter());
  const origins = process.env.CORS_ORIGIN ?? 'http://localhost:5173';
  app.enableCors({ origin: origins.split(',').map((o) => o.trim()) });
  app.enableShutdownHooks();
}
