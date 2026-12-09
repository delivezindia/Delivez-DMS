import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, Chip, Empty, Field, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { fo } from '@/data/hub.js'
import { PRIV, PRIV_F, PRIV_ROLES, REVEALS, REV_MIN, REV_WHY, mName, mPh, privOf, privSet, reveal, revealed, stnLabel } from './services/security.js'
import { say, useMe } from './components/shared.jsx'

/* ---------- Data privacy ---------- */
export default function DataPrivacy({ readOnly }) {
  useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [why, setWhy] = useState('')
  const o = q.trim() ? fo(q.trim().toUpperCase()) : null
  const p = privOf(role)
  const open = o && revealed(o, by)
  return (
    <>
      <PageHead title="Data privacy" sub="Customer names, phones and addresses are masked by role. Revealing a masked field is logged with the reason, in line with the DPDP Act 2023." />
      <Card title="What each role sees">
        <Table cols={['Role', ...PRIV_F.map((f) => f[1])]}>
          {PRIV_ROLES.map(([r, l]) => <tr key={r} className={r === role ? 'bg-brand/10' : ''}><Td>{l}{r === role && <> <Chip>You</Chip></>}</Td>{PRIV_F.map(([f]) => <Td key={f}><label className="flex items-center gap-2"><input type="checkbox" disabled={readOnly} checked={!!PRIV[r][f]} onChange={(e) => say(toast, privSet(r, f, e.target.checked, by, role))} />{PRIV[r][f] ? 'Visible' : 'Masked'}</label></Td>)}</tr>)}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Roles not listed see masked values. Riders reach customers through masked calling; their app shows the address only while the shipment is out for delivery.</p>
      </Card>
      <Grid cols="g2">
        <Card title="Look up a customer">
          <Field label="AWB or order ID"><input className={inputCls} placeholder="e.g. DZ5020001234" value={q} onChange={(e) => setQ(e.target.value)} /></Field>
          {q.trim() && !o && <p className="mt-2 text-[14px] text-muted">No shipment with that reference</p>}
          {o && (
            <div className="mt-3 grid gap-1 text-[14.5px]">
              <div><b>Name:</b> {p.n || open ? o.cust : mName(o.cust)}</div>
              <div><b>Phone:</b> {p.ph || open ? o.phone : mPh(o.phone)}</div>
              <div><b>Address:</b> {p.ad || open ? `${o.addr}, ${o.pin}` : `${stnLabel(o.stn)} area, ${o.pin}`}</div>
              {!(p.n && p.ph && p.ad) && !open && (
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <Field label="Why do you need it?"><select className={inputCls} value={why} onChange={(e) => setWhy(e.target.value)}><option value="">Choose a reason</option>{REV_WHY.map((w) => <option key={w}>{w}</option>)}</select></Field>
                  <Button onClick={() => say(toast, reveal(o, by, why))}>Reveal for {REV_MIN} min</Button>
                </div>
              )}
              {open && <small className="text-muted">Revealed · logged in the audit trail</small>}
            </div>
          )}
        </Card>
        <Card title="Retention and rights">
          <Table cols={['Data', 'Rule']}>
            {[['Customer personal data', '180 days after delivery, then anonymised'], ['POD photos', 'Kept 180 days, then deleted'], ['Customer requests (access, correction, erasure)', 'Handled by the Data Protection Officer within 30 days'], ['Exports with personal data', 'Super administrator only, logged in the audit trail']].map(([a, b]) => <tr key={a}><Td>{a}</Td><Td>{b}</Td></tr>)}
          </Table>
        </Card>
      </Grid>
      <Card title="Reveal log">
        {REVEALS.length ? (
          <Table cols={['When', 'Shipment', 'By', 'Reason', 'Access until']}>
            {REVEALS.slice().reverse().slice(0, 30).map((r, i) => <tr key={i}><Td>{fT(r.t)}</Td><Td className="font-mono text-[13px]">{r.awb}</Td><Td>{r.by}</Td><Td>{r.why}</Td><Td>{r.exp > Date.now() ? fT(r.exp) : 'Expired'}</Td></tr>)}
          </Table>
        ) : <Empty>No masked details revealed yet</Empty>}
      </Card>
    </>
  )
}
