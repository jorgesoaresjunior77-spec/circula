# Roteiro de testes da cobrança no Asaas (sandbox)

Nada aqui cobra dinheiro de verdade: o Círcula só aceita a chave do **sandbox** do Asaas (começa com `$aact_hmlg_`).
Faça os testes com uma **conta de teste** do Círcula (não use a conta de uma membro real).

## Antes de começar

1. No Supabase → Edge Functions → Secrets, confira `ASAAS_API_KEY` (sandbox), `ASAAS_BASE_URL=https://api-sandbox.asaas.com/v3` e `ASAAS_WEBHOOK_TOKEN`.
2. No painel do Asaas sandbox (sandbox.asaas.com) → Integrações → Webhooks: o endereço é a função `asaas-webhook` do Supabase, com o mesmo token, e a fila **não** pode estar pausada.
3. Cartões de teste oficiais do Asaas (documentação "Testando pagamento com cartão de crédito"):
   - **Aprovados:** Visa `4539 6560 4839 2220` · Mastercard `5263 8372 5327 8275`
   - **Recusados:** Visa `4916561358240741` · Mastercard `5184019740373151`
   - Validade: qualquer data futura · CVV: qualquer, com o número de dígitos da bandeira.
4. Para conferir o resultado no banco (Supabase → SQL): `subscription_checkouts`, `subscriptions`, `payment_charges`, `payment_charge_events`, `webhook_events`, `refund_requests`.

## 1. Criação de cliente
- Entre com a conta de teste, vá em **Planos e Assinaturas** e contrate qualquer plano. Na primeira vez, o app pede o CPF.
- Esperado: um cliente novo no Asaas sandbox e uma linha em `asaas_customers`. Contratar de novo **não** cria outro cliente.

## 2. Básico mensal no cartão (assinatura recorrente)
- Plano Básico · Mensal · Cartão → Assinar → pague na fatura com o cartão aprovado.
- Esperado: no Asaas, uma **assinatura** mensal; no Círcula, `subscriptions.status = active`, `plan_family = basico`, `period_months = 1`, acesso até 1 mês depois.

## 3. Semestral no cartão (compra parcelada)
- Premium · Semestral · Cartão · 6x → pague na fatura.
- Esperado: no Asaas, **6 parcelas confirmadas de uma vez** (uma compra só); no Círcula, acesso de 6 meses, `installment_count = 6`,
  o token do cartão guardado em `billing_card_tokens` e **ausente** de `webhook_events` (aparece "[guardado à parte]").

## 4. Anual no cartão (compra parcelada)
- Básico + 2 avulsos · Anual · Cartão · 12x.
- Esperado: total = Básico anual + avulsos anuais (com os descontos da tabela), 12 parcelas confirmadas, itens em `subscription_items`,
  acesso aos dois avulsos liberado (`member_package_access`).

## 5. Pix (à vista)
- Básico · Mensal · Pix → na fatura, use o botão de **simular pagamento** do sandbox (se aparecer) ou confirme o recebimento no painel.
- Esperado: assinatura ativa só depois do pagamento confirmado.

## 6. Boleto (à vista)
- Premium · Anual · Boleto → no painel do sandbox, confirme o recebimento em dinheiro/boleto.
- Esperado: assinatura ativa por 12 meses; nenhuma cobrança mensal.

## 7. Cartão recusado
- Repita o teste 3 com o cartão **recusado**.
- Esperado: a assinatura não muda; a contratação fica "aberto" e pode ser refeita.

## 8. Tokenização e renovação
- Depois do teste 3, ajuste no banco (só no teste) `current_period_end` para amanhã e rode a varredura diária (`billing-daily-sweep`).
- Esperado: aviso de renovação no sino; no último dia, uma **nova compra parcelada** criada com o cartão guardado (`kind = renovacao`).
  Se o Asaas recusar o token, a renovação sai como fatura e o sino avisa para pagar.

## 9. Cancelar a renovação
- Em Planos e Assinaturas → **Cancelar a renovação**.
- Esperado: `auto_renew = false`, registro em `refund_requests` (`cancelamento_renovacao`, `sem_reembolso`) e acesso **mantido** até o fim do período.

## 10. Arrependimento (até 7 dias) e estorno
- Logo após um teste pago, toque em **Desistir da compra**.
- Esperado: pedido de estorno integral no Asaas (parcelado: o parcelamento inteiro), acesso encerrado na hora,
  `refund_requests` = `arrependimento`; quando o Asaas mandar `PAYMENT_REFUNDED`, o pedido vira `reembolsado`.

## 11. Webhook repetido (idempotência)
- No painel do Asaas → Webhooks → reenvie um evento já recebido.
- Esperado: nada muda (o mesmo `id` de evento não é processado duas vezes).

## 12. Chargeback
- O sandbox nem sempre permite simular chargeback. Se houver a opção na cobrança, use-a.
- Esperado: `subscriptions.status = chargeback`, acesso suspenso, histórico em `payment_charge_events`. O histórico financeiro nunca é apagado.

## 13. Atraso
- Crie um boleto e não pague até vencer (ou ajuste o vencimento no sandbox).
- Esperado: a contratação em aberto vira "expirado"; numa mensalidade de cartão, a assinatura vai para `past_due`.

## Testes automáticos
```
npx vitest run supabase/functions/_shared
```
Cobrem: preço mensal, desconto semestral e anual, desconto de Pix e boleto, a virada do Premium (R$ 49,90 → R$ 59,90 em 01/01/2027),
soma dos avulsos, avulsos só no Básico, parcelas até 6x/12x, prazo de arrependimento e o aviso salvo sem o token do cartão.

E o que o Círcula faz com cada aviso do Asaas (checkoutWebhook.test.ts, com um banco falso em memória, sem rede):
pagamento confirmado do semestral parcelado (plano por 6 meses, Premium liberado, token guardado à parte), parcelas seguintes que não
aplicam o plano de novo, o mesmo aviso entregue duas vezes, Básico com avulsos, mensalidade do cartão estendendo o acesso, atraso,
estorno integral (acesso encerrado e histórico mantido) e chargeback.
