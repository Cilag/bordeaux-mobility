import katex from 'katex'
import 'katex/dist/katex.min.css'

// Rend une formule LaTeX avec KaTeX (HTML statique, pas de script injecté :
// trust=false par défaut, \href & co désactivés). Une formule invalide
// s'affiche en rouge au lieu de casser la page (throwOnError: false).
export default function MathFormula({ tex, display = false, className = '' }) {
  if (!tex) return null
  const html = katex.renderToString(tex, { displayMode: display, throwOnError: false, output: 'html' })
  // HTML généré par KaTeX à partir de nos propres formules (aucune donnée utilisateur).
  return <span className={`math ${className}`} dangerouslySetInnerHTML={{ __html: html }} />
}
