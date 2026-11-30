-- Rodada 30/11/2026: o token do cartão não fica guardado no aviso do Asaas (só em billing_card_tokens).
-- Limpa os avisos já recebidos (ex.: o teste de parcelamento no sandbox).
update public.webhook_events
set payload = jsonb_set(payload, '{payment,creditCard,creditCardToken}', '"[guardado à parte]"'::jsonb)
where payload #>> '{payment,creditCard,creditCardToken}' is not null
  and payload #>> '{payment,creditCard,creditCardToken}' <> '[guardado à parte]';
