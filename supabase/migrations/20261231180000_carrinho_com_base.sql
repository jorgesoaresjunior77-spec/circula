-- Rodada 30/11/2026: o carrinho leva também a base do Círcula (quando a membro ainda não paga a base),
-- numa cobrança só. A linha da cesta marca isso para o webhook manter a assinatura da comunidade em dia.
alter table public.addon_subscriptions add column if not exists includes_base boolean not null default false;
