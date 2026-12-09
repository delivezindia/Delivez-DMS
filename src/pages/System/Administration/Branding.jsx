import { useNetwork } from '@/hooks/useNetwork.js'
import { THEME, THEMES } from '@/data/admin.js'
import BrandLogo from '@/components/common/BrandLogo.jsx'
import { Card, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { TPL, setTheme } from './services/admin.js'
import { SA_NOTE, say, useMe } from './components/shared.jsx'

/* ---------- Branding ---------- */
export default function Branding({ readOnly }) {
  useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const ro = readOnly || role !== 'super_admin'
  return (
    <>
      <PageHead title="Branding" sub="Only the official logo and approved themes and templates can be used." />
      <Grid>
        <Card title="Official logo">
          <div className="flex items-center gap-6 rounded-lg bg-white p-4"><BrandLogo /></div>
          <p className="mt-2 text-[13.5px] text-muted">Yellow #FFCC00, red #D40511 and black. Logo files are locked; changes go through the brand team.</p>
        </Card>
        <Card title="Approved theme">
          <div className="grid gap-2">
            {THEMES.map((t) => <label key={t} className="flex items-center gap-2 text-[14.5px]"><input type="radio" name="thm" disabled={ro} checked={THEME.th === t} onChange={() => say(toast, setTheme(t, by, role))} /> {t}</label>)}
          </div>
          <div className="mt-3 flex gap-2">{['#FFCC00', '#D40511', '#111111'].map((c) => <span key={c} className="size-8 rounded-md border border-line" style={{ background: c }} title={c} />)}</div>
          <p className="mt-2 text-[13.5px] text-muted">High contrast darkens secondary text and borders across every screen. {ro && SA_NOTE}</p>
        </Card>
      </Grid>
      <Card title="Templates">
        <Table cols={['Template', 'Approved version']}>{TPL.map(([n, v]) => <tr key={n}><Td>{n}</Td><Td>{v}</Td></tr>)}</Table>
      </Card>
    </>
  )
}
