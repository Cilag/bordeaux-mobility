import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CATEGORIES, entriesForCategory, categoryById } from '../../categories/categories'
import { REGISTRY } from '../../datasets/registry'
import { initialState } from '../../dashboard/dashboardReducer'
import AppHeader from '../../layout/AppHeader'
import HomePage from '../../home/HomePage'

describe('rubriques', () => {
  it('classe chaque jeu du registre dans exactement une rubrique', () => {
    const ids = CATEGORIES.flatMap((c) => c.datasets ?? [])
    expect(new Set(ids).size).toBe(ids.length)
    expect([...ids].sort()).toEqual(REGISTRY.map((e) => e.id).sort())
  })

  it('ne référence que des jeux existants', () => {
    for (const c of CATEGORIES.filter((c) => c.datasets)) {
      expect(entriesForCategory(c)).toHaveLength(c.datasets.length)
    }
  })

  it('désactive les référentiels lourds de la rubrique seulement', () => {
    expect(initialState(categoryById('transports')).filters.disabledIds).toEqual(['lignes-tbm-tracees'])
    expect(initialState(categoryById('stationnement')).filters.disabledIds).toEqual([])
    expect(initialState(categoryById('trafic')).filters.disabledIds.sort()).toEqual(['carrefours-routiers', 'filaire-voirie'])
  })
})

describe('AppHeader', () => {
  it('affiche un onglet par rubrique et marque la rubrique active', () => {
    render(<MemoryRouter><AppHeader active="velo" /></MemoryRouter>)
    const tabs = screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/categorie/'))
    expect(tabs).toHaveLength(CATEGORIES.length)
    expect(screen.getByRole('link', { name: /Vélo & VCub/ })).toHaveClass('active')
    expect(screen.getByRole('link', { name: /Stationnement/ })).not.toHaveClass('active')
  })
})

describe('HomePage', () => {
  it('propose une carte par rubrique', () => {
    render(<MemoryRouter><HomePage /></MemoryRouter>)
    const cards = screen.getAllByRole('listitem')
    expect(cards).toHaveLength(CATEGORIES.length)
    const accidents = cards.map((li) => li.querySelector('a')).find((a) => /Sécurité routière/.test(a.textContent))
    expect(accidents).toHaveAttribute('href', '/categorie/accidents')
  })
})
