import { useState } from 'react'
import type { FormEvent } from 'react'
import type { AddMemberResult } from '../types/community'

interface AddMemberFormProps {
  /** Celular de login da membro (DDD + número). */
  onAdd: (phone: string) => Promise<AddMemberResult>
}

export function AddMemberForm({ onAdd }: AddMemberFormProps) {
  const [phone, setPhone] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  )

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setLoading(true)
    setMessage(null)

    const result = await onAdd(phone)

    setLoading(false)

    switch (result.status) {
      case 'success':
        setMessage({
          type: 'success',
          text: `${result.fullName ?? 'Participante'} foi adicionada à comunidade.`,
        })
        setPhone('')
        break
      case 'already_member':
        setMessage({ type: 'error', text: 'Essa mulher já faz parte desta comunidade.' })
        break
      case 'not_found':
        setMessage({
          type: 'error',
          text: 'Não encontramos nenhuma conta com esse celular no Círcula.',
        })
        break
      case 'error':
        setMessage({ type: 'error', text: 'Não foi possível adicionar agora. Tente novamente.' })
        break
    }
  }

  return (
    <section className="community-card community-pro-form">
      <h3>Adicionar mulher</h3>

      <form onSubmit={handleSubmit}>
        <label htmlFor="member-phone">Celular (o login dela)</label>
        <input
          id="member-phone"
          type="tel"
          inputMode="tel"
          placeholder="(51) 99999-9999"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          required
        />

        {message && (
          <p className={message.type === 'success' ? 'auth-success' : 'auth-error'}>
            {message.text}
          </p>
        )}

        <button type="submit" disabled={loading || phone.replace(/[^0-9]/g, '').length < 10}>
          {loading ? 'Buscando...' : 'Adicionar'}
        </button>
      </form>
    </section>
  )
}
