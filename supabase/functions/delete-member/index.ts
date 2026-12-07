import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import { asaasFetch } from '../_shared/asaas.ts'

// A profissional (dona da comunidade) exclui uma USUÁRIA da comunidade. Passos:
//   1. confere a sessão e que quem chama é a dona (owner_id) da comunidade;
//   2. confere que a usuária é participante (role 'member') DESSA comunidade;
//      a própria dona, profissionais e a master nunca são excluídas por aqui;
//   3. se a usuária também está em OUTRA comunidade, só a tira desta (a conta dela segue);
//   4. senão, cancela as cobranças recorrentes no Asaas (sem nunca falhar por isso),
//      apaga os vínculos que travam a exclusão e apaga o usuário. Se o banco recusar
//      (por exemplo, pedidos de compra que precisam ser guardados), a conta é
//      ANONIMIZADA e o login é bloqueado.

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })

  try {
    const supabaseUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const {
      data: { user },
    } = await supabaseUser.auth.getUser()
    if (!user) return json({ error: 'Sem sessão ativa.' }, 401)

    const body = await req.json().catch(() => null)
    const communityId = typeof body?.communityId === 'string' ? body.communityId.trim() : ''
    const profileId = typeof body?.profileId === 'string' ? body.profileId.trim() : ''
    if (!communityId || !profileId) return json({ error: 'Dados inválidos.' }, 400)
    if (profileId === user.id) return json({ error: 'Você não pode excluir a sua própria conta por aqui.', code: 'NOT_ALLOWED' }, 403)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

    // 1) dona da comunidade
    const { data: community, error: communityError } = await admin
      .from('communities')
      .select('id, owner_id')
      .eq('id', communityId)
      .maybeSingle()
    if (communityError) {
      console.error('delete-member: erro ao buscar a comunidade', communityError)
      return json({ error: 'Erro ao verificar a comunidade.' }, 500)
    }
    if (!community || community.owner_id !== user.id) {
      return json({ error: 'Você não é a responsável por esta comunidade.' }, 403)
    }

    // 2) participante desta comunidade
    const { data: membership } = await admin
      .from('community_members')
      .select('id')
      .eq('community_id', communityId)
      .eq('profile_id', profileId)
      .maybeSingle()
    const { data: profile } = await admin.from('profiles').select('role').eq('id', profileId).maybeSingle()
    if (!membership || !profile || profile.role !== 'member') {
      return json({ error: 'Esta usuária não pode ser excluída por aqui.', code: 'NOT_ALLOWED' }, 403)
    }

    // 3) está em outra comunidade? Então só sai desta.
    const { count: outras } = await admin
      .from('community_members')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', profileId)
      .neq('community_id', communityId)
    if ((outras ?? 0) > 0) {
      const { error: leaveError } = await admin
        .from('community_members')
        .delete()
        .eq('community_id', communityId)
        .eq('profile_id', profileId)
      if (leaveError) {
        console.error('delete-member: falha ao tirar da comunidade', leaveError)
        return json({ error: 'Não foi possível excluir agora.' }, 500)
      }
      return json({ ok: true, mode: 'removed_from_community' })
    }

    // 4) cobranças recorrentes (melhor esforço)
    const asaasIds: string[] = []
    const { data: subs } = await admin.from('subscriptions').select('asaas_subscription_id').eq('profile_id', profileId)
    const { data: addons } = await admin.from('addon_subscriptions').select('asaas_subscription_id').eq('profile_id', profileId)
    for (const row of [...(subs ?? []), ...(addons ?? [])]) {
      const id = row.asaas_subscription_id as string | null
      if (id && !id.startsWith('__provisioning__')) asaasIds.push(id)
    }
    for (const id of asaasIds) {
      try {
        await asaasFetch(`/subscriptions/${id}`, { method: 'DELETE' })
      } catch (e) {
        console.error('delete-member: falha ao cancelar no Asaas (segue)', id, e)
      }
    }

    // vínculos que travam a exclusão
    await admin.from('circle_members').delete().eq('profile_id', profileId)
    await admin.from('checkin_responses').delete().eq('profile_id', profileId)

    const { error: deleteError } = await admin.auth.admin.deleteUser(profileId)
    if (!deleteError) return json({ ok: true, mode: 'deleted' })

    console.error('delete-member: exclusão recusada, anonimizando', deleteError)
    await admin
      .from('profiles')
      .update({ full_name: 'Conta excluída', bio: null, avatar_url: null, banner_url: null, city: null, birth_city: null, birth_date: null, interests: [], gallery_photos: [] })
      .eq('id', profileId)
    const { error: banError } = await admin.auth.admin.updateUserById(profileId, { ban_duration: '876000h' })
    if (banError) {
      console.error('delete-member: falha ao bloquear o login', banError)
      return json({ error: 'Não foi possível concluir a exclusão agora.' }, 500)
    }
    return json({ ok: true, mode: 'anonymized' })
  } catch (error) {
    console.error('delete-member: erro', error)
    return json({ error: 'Não foi possível excluir agora.' }, 500)
  }
})
