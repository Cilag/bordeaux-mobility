import { useMemo, useState } from 'react'
import { downloadCsv } from '../csv'

// Tableau dynamique : tri par colonne, recherche texte, export CSV.
// columns: [{ key, label, align?: 'right', format?: (v, row) => node, zone?: true }]
// Une colonne `zone: true` rend la valeur cliquable → onSelectZone(valeur).
export default function DataTable({ columns, rows, filename = 'export.csv', defaultSort = null, onSelectZone, pageSize = 25 }) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState(defaultSort ?? { key: columns[0]?.key, dir: 'asc' })
  const [limit, setLimit] = useState(pageSize)

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = q
      ? rows.filter((r) => columns.some((c) => String(r[c.key] ?? '').toLowerCase().includes(q)))
      : rows
    const { key, dir } = sort
    const sign = dir === 'asc' ? 1 : -1
    return [...filtered].sort((a, b) => {
      const va = a[key]
      const vb = b[key]
      if (va == null && vb == null) return 0
      if (va == null) return 1 // valeurs manquantes toujours en bas
      if (vb == null) return -1
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * sign
      return String(va).localeCompare(String(vb), 'fr') * sign
    })
  }, [rows, columns, query, sort])

  const toggleSort = (key) => setSort((s) => (
    s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' }
  ))

  if (!rows.length) return <p className="state-msg">Aucune ligne à afficher.</p>

  return (
    <div className="data-table">
      <div className="data-table-tools">
        <input
          type="search"
          placeholder="Rechercher…"
          aria-label="Rechercher dans le tableau"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setLimit(pageSize) }}
        />
        <span className="data-table-count">{visible.length.toLocaleString('fr-FR')} lignes</span>
        <button type="button" onClick={() => downloadCsv(filename, columns, visible)}>Exporter CSV</button>
      </div>
      <div className="data-table-scroll">
        <table>
          <thead>
            <tr>
              {columns.map((c) => {
                const active = sort.key === c.key
                return (
                  <th
                    key={c.key}
                    scope="col"
                    className={c.align === 'right' ? 'num' : undefined}
                    aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                  >
                    <button type="button" onClick={() => toggleSort(c.key)}>
                      {c.label}{active ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {visible.slice(0, limit).map((r, i) => (
              <tr key={`${r[columns[0].key]}-${i}`}>
                {columns.map((c) => {
                  const v = r[c.key]
                  const content = c.format ? c.format(v, r) : (v ?? '—')
                  return (
                    <td key={c.key} className={c.align === 'right' ? 'num' : undefined}>
                      {c.zone && onSelectZone && v && v !== '—'
                        ? <button type="button" className="link-btn" onClick={() => onSelectZone(v)}>{content}</button>
                        : content}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {visible.length > limit && (
        <button type="button" className="data-table-more" onClick={() => setLimit((l) => l + pageSize)}>
          Afficher {Math.min(pageSize, visible.length - limit)} lignes de plus
        </button>
      )}
    </div>
  )
}
