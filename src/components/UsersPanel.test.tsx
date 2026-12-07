import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { UsersPanel } from './UsersPanel'
import { supabase } from '../lib/supabase'

vi.mock('../lib/supabase', () => ({ supabase: { rpc: vi.fn(), functions: { invoke: vi.fn() } } }))

const base = { avatar_url: null, birth_date: null, plano_detalhe: null, pediu_paciente: false }
const LISTA = [
  { ...base, profile_id: 'a', full_name: 'Ana Sem Plano', plano: 'Sem plano' },
  { ...base, profile_id: 'b', full_name: 'Bia Liberada', plano: 'Acesso grátis' },
  { ...base, profile_id: 'c', full_name: 'Cris Assinante', plano: 'Premium' },
]

describe('Painel → Usuárias: dar ou tirar o Premium', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('cada mulher tem o botão certo, e dar o Premium usa a liberação grátis', async () => {
    vi.mocked(supabase.rpc).mockImplementation(((name: string) =>
      Promise.resolve({ data: name === 'list_community_users' ? LISTA : null, error: null })) as never)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<UsersPanel communityId="com" />)
    await screen.findByText('Ana Sem Plano')
    expect(screen.getAllByRole('button', { name: 'Dar Premium (acesso total)' })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Tirar acesso total' })).toBeInTheDocument()
    expect(screen.getByText('Paga o Premium')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Dar Premium (acesso total)' }))
    await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('grant_free_access', { p_community: 'com', p_profile: 'a' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tirar acesso total' }))
    await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('revoke_free_access', { p_community: 'com', p_profile: 'b' }))
  })

  it('a profissional exclui a usuária: pede confirmação e chama a função delete-member', async () => {
    vi.mocked(supabase.rpc).mockImplementation(((name: string) =>
      Promise.resolve({ data: name === 'list_community_users' ? LISTA : null, error: null })) as never)
    vi.mocked(supabase.functions.invoke).mockResolvedValue({ data: { ok: true }, error: null } as never)
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<UsersPanel communityId="com" />)
    await screen.findByText('Ana Sem Plano')
    expect(screen.getAllByRole('button', { name: 'Excluir usuária' })).toHaveLength(3)

    fireEvent.click(screen.getAllByRole('button', { name: 'Excluir usuária' })[0])
    expect(supabase.functions.invoke).not.toHaveBeenCalled()

    confirmSpy.mockReturnValue(true)
    fireEvent.click(screen.getAllByRole('button', { name: 'Excluir usuária' })[0])
    await waitFor(() =>
      expect(supabase.functions.invoke).toHaveBeenCalledWith('delete-member', { body: { communityId: 'com', profileId: 'a' } }),
    )
    expect(await screen.findByText('Ana Sem Plano foi excluída.')).toBeInTheDocument()
  })
})
