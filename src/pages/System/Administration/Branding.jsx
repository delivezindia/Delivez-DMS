import { useNetwork } from '@/hooks/useNetwork.js'
import { THEME, THEMES } from '@/data/admin.js'
import BrandLogo from '@/components/common/BrandLogo.jsx'
import { Card, Grid, PageHead, Table, Td, useToast } from '@/components/ui'
import { TPL, setTheme } from './services/admin.js'
import { AdTabs, say } from './components/shared.jsx'

/* ---------- Branding (artifact ad-brand) ---------- */
export default function Branding({ readOnly }) {
  useNetwork()
  const toast = useToast()
  return (
    <>
      <AdTabs />
      <PageHead title="Branding" sub="Only the official logo and approved themes and templates can be used." />
      <Grid>
        <Card title="Official logo">
          <div className="flex flex-wrap items-center gap-[18px]">
            <div><BrandLogo compact /><p className="mt-2 text-[13.5px] text-muted">Main logo</p></div>
            <div className="rounded-[10px] bg-[#111] px-4 pb-1.5 pt-3.5"><BrandLogo dark /><p className="mt-2 text-[13.5px] text-[#bbb]">DMS sub-logo</p></div>
          </div>
          <p className="mt-2 text-[13.5px] text-muted">Yellow #FFCC00, red #D40511 and black. Logo files are locked. Changes go through the brand team.</p>
        </Card>
        <Card title="Approved theme">
          <div className="grid gap-2">
            {THEMES.map((t) => <label key={t} className="flex items-center gap-2 text-[14.5px]"><input type="radio" name="thm" value={t} disabled={readOnly} checked={THEME.th === t} onChange={() => say(toast, setTheme(t))} /> {t}</label>)}
          </div>
          <div className="mt-2 flex gap-2">{['#FFCC00', '#D40511', '#111'].map((c) => <span key={c} className="inline-block size-[34px] rounded-lg border border-line" style={{ background: c }} />)}</div>
        </Card>
      </Grid>
      <Card title="Templates">
        <Table cols={['Template', 'Approved version']}>{TPL.map(([n, v]) => <tr key={n}><Td>{n}</Td><Td>{v}</Td></tr>)}</Table>
      </Card>
    </>
  )
}
