// Display formats set in Administration › Localisation.
export const LOC = { lang: 'English', df: 'DD Mon YYYY', nf: 'Indian (1,00,000)' }
const nl = () => (LOC.nf.startsWith('Indian') ? 'en-IN' : 'en-US')
export const inr = (n) => '₹' + Math.round(n || 0).toLocaleString(nl())
export const fmtN = (n) => Math.round(n || 0).toLocaleString(nl())
export const pct = (v) => (v == null ? '—' : `${v}%`)
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
export const fT = (d) =>
  new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
export const fD = (d) => {
  const x = new Date(d)
  const p = (n) => String(n).padStart(2, '0')
  if (LOC.df === 'DD/MM/YYYY') return `${p(x.getDate())}/${p(x.getMonth() + 1)}/${x.getFullYear()}`
  if (LOC.df === 'YYYY-MM-DD') return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`
  return x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}
export const clock = (d = new Date()) => d.toLocaleTimeString('en-IN', { hour12: false })
