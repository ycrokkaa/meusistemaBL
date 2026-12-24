// Duas pessoas mexeram na mesma ficha: junta o que cada uma mudou a partir da mesma base.
const objeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

export function igual(a, b) {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => igual(x, b[i]));
  if (!objeto(a) || !objeto(b)) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => igual(a[k], b[k]));
}

// As duas mudaram a mesma coisa para valores diferentes: aí não dá para juntar.
export function bate(base, meu, deles) {
  if (igual(meu, base) || igual(deles, base) || igual(meu, deles)) return false;
  if (!objeto(base) || !objeto(meu) || !objeto(deles)) return true;
  return [...new Set([...Object.keys(meu), ...Object.keys(deles)])].some((k) => bate(base[k], meu[k], deles[k]));
}

// Põe em meu, no próprio objeto, só o que os outros mudaram.
export function trazer(base, meu, deles) {
  for (const k of new Set([...Object.keys(base), ...Object.keys(deles)])) {
    if (igual(deles[k], base[k])) continue;
    if (objeto(base[k]) && objeto(meu[k]) && objeto(deles[k])) trazer(base[k], meu[k], deles[k]);
    else if (deles[k] === undefined) delete meu[k];
    else meu[k] = structuredClone(deles[k]);
  }
}
