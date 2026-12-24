// As classes com que o banco começa, lidas da migração.
import { readFileSync } from 'node:fs';

const sql = readFileSync(new URL('../supabase/migrations/20261224081000_classes_iniciais.sql', import.meta.url), 'utf8');
export const CLASSES = JSON.parse(sql.split('$classes$')[1]);
