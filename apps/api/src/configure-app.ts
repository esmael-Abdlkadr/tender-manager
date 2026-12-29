import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { ENVIRONMENT, type Environment } from './config/environment.js';

export function configureApp(app: NestExpressApplication): Environment {
  const environment = app.get<Environment>(ENVIRONMENT);
  app.setGlobalPrefix('api');
  app.use(helmet(), neverCache, cookieParser(environment.COOKIE_SECRET));
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableShutdownHooks();
  return environment;
}

function neverCache(_request: Request, response: Response, next: NextFunction): void {
  response.setHeader('Cache-Control', 'no-store');
  next();
}
