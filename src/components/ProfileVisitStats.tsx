import { useFollow, useMyVisitTotals, useRecentVisitors } from '../hooks/useFollow'
import { openProfile } from '../lib/appNavigate'

// No perfil da própria membro: quantas pessoas visitaram o perfil hoje, nos
// últimos 7 dias e nos últimos 30, e quantas a seguem.
export function ProfileVisitStats({ profileId }: { profileId: string }) {
  const totals = useMyVisitTotals()
  const { followers } = useFollow(null, profileId)
  const items = [
    { label: 'visitas hoje', value: totals?.today },
    { label: 'na semana', value: totals?.week },
    { label: 'no mês', value: totals?.month },
    { label: followers === 1 ? 'seguidora' : 'seguidoras', value: followers },
  ]
  const recentes = useRecentVisitors()
  return (
    <>
      <div className="profile-visit-stats" aria-label="Visitas ao seu perfil">
        {items.map((it) => (
          <div key={it.label} className="profile-visit-stat">
            <strong>{it.value ?? '–'}</strong>
            <span>{it.label}</span>
          </div>
        ))}
      </div>
      {/* 01/12/2026: quem visitou nas últimas 24 horas, só com a foto (como no Orkut). */}
      {recentes && recentes.length > 0 && (
        <div className="profile-visitors" aria-label="Quem visitou o seu perfil nas últimas 24 horas">
          <p className="profile-visitors-title">Visitaram o seu perfil nas últimas 24 horas</p>
          <ul>
            {recentes.map((v) => (
              <li key={v.visitor_id}>
                <button
                  type="button"
                  className="profile-visitors-btn"
                  title={v.full_name ?? undefined}
                  aria-label={`Ver o perfil de ${v.full_name ?? 'quem visitou'}`}
                  onClick={() => openProfile(v.visitor_id)}
                >
                  {v.avatar_url ? (
                    <img loading="lazy" decoding="async" src={v.avatar_url} alt="" />
                  ) : (
                    <span className="profile-visitors-inicial" aria-hidden="true">
                      {(v.full_name ?? '?').trim().charAt(0).toUpperCase()}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}
