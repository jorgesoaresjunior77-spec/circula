// Período grátis da membro (espelha public.member_trial_length / billing_settings.trial_days no banco):
// 21 dias para todo usuário novo (pedido de 30/11/2026; antes eram 7 dias a partir de 01/01/2027).
export const TRIAL_DAYS = 21

export function memberTrialDays(_now: Date = new Date()): number {
  void _now
  return TRIAL_DAYS
}
