import { describe, expect, it } from 'vitest'
import { businessListId } from '@modules/brevo-lists'

// Lista aziende: mai la 43, che in Brevo è la newsletter studenti.
describe('businessListId', () => {
  it('senza variabili usa la lista aziende 30', () => {
    expect(businessListId({})).toBe(30)
  })

  it('BREVO_BUSINESS_LIST_ID ha la precedenza', () => {
    expect(businessListId({ BREVO_BUSINESS_LIST_ID: '8', BREVO_AZIENDE_LIST_ID: '9' })).toBe(8)
  })

  it('BREVO_AZIENDE_LIST_ID vale solo se manca l\'altra', () => {
    expect(businessListId({ BREVO_AZIENDE_LIST_ID: '9' })).toBe(9)
  })

  it('valori non numerici: lista 30', () => {
    expect(businessListId({ BREVO_BUSINESS_LIST_ID: 'abc' })).toBe(30)
  })
})
