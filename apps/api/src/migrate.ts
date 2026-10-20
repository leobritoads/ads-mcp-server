import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL é obrigatório');

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });

async function main() {
  const file = resolve(__dirname, '../migrations/001_initial.sql');
  await pool.query(await readFile(file, 'utf8'));
  console.log('Initial migration applied');
}

main().catch(error => {
  console.error('Migration failed', error);
  process.exitCode = 1;
}).finally(() => pool.end());
