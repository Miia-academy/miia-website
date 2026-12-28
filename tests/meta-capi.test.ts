import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildCapiEvent, normalizePhone, sendCapiEvent } from '@modules/meta-capi'

const base = { eventName: 'submit_brochure_form', eventId: 'abcd-1234-efgh', email: 'Test@Miia.it ' }
const sha = (v: string) => createHash('sha256').update(v).digest('hex')

afterEach(() => vi.unstubAllEnvs())

describe('Conversions API', () => {
  it('senza la casella Meta non manda email e telefono, nemmeno cifrati', () => {
    const event = buildCapiEvent({ ...base, phone: '333 1234567', fbp: 'fb.1.1.1' })!
    expect(event.user_data).toEqual({ fbp: 'fb.1.1.1' })
    expect(buildCapiEvent({ ...base, phone: '333 1234567' })).toBeNull()
  })
  it('manda email e telefono solo cifrati, con lo stesso codice del pixel', () => {
    const event = buildCapiEvent({ ...base, phone: '333 1234567', clickId: 'fbclid:abc', page: '/corsi/x', contatti: true }, 1000000)!
    expect(event).toMatchObject({
      event_name: 'Lead',
      event_id: base.eventId,
      event_source_url: 'https://miia.it/corsi/x',
      user_data: { em: [sha('test@miia.it')], ph: [sha('393331234567')], fbc: 'fb.1.1000000.abc' },
    })
    expect(JSON.stringify(event).toLowerCase()).not.toContain('test@')
    expect(JSON.stringify(event)).not.toContain('3331234567')
  })
  it('scarta eventi senza codice o non previsti', () => {
    expect(buildCapiEvent({ ...base, eventId: undefined })).toBeNull()
    expect(buildCapiEvent({ ...base, eventName: 'submit_answer_form' })).toBeNull()
  })
  it('normalizza i telefoni', () => {
    expect(normalizePhone('+39 333 1234567')).toBe('393331234567')
    expect(normalizePhone('0039 333 1234567')).toBe('393331234567')
    expect(normalizePhone('')).toBeUndefined()
  })
  it('fuori dalla produzione non parte, e un errore non si propaga', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('rete'))
    const original = globalThis.fetch
    globalThis.fetch = fetchMock as never
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubEnv('META_ACCESS_TOKEN', 'x')
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect(await sendCapiEvent({ ...base, fbp: 'fb.1.1.1' })).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
    vi.stubEnv('VERCEL_ENV', 'production')
    expect(await sendCapiEvent({ ...base, fbp: 'fb.1.1.1' })).toBe(false)
    expect(fetchMock).toHaveBeenCalledOnce()
    globalThis.fetch = original
  })
})
