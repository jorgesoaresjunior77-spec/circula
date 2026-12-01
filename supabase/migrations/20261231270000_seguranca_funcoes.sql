-- 01/12/2026: revisão geral (avisos do Supabase).
-- 1) Funções internas (pontos do Jardim e funções de gatilho) podiam ser chamadas direto pela API,
--    até sem login: alguém poderia dar pontos do Jardim a qualquer pessoa. Agora só o próprio banco usa
--    (gatilhos e outras funções do servidor continuam funcionando, porque não dependem dessa permissão).
-- 2) Funções do app que só fazem sentido com login deixam de aceitar chamadas sem login.
-- 3) Seis funções ganham search_path fixo.
-- Nada de dados muda. Rollback: grant execute on function ... to anon, authenticated (lista abaixo).
begin;

do $$
declare
  r record;
  internas text[] := array[
    '_garden_award_points', '_garden_points_on_circle_join', '_garden_points_on_comment', '_garden_points_on_event_rsvp',
    '_garden_points_on_garden_day', '_garden_points_on_garden_share', '_garden_points_on_mood_checkin', '_garden_points_on_post',
    '_garden_points_on_post_moderation', '_garden_points_on_reaction', '_garden_points_on_source_delete',
    '_garden_recompute_completion', '_garden_restore_points', '_garden_reverse_points',
    'capture_login_phone', 'city_listing_guard', 'notify_on_circle_request', 'nutri_consultation_notify',
    'nutri_plan_notify', 'nutri_update_notify', 'shopping_share_check', 'wedding_after_insert'];
  so_com_login text[] := array[
    'approve_membership_request', 'reject_membership_request', 'moderate_post', 'platform_communities',
    'platform_overview', 'platform_professionals', 'community_metrics', 'community_participants_overview',
    'community_posts_moderation', 'profile_overview', 'conversations_overview', 'mark_conversation_read',
    'get_or_create_direct_conversation', 'publish_checkin', 'publish_engagement_command', 'calculate_subscription_state'];
  caminho text[] := array[
    'garden_community_timezone', 'garden_monthly_points_goal', 'garden_annual_cycle_bounds', 'set_updated_at',
    'nutri_same_community', 'community_media_community_id'];
begin
  for r in
    select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = any (internas || so_com_login || caminho)
  loop
    if r.proname = any (internas) then
      execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
      execute format('grant execute on function %s to service_role', r.sig);
    elsif r.proname = any (so_com_login) then
      execute format('revoke execute on function %s from public, anon', r.sig);
      execute format('grant execute on function %s to authenticated, service_role', r.sig);
    else
      execute format('alter function %s set search_path = public', r.sig);
    end if;
  end loop;
end $$;

commit;
