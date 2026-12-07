import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { ageOn, groupUsers, type CommunityUser } from '../lib/usersByPlan'

// Painel → Usuárias (01/12/2026): todas as mulheres da comunidade, separadas pelo plano que têm agora
// e pela faixa de idade, em ordem alfabética. Quem marcou "Sou paciente da Nutri" aparece primeiro,
// com o botão para liberar o Círcula grátis (o mesmo acesso de Assinaturas → Pacientes com acesso gratuito).

const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const TAG_CLASS: Record<string, string> = {
  'Acesso grátis': 'users-tag--gratis',
  Premium: 'users-tag--premium',
  Básico: 'users-tag--basico',
  'Teste grátis': 'users-tag--teste',
  'Sem plano': 'users-tag--sem',
}

export function UsersPanel({ communityId }: { communityId: string }) {
  const [lista, setLista] = useState<CommunityUser[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.rpc('list_community_users', { p_community: communityId })
    if (error) setErro('Não foi possível carregar as usuárias agora.')
    else setLista((data ?? []) as CommunityUser[])
  }, [communityId])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const filtradas = useMemo(() => {
    const t = norm(busca.trim())
    return (lista ?? []).filter((u) => !t || norm(u.full_name ?? '').includes(t))
  }, [lista, busca])

  const pacientes = useMemo(() => filtradas.filter((u) => u.pediu_paciente && u.plano !== 'Acesso grátis'), [filtradas])
  const grupos = useMemo(() => groupUsers(filtradas), [filtradas])

  async function liberar(u: CommunityUser) {
    const nome = u.full_name ?? 'A participante'
    setErro(null)
    setAviso(null)
    setBusy(u.profile_id)
    const { error } = await supabase.rpc('grant_free_access', { p_community: communityId, p_profile: u.profile_id })
    setBusy(null)
    if (error) return setErro('Não foi possível liberar agora. Tente de novo.')
    setAviso(`${nome} agora tem o Premium: acesso total ao Círcula, grátis.`)
    void carregar()
  }

  // 02/12/2026: ao lado de cada mulher, a profissional dá o Premium (acesso total, grátis e para sempre) ou tira.
  // Usa a mesma liberação das pacientes (grant_free_access / revoke_free_access); quem paga o Premium não muda.
  async function darPremium(u: CommunityUser) {
    const nome = u.full_name ?? 'esta participante'
    if (!window.confirm(`Dar o Premium (acesso total, grátis) para ${nome}?`)) return
    await liberar(u)
  }

  async function tirarPremium(u: CommunityUser) {
    const nome = u.full_name ?? 'A participante'
    if (!window.confirm(`Tirar o acesso total de ${nome}? Ela continua na comunidade e passa a precisar de um plano.`)) return
    setErro(null)
    setAviso(null)
    setBusy(u.profile_id)
    const { error } = await supabase.rpc('revoke_free_access', { p_community: communityId, p_profile: u.profile_id })
    setBusy(null)
    if (error) return setErro('Não foi possível tirar agora. Tente de novo.')
    setAviso(`${nome} não tem mais o acesso total.`)
    void carregar()
  }

  // Excluir a usuária (só a dona da comunidade; a função confere de novo no servidor). Não dá para desfazer.
  async function excluir(u: CommunityUser) {
    const nome = u.full_name ?? 'esta usuária'
    if (!window.confirm(`Excluir ${nome} do Círcula? A conta dela é apagada, as assinaturas são canceladas e não dá para desfazer.`)) return
    setErro(null)
    setAviso(null)
    setBusy(u.profile_id)
    const { error } = await supabase.functions.invoke('delete-member', { body: { communityId, profileId: u.profile_id } })
    setBusy(null)
    if (error) return setErro('Não foi possível excluir agora. Tente de novo.')
    setAviso(`${nome} foi excluída.`)
    void carregar()
  }

  // Negar: fecha o pedido "Sou paciente" como recusado (ela sai da lista de pacientes e segue com o plano que tem).
  async function negar(u: CommunityUser) {
    const nome = u.full_name ?? 'A participante'
    if (!window.confirm(`Negar o pedido de ${nome}? Ela continua no Círcula com o plano que tem hoje.`)) return
    setErro(null)
    setAviso(null)
    setBusy(u.profile_id)
    const { data, error: e1 } = await supabase.rpc('list_nutri_link_requests', { p_community: communityId })
    const pedido = ((data ?? []) as { id: string; profile_id: string }[]).find((r) => r.profile_id === u.profile_id)
    const { error: e2 } = pedido
      ? await supabase.rpc('decide_nutri_link', { p_request: pedido.id, p_approve: false })
      : { error: e1 ?? new Error('sem pedido') }
    setBusy(null)
    if (e2) return setErro('Não foi possível negar agora. Tente de novo.')
    setAviso(`Pedido de ${nome} negado.`)
    void carregar()
  }

  function linha(u: CommunityUser, destaque = false) {
    const idade = ageOn(u.birth_date)
    return (
      <li key={u.profile_id} className={`users-row${destaque ? ' users-row--paciente' : ''}`}>
        {u.avatar_url ? (
          <img className="users-avatar" src={u.avatar_url} alt="" loading="lazy" />
        ) : (
          <span className="users-avatar users-avatar--vazio" aria-hidden="true">
            {(u.full_name ?? '?').trim().charAt(0).toUpperCase()}
          </span>
        )}
        <span className="users-info">
          <strong>{u.full_name ?? 'Sem nome'}</strong>
          <small>{idade != null ? `${idade} anos` : 'Idade não informada'}</small>
        </span>
        <span className="users-tags">
          <span className={`users-tag ${TAG_CLASS[u.plano] ?? ''}`}>
            {u.plano}
            {u.plano_detalhe ? ` · ${u.plano_detalhe}` : ''}
          </span>
          {u.pediu_paciente && <span className="users-tag users-tag--pediu">Sou paciente</span>}
        </span>
        {!destaque && (
          <span className="users-acoes">
            {u.plano === 'Acesso grátis' ? (
              <button type="button" className="users-negar" disabled={busy === u.profile_id} onClick={() => void tirarPremium(u)}>
                {busy === u.profile_id ? 'Aguarde…' : 'Tirar acesso total'}
              </button>
            ) : u.plano === 'Premium' ? (
              <small className="users-paga">Paga o Premium</small>
            ) : (
              <button type="button" className="users-liberar" disabled={busy === u.profile_id} onClick={() => void darPremium(u)}>
                {busy === u.profile_id ? 'Aguarde…' : 'Dar Premium (acesso total)'}
              </button>
            )}
            <button type="button" className="users-negar" disabled={busy === u.profile_id} onClick={() => void excluir(u)}>
              Excluir usuária
            </button>
          </span>
        )}
        {destaque && (
          <span className="users-acoes">
            <button type="button" className="users-liberar" disabled={busy === u.profile_id} onClick={() => void liberar(u)}>
              {busy === u.profile_id ? 'Aguarde…' : 'Dar acesso grátis'}
            </button>
            <button type="button" className="users-negar" disabled={busy === u.profile_id} onClick={() => void negar(u)}>
              Negar
            </button>
            <button type="button" className="users-negar" disabled={busy === u.profile_id} onClick={() => void excluir(u)}>
              Excluir usuária
            </button>
          </span>
        )}
      </li>
    )
  }

  return (
    <section className="users-panel" aria-labelledby="users-panel-title">
      <h3 id="users-panel-title">Usuárias da comunidade</h3>
      <p className="home-muted">
        Todas as participantes, separadas pelo plano que têm agora e pela idade, em ordem alfabética. Ao lado de cada uma, você dá o Premium (acesso total, grátis) ou tira, e pode excluir a usuária.
      </p>

      <input
        type="search"
        className="users-busca"
        placeholder="Procurar pelo nome"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />

      {erro && <p className="form-error" role="alert">{erro}</p>}
      {aviso && <p className="form-success" role="status">{aviso}</p>}
      {lista === null && !erro && <p className="home-muted">Carregando…</p>}

      {pacientes.length > 0 && (
        <div id="users-pacientes" className="users-group users-group--pacientes">
          <h4>Marcaram "Sou paciente da Nutri" ({pacientes.length})</h4>
          <p className="home-muted">Confira se é sua paciente e libere o Círcula grátis para ela.</p>
          <ul className="users-list">
            {pacientes.map((u) => (
              linha(u, true)
            ))}
          </ul>
        </div>
      )}

      {grupos.map((g) => (
        <div key={g.plano} className="users-group">
          <h4>
            <span className={`users-tag ${TAG_CLASS[g.plano] ?? ''}`}>{g.plano}</span> {g.total}{' '}
            {g.total === 1 ? 'usuária' : 'usuárias'}
          </h4>
          {g.bands.map((b) => (
            <div key={b.band} className="users-band">
              <p className="users-band-title">{b.band}</p>
              <ul className="users-list">
                {b.users.map((u) => (
                  linha(u)
                ))}
              </ul>
            </div>
          ))}
        </div>
      ))}

      {lista && filtradas.length === 0 && <p className="home-muted">Nenhuma usuária encontrada.</p>}
    </section>
  )
}
