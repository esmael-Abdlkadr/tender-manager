import { sql } from 'drizzle-orm';
import type { Transaction } from './database.js';

type PrivateTable = { name: string; protected: boolean };

export async function assertRowSecurity(tx: Transaction): Promise<void> {
  const { rows } = await tx.execute<PrivateTable>(sql`
    select relation.relname as name, row_security_active(relation.oid) as protected
    from pg_class relation
    where relation.relnamespace = 'public'::regnamespace
      and relation.relkind = 'r'
      and (
        relation.relname = 'visitor'
        or exists (
          select from pg_attribute attribute
          where attribute.attrelid = relation.oid
            and attribute.attname = 'visitor_id'
            and not attribute.attisdropped
        )
      )
  `);

  if (rows.length === 0) {
    throw new Error('The database has no private tables. Run the migrations first.');
  }

  const exposed = rows.filter((table) => !table.protected).map((table) => table.name);
  if (exposed.length > 0) {
    throw new Error(`Row security is not active for: ${exposed.join(', ')}`);
  }
}
