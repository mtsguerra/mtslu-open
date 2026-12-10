// Cada migração a partir da 011 regista-se a si própria em public.migrations, e os números não se repetem.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const dir = new URL('../../supabase/migrations/', import.meta.url)
const files = readdirSync(dir).filter(f => f.endsWith('.sql')).sort()
const nums = files.map(f => f.slice(0, 3))
assert.equal(new Set(nums).size, nums.length, `número de migração repetido: ${nums}`)
for (const f of files.filter(f => Number(f.slice(0, 3)) >= 11)) {
  const name = f.replace(/\.sql$/, '')
  assert.ok(readFileSync(new URL(f, dir), 'utf8').includes(`values ('${name}') on conflict do nothing`), `${f} não se regista em public.migrations`)
}
console.log('migrations: ok')
