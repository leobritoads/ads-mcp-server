import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL é obrigatório');

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });

async function main() {
  const directory = resolve(__dirname, '../migrations');
  for (const name of (await readdir(directory)).filter(name => /^\d+_[\w-]+\.sql$/.test(name)).sort()) {
    await pool.query(await readFile(resolve(directory, name), 'utf8'));
    console.log(`Migration ${name} applied`);
  }
}

main().catch(error => {
  console.error('Migration failed', error);
  process.exitCode = 1;
}).finally(() => pool.end());
