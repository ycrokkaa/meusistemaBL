// As classes e as habilidades gerais com que o banco começa, lidas das migrações.
import { readFileSync } from 'node:fs';
import { usarGerais } from '../site/js/regras.js';

const ler = (arquivo, marca) => JSON.parse(readFileSync(new URL(`../supabase/migrations/${arquivo}`, import.meta.url), 'utf8').split(marca)[1]);
export const CLASSES = ler('20261224081000_classes_iniciais.sql', '$classes$');
export const GERAIS = ler('20261228220000_gerais_editaveis.sql', '$gerais$');
usarGerais(GERAIS);
