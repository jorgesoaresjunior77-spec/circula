import { describe, expect, it, vi } from 'vitest'

// O módulo importa o cliente do Supabase só como tipo; nada de rede aqui.
vi.mock('npm:@supabase/supabase-js@2', () => ({}))
// os módulos do servidor leem variáveis do Deno ao carregar
;(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: () => '' } }

describe('aviso do Asaas guardado sem o token do cartão', () => {
  it('troca o creditCardToken por um marcador e não mexe no resto', async () => {
    const { redactPayload } = await import('./checkoutWebhook.ts')
    const payload = {
      id: 'evt_1',
      event: 'PAYMENT_CONFIRMED',
      payment: { id: 'pay_1', value: 25, creditCard: { creditCardNumber: '2220', creditCardBrand: 'VISA', creditCardToken: 'tok-secreto' } },
    }
    const out = redactPayload(payload)
    expect(JSON.stringify(out)).not.toContain('tok-secreto')
    expect(out.payment.creditCard.creditCardBrand).toBe('VISA')
    expect(payload.payment.creditCard.creditCardToken).toBe('tok-secreto') // o original não é alterado
  })
})
