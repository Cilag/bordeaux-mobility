import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import DataTable from '../../dashboard/components/DataTable'
import { toCsv } from '../../dashboard/csv'

const columns = [
  { key: 'nom', label: 'Parking' },
  { key: 'commune', label: 'Commune', zone: true },
  { key: 'taux', label: 'Occupation', align: 'right' },
]
const rows = [
  { nom: 'Gambetta', commune: 'Bordeaux', taux: 80 },
  { nom: 'Mériadeck', commune: 'Bordeaux', taux: 95 },
  { nom: 'Pessac Centre', commune: 'Pessac', taux: null },
]
const firstCells = () => screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent)

describe('DataTable', () => {
  it('trie par colonne, valeurs manquantes en bas', async () => {
    render(<DataTable columns={columns} rows={rows} defaultSort={{ key: 'taux', dir: 'desc' }} />)
    expect(firstCells()).toEqual(['Mériadeck', 'Gambetta', 'Pessac Centre'])
    await userEvent.click(screen.getByRole('button', { name: /Occupation/ }))
    expect(firstCells()).toEqual(['Gambetta', 'Mériadeck', 'Pessac Centre'])
  })

  it('filtre par recherche texte', async () => {
    render(<DataTable columns={columns} rows={rows} />)
    await userEvent.type(screen.getByRole('searchbox'), 'pessac')
    expect(firstCells()).toEqual(['Pessac Centre'])
    expect(screen.getByText('1 lignes')).toBeInTheDocument()
  })

  it('un clic sur une commune déclenche le cross-filtering', async () => {
    const onSelectZone = vi.fn()
    render(<DataTable columns={columns} rows={rows} onSelectZone={onSelectZone} />)
    await userEvent.click(screen.getAllByRole('button', { name: 'Pessac' })[0])
    expect(onSelectZone).toHaveBeenCalledWith('Pessac')
  })

  it('toCsv : séparateur ;, décimales à virgule, échappement', () => {
    const csv = toCsv(
      [{ key: 'a', label: 'Nom' }, { key: 'b', label: 'Taux' }],
      [{ a: 'Parc "Sud"; niveau 1', b: 61.25 }, { a: 'X', b: null }],
    )
    expect(csv).toBe('﻿Nom;Taux\r\n"Parc ""Sud""; niveau 1";61,25\r\nX;')
  })
})
