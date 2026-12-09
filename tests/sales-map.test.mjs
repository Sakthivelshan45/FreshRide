import assert from 'node:assert/strict'
import test from 'node:test'
import { getSalesMapDateRange, normalizeSalesMapState } from '../lib/admin/sales-map.ts'

test('builds India-local date windows, including calendar-day boundaries', () => {
  const now = new Date('2026-12-09T09:00:00.000Z')

  assert.deepEqual(getSalesMapDateRange('today', now), {
    start: '2026-12-08T18:30:00.000Z',
    end: '2026-12-09T18:30:00.000Z',
  })
  assert.deepEqual(getSalesMapDateRange('7d', now), {
    start: '2026-12-02T18:30:00.000Z',
    end: '2026-12-09T18:30:00.000Z',
  })
  assert.deepEqual(getSalesMapDateRange('all', now), { start: null, end: null })
})

test('normalizes map state aliases consistently', () => {
  assert.equal(normalizeSalesMapState('NCT of Delhi'), 'delhi')
  assert.equal(normalizeSalesMapState('Jammu & Kashmir'), 'jammuandkashmir')
  assert.equal(normalizeSalesMapState('Andaman and Nicobar Islands'), 'andamanandnicobarislands')
  assert.equal(normalizeSalesMapState('Orissa'), 'odisha')
  assert.equal(normalizeSalesMapState('Daman and Diu'), 'dadraandnagarhavelianddamananddiu')
})
