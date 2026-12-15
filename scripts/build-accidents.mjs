#!/usr/bin/env node
// Génère l'instantané de secours des accidents : public/data/accidents/<annee>.json
// (utilisé par le site si la fonction /api/accidents ou data.gouv.fr est indisponible).
//
//   npm run build:accidents            → toutes les années publiées depuis 2020
//   npm run build:accidents -- 2024    → une seule année
//
// À lancer depuis un poste qui accède à data.gouv.fr. Aucune clé requise.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  DATAGOUV_DATASET_ID, buildAccidents, pickResources, availableYears, yearUpdatedAt,
} from '../src/datasets/accidents/baac.js'

const OUT = join(process.cwd(), 'public', 'data', 'accidents')

async function text(url) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`HTTP ${r.status} — ${url}`)
  return r.text()
}

const dataset = JSON.parse(await text(`https://www.data.gouv.fr/api/1/datasets/${DATAGOUV_DATASET_ID}/`))
const asked = process.argv.slice(2).map(Number).filter(Boolean)
const years = asked.length ? asked : availableYears(dataset)
await mkdir(OUT, { recursive: true })

for (const annee of years) {
  const urls = pickResources(dataset, annee)
  if (!urls) { console.warn(`${annee} : fichiers non publiés, ignoré`); continue }
  const t0 = Date.now()
  const [caracteristiques, vehicules, usagers] = await Promise.all([
    text(urls.caracteristiques), text(urls.vehicules), text(urls.usagers),
  ])
  const out = buildAccidents({ caracteristiques, vehicules, usagers }, annee)
  const file = join(OUT, `${annee}.json`)
  await writeFile(file, JSON.stringify({ ...out, source: urls.caracteristiques, miseAJour: yearUpdatedAt(dataset, annee), generatedAt: new Date().toISOString() }))
  const tues = out.accidents.reduce((s, a) => s + a.tues, 0)
  console.log(`${annee} : ${out.accidents.length} accidents, ${tues} tués → ${file} (${Date.now() - t0} ms)`)
}
