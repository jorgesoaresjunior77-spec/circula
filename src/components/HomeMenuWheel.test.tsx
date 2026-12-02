import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { HomeMenuWheel } from './HomeMenuWheel'

describe('HomeMenuWheel — menu vertical contínuo', () => {
  afterEach(() => cleanup())

  it('mostra os cards na ordem (Minha Casa primeiro) e cada um abre o seu destino', () => {
    const onNavigate = vi.fn()
    render(<HomeMenuWheel onNavigate={onNavigate} />)
        const buttons = screen.getAllByRole('button')
    expect(buttons.map((b) => b.textContent)).toEqual([
      'Minha Casa',
      'Dicas de leitura',
      'Respiração',
      'Playlist',
      'Wellness',
      'Séries e Filmes',
      'Dicas de Viagem',
      'Rachei',
    ])
    buttons.forEach((b) => fireEvent.click(b))
    expect(onNavigate.mock.calls.map((c) => c[0])).toEqual(['casa', 'leitura', 'respiracao', 'playlist', 'wellness', 'series', 'viagens', 'rachei'])
  })

  it('cada card tem um ícone (sem foto cadastrada) e o título dentro', () => {
    const { container } = render(<HomeMenuWheel onNavigate={vi.fn()} />)
    expect(container.querySelectorAll('.wheel-card img')).toHaveLength(0)
    expect(container.querySelectorAll('.wheel-photo-icon svg')).toHaveLength(8)
    expect(container.querySelectorAll('.wheel-card .wheel-title')).toHaveLength(8)
  })
  it('o Carro em Dia aparece na posição do Painel e abre a central; desativado, some', () => {
    const settings = { ativo: true, titulo: 'Carro em Dia', subtitulo: '', icone: 'carro', ordem: 1, teaser: '', tempo_resposta: '', lembrete_dias: 3, imagem: null, imagem_alt: null }
    const onNavigate = vi.fn()
    const { rerender } = render(<HomeMenuWheel onNavigate={onNavigate} carro={settings} />)
    const nomes = screen.getAllByRole('button').map((b) => b.textContent)
    expect(nomes[1]).toBe('Minha Casa')
    expect(nomes[2]).toBe('Carro em Dia')
    fireEvent.click(screen.getAllByRole('button')[2])
    expect(onNavigate).toHaveBeenCalledWith('carro')
    rerender(<HomeMenuWheel onNavigate={onNavigate} carro={{ ...settings, ativo: false }} />)
    expect(screen.queryByText('Carro em Dia')).toBeNull()
  })
})
