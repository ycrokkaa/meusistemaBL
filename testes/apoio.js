// Fala com o Supabase local (npx supabase start). Nunca aponte para o banco de verdade.
import { createClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';

const env = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
export const URL_LOCAL = env.API_URL;
export const CHAVE_LOCAL = env.PUBLISHABLE_KEY;
export const DOMINIO = 'meusistemabl.netlify.app';

// O número do processo evita nomes iguais entre arquivos de teste que rodam juntos.
let n = 0;
export const nomeNovo = (base) => `${base}_${Date.now().toString(36).slice(-5)}${(process.pid % 1296).toString(36).padStart(2, '0')}${n++}`;
export const cliente = () => createClient(URL_LOCAL, CHAVE_LOCAL, { auth: { persistSession: false } });

export async function contaNova(base) {
  const sb = cliente();
  const usuario = nomeNovo(base);
  const { data, error } = await sb.auth.signUp({ email: `${usuario}@${DOMINIO}`, password: 'senha123' });
  if (error) throw error;
  return { sb, usuario, id: data.user.id };
}

// Pelo painel do banco, sem passar pelas permissões do site.
export const peloPainel = (sql) => execFileSync('docker', ['exec', '-i', 'supabase_db_meusistemabl', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: sql, encoding: 'utf8' }).trim();
