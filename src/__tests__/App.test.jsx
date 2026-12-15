import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'

// Les pages de rubrique sont lourdes (carte + chargement) : on les mocke pour
// tester le routage seul.
vi.mock('../categories/CategoryPage', async () => {
  const { useParams } = await import('react-router-dom')
  function CategoryPageMock() {
    return <div>RUBRIQUE {useParams().id}</div>
  }
  return { default: CategoryPageMock }
})

describe('App routing', () => {
  it("affiche l'accueil sur / sans charger de rubrique", () => {
    render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/métropole bordelaise/i)
    expect(screen.queryByText(/RUBRIQUE/)).not.toBeInTheDocument()
  })

  it('ouvre une rubrique sur /categorie/:id', () => {
    render(<MemoryRouter initialEntries={['/categorie/velo']}><App /></MemoryRouter>)
    expect(screen.getByText('RUBRIQUE velo')).toBeInTheDocument()
  })

  it('redirige les anciennes URL /dashboard/:domaine vers la rubrique équivalente', () => {
    render(<MemoryRouter initialEntries={['/dashboard/stationnement']}><App /></MemoryRouter>)
    expect(screen.getByText('RUBRIQUE stationnement')).toBeInTheDocument()
  })

  it("renvoie les routes inconnues vers l'accueil", () => {
    render(<MemoryRouter initialEntries={['/live']}><App /></MemoryRouter>)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/métropole bordelaise/i)
  })
})
