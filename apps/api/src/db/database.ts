import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { DrizzleQueryError, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { DatabaseError, Pool } from 'pg';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { assertRowSecurity } from './row-security.js';

const connectionTimeoutMillis = 10_000;

type Client = ReturnType<typeof createClient>;

export type Transaction = Parameters<Parameters<Client['transaction']>[0]>[0];

function createClient(pool: Pool) {
  return drizzle({ client: pool, casing: 'snake_case' });
}

@Injectable()
export class Database implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(Database.name);
  private readonly pool: Pool;
  private readonly client: Client;

  constructor(@Inject(ENVIRONMENT) environment: Environment) {
    this.pool = new Pool({
      connectionString: environment.DATABASE_URL,
      connectionTimeoutMillis,
      max: 5,
    });
    this.pool.on('error', (error) => {
      this.logger.warn(`Idle connection closed: ${error.message}`);
    });
    this.client = createClient(this.pool);
  }

  async onModuleInit(): Promise<void> {
    await this.asSystem(assertRowSecurity);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }

  asVisitor<T>(visitorId: VisitorId, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.asSystem(async (tx) => {
      await tx.execute(sql`select set_config('app.visitor_id', ${visitorId}, true)`);
      return work(tx);
    });
  }

  async asSystem<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    try {
      return await this.client.transaction(work);
    } catch (error) {
      throw withoutQueryValues(error);
    }
  }
}

function withoutQueryValues(error: unknown): unknown {
  if (!(error instanceof DrizzleQueryError)) {
    return error;
  }
  const { cause } = error;
  if (cause instanceof DatabaseError) {
    cause.detail = undefined;
    cause.where = undefined;
  }
  return cause ?? new Error('Query failed');
}
