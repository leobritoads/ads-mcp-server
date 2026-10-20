import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { hashPassword } from './auth';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const name = process.env.ADMIN_NAME?.trim();
const password = process.env.ADMIN_PASSWORD;
if (!process.env.DATABASE_URL || !email || !name || !password || password.length < 12 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  throw new Error('DATABASE_URL, ADMIN_EMAIL, ADMIN_NAME e ADMIN_PASSWORD (12+ caracteres) são obrigatórios');
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
async function main() {
  const result = await pool.query('INSERT INTO app_users (id, email, name, password_hash, role) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING RETURNING id',
    [randomUUID(), email, name, await hashPassword(password!), 'admin']);
  if (result.rowCount !== 1) throw new Error('E-mail já cadastrado; nenhuma senha foi alterada');
  console.log('Administrador criado');
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => pool.end());
