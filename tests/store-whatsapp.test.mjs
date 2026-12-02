import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeWhatsAppNumber } from '../lib/store/whatsapp.ts'

test('adds the Indian country code to a 10-digit local number', () => {
  assert.equal(normalizeWhatsAppNumber('9025751328'), '919025751328')
})

test('removes phone punctuation while preserving an included country code', () => {
  assert.equal(normalizeWhatsAppNumber('+91 90257-51328'), '919025751328')
})

test('rejects numbers too short to create a WhatsApp link', () => {
  assert.equal(normalizeWhatsAppNumber('12345'), null)
})
