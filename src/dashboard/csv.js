// Export CSV compatible Excel FR : séparateur « ; », BOM UTF-8, décimales « , ».
function cell(v) {
  if (v == null) return ''
  let s = typeof v === 'number' ? String(v).replace('.', ',') : String(v)
  if (/[";\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`
  return s
}

export function toCsv(columns, rows) {
  const head = columns.map((c) => cell(c.label)).join(';')
  const body = rows.map((r) => columns.map((c) => cell(r[c.key])).join(';'))
  return '﻿' + [head, ...body].join('\r\n')
}

export function downloadCsv(filename, columns, rows) {
  const blob = new Blob([toCsv(columns, rows)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
