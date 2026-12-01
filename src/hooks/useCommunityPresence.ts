import { useEffect, useState } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

// Presença em tempo real (Supabase Realtime Presence) — conta quantas
// pessoas da comunidade estão com o app aberto agora. 100% client-side:
// nenhuma tabela, policy ou migration nova, só um canal efêmero por
// comunidade. useCommunityPresence(null, null) não entra em canal nenhum.
//
// 01/12/2026: antes só contava quem estava com a tela Início aberta (o canal
// vivia dentro do banner). Agora o Dashboard também chama o hook, então a
// pessoa conta enquanto estiver em qualquer tela do app. Cada pessoa conta
// uma vez só (a chave é o perfil), mesmo com o app aberto em dois aparelhos.
// O canal é compartilhado: várias chamadas do hook usam o mesmo canal.

interface Shared {
  channel: RealtimeChannel
  count: number
  users: number
  listeners: Set<(n: number) => void>
}

const shared = new Map<string, Shared>()

function join(communityId: string, profileId: string, listener: (n: number) => void): () => void {
  const key = `${communityId}:${profileId}`
  let s = shared.get(key)
  if (!s) {
    const channel = supabase.channel(`presence-community-${communityId}`, {
      config: { presence: { key: profileId } },
    })
    const entry: Shared = { channel, count: 0, users: 0, listeners: new Set() }
    channel
      .on('presence', { event: 'sync' }, () => {
        entry.count = Object.keys(channel.presenceState()).length
        entry.listeners.forEach((l) => l(entry.count))
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void channel.track({ online_at: new Date().toISOString() })
        }
      })
    shared.set(key, entry)
    s = entry
  }
  s.users += 1
  s.listeners.add(listener)
  listener(s.count)
  const entry = s
  return () => {
    entry.listeners.delete(listener)
    entry.users -= 1
    if (entry.users <= 0) {
      shared.delete(key)
      void supabase.removeChannel(entry.channel)
    }
  }
}

export function useCommunityPresence(communityId: string | null, profileId: string | null) {
  const [onlineCount, setOnlineCount] = useState(0)

  useEffect(() => {
    if (!communityId || !profileId) {
      setOnlineCount(0)
      return
    }
    return join(communityId, profileId, setOnlineCount)
  }, [communityId, profileId])

  return onlineCount
}
