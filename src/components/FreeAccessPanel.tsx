import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { CommunityWithMembers } from '../types/community'

// Painel → Assinaturas → "Pacientes com acesso gratuito".
// A nutri procura a membro pelo nome e libera o Círcula 100% grátis (ilimitado), sem código.
// A lista de baixo mostra só essas pessoas; dá para tirar o privilégio a qualquer momento.

interface Liberada {
  profile_id: string
  full_name: string | null
  avatar_url: string | null
  granted_at: string
  granted_by_name: string | null
}

const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function FreeAccessPanel({ community }: { community: CommunityWithMembers }) {
  const [lista, setLista] = useState<Liberada[] | null>(null)
  const [busca, setBusca] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.rpc('list_free_access', { p_community: community.id })
    if (error) setErro('Não foi possível carregar a lista agora.')
    else setLista((data ?? []) as Liberada[])
  }, [community.id])

  useEffect(() => {
    void carregar()
  }, [carregar])

  const liberadas = useMemo(() => new Set((lista ?? []).map((l) => l.profile_id)), [lista])

  const membros = useMemo(
    () =>
      community.community_members
        .map((m) => m.profile)
        .filter((p): p is NonNullable<typeof p> => !!p && p.id !== community.owner_id),
    [community],
  )

  const achadas = useMemo(() => {
    const t = norm(busca.trim())
    if (t.length < 2) return []
    return membros.filter((p) => norm(p.full_name ?? '').includes(t)).slice(0, 12)
  }, [busca, membros])

  async function liberar(id: string, nome: string) {
    setErro(null)
    setAviso(null)
    setBusy(id)
    const { error } = await supabase.rpc('grant_free_access', { p_community: community.id, p_profile: id })
    setBusy(null)
    if (error) return setErro('Não foi possível liberar agora. Tente de novo.')
    setAviso(`${nome} agora tem o Círcula 100% grátis.`)
    setBusca('')
    void carregar()
  }

  async function tirar(id: string, nome: string) {
    if (!window.confirm(`Tirar o acesso gratuito de ${nome}? Ela vai precisar assinar para continuar usando.`)) return
    setErro(null)
    setAviso(null)
    setBusy(id)
    const { error } = await supabase.rpc('revoke_free_access', { p_community: community.id, p_profile: id })
    setBusy(null)
    if (error) return setErro('Não foi possível tirar o acesso agora. Tente de novo.')
    setAviso(`O acesso gratuito de ${nome} foi retirado.`)
    void carregar()
  }

  return (
    <section className="free-access" aria-labelledby="free-access-title">
      <h3 id="free-access-title">Pacientes com acesso gratuito</h3>
      <p className="home-muted">
        Procure a paciente pelo nome e libere o Círcula 100% grátis, com tudo liberado. Ela não recebe cobrança e não
        precisa de código. Só aparecem aqui as mulheres que já entraram na sua comunidade.
      </p>

      <label className="help-search free-access-search">
        <span className="help-search-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
        </span>
        <input
          type="text"
          inputMode="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Procurar usuária pelo nome…"
          aria-label="Procurar usuária pelo nome"
          autoComplete="off"
        />
      </label>

      {busca.trim().length >= 2 && (
        <ul className="free-access-list">
          {achadas.length === 0 && <li className="home-muted">Ninguém com esse nome na comunidade.</li>}
          {achadas.map((p) => {
            const nome = p.full_name ?? 'Membro'
            const ja = liberadas.has(p.id)
            return (
              <li key={p.id} className="free-access-row">
                <span className="free-access-avatar" aria-hidden="true">
                  {p.avatar_url ? <img src={p.avatar_url} alt="" loading="lazy" /> : nome.charAt(0).toUpperCase()}
                </span>
                <span className="free-access-name">{nome}</span>
                {ja ? (
                  <span className="free-access-tag">Já liberada</span>
                ) : (
                  <button type="button" className="water-primary free-access-btn" disabled={busy === p.id} onClick={() => void liberar(p.id, nome)}>
                    {busy === p.id ? 'Liberando…' : 'Dar acesso grátis'}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {aviso && (
        <p className="free-access-ok" role="status">
          {aviso}
        </p>
      )}
      {erro && (
        <p className="auth-error" role="alert">
          {erro}
        </p>
      )}

      <h4 className="free-access-subtitle">Quem tem acesso gratuito ({lista?.length ?? 0})</h4>
      {lista === null ? (
        <p className="home-muted">Carregando…</p>
      ) : lista.length === 0 ? (
        <p className="home-muted">Ninguém com acesso gratuito ainda.</p>
      ) : (
        <ul className="free-access-list">
          {lista.map((l) => {
            const nome = l.full_name ?? 'Membro'
            return (
              <li key={l.profile_id} className="free-access-row">
                <span className="free-access-avatar" aria-hidden="true">
                  {l.avatar_url ? <img src={l.avatar_url} alt="" loading="lazy" /> : nome.charAt(0).toUpperCase()}
                </span>
                <span className="free-access-name">
                  {nome}
                  <small>
                    desde {new Date(l.granted_at).toLocaleDateString('pt-BR')}
                    {l.granted_by_name ? ` · por ${l.granted_by_name.split(' ')[0]}` : ''}
                  </small>
                </span>
                <button type="button" className="agenda-danger free-access-btn" disabled={busy === l.profile_id} onClick={() => void tirar(l.profile_id, nome)}>
                  Tirar acesso
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
