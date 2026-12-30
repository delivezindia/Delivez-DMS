import { STATIONS } from '@/config/scope.js'
import { fD } from '@/utils/format.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { CR_UI, PATS, SKN, crew, rcEligible, rcPreview, rcPublish } from './services/crew.js'
import { say, useCrew } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveRosterCreation } from './components/LiveCrewTime.jsx'

/* ---------- Roster creation ---------- */
function SampleRosterCreation({ readOnly }) {
  const { stations } = useCrew()
  const toast = useToast()
  const f = (CR_UI.rcf ??= { stn: stations[0], role: 'Rider', pat: 'Rotating weekly', hc: 2, sk: [], wk: 1 })
  if (!stations.includes(f.stn)) f.stn = stations[0]
  const set = (p) => { Object.assign(f, p); bump() }
  if (!f.stn) return <><PageHead title="Roster creation" /><Empty>No hubs in this scope</Empty></>
  const n = crewCount(f)
  const el = rcEligible(f).length
  const P = rcPreview(f)
  const fld = (l, el2) => <label className="flex flex-col gap-1 text-[13px] text-muted">{l}{el2}</label>
  return (
    <>
      <PageHead title="Roster creation" sub="Build next week’s roster from a shift pattern, the skills each shift needs and the headcount required." />
      <Grid>
        <Card title="Roster settings">
          <div className="grid gap-2.5 sm:grid-cols-2">
            {fld('Hub', <select className={inputCls} value={f.stn} onChange={(e) => set({ stn: e.target.value })}>{stations.map((s) => <option key={s} value={s}>{STATIONS[s].name}</option>)}</select>)}
            {fld('Role', <select className={inputCls} value={f.role} onChange={(e) => set({ role: e.target.value, sk: [] })}>{['Rider', 'Sorter', 'Supervisor'].map((r) => <option key={r}>{r}</option>)}</select>)}
            {fld('Shift pattern', <select className={inputCls} value={f.pat} onChange={(e) => set({ pat: e.target.value })}>{Object.keys(PATS).map((p) => <option key={p}>{p}</option>)}</select>)}
            {fld('Headcount per shift', <input type="number" min="1" max="10" className={inputCls} value={f.hc} onChange={(e) => set({ hc: Math.max(1, Math.min(10, +e.target.value || 1)) })} />)}
            {fld('Weeks', <input type="number" min="1" max="4" className={inputCls} value={f.wk} onChange={(e) => set({ wk: Math.max(1, Math.min(4, +e.target.value || 1)) })} />)}
          </div>
          {f.role === 'Rider' && (
            <fieldset className="mt-3"><legend className="mb-1 text-[13px] text-muted">Required skills</legend>
              <div className="flex flex-wrap gap-x-4">{Object.entries(SKN).map(([k, l]) => <label key={k} className="flex items-center gap-1.5 text-[14px]"><input type="checkbox" checked={f.sk.includes(k)} onChange={(e) => set({ sk: e.target.checked ? [...f.sk, k] : f.sk.filter((x) => x !== k) })} />{l}</label>)}</div>
            </fieldset>
          )}
          <p className="mt-3 text-[13.5px] text-muted">{el} of {n} {f.role.toLowerCase()}s are eligible. Employees on approved leave are left off those days.</p>
          {!readOnly && <Button variant="yellow" className="mt-2" disabled={!el} onClick={() => say(toast, rcPublish(f))}>Publish roster</Button>}
        </Card>
        <Card title="Coverage preview">
          <Table empty cols={['Day', 'Morning#', 'Evening#', 'Night#', 'Status']}>
            {P.map((x) => <tr key={x.d}><Td>{fD(x.d)}</Td><Td num>{x.n.M}</Td><Td num>{x.n.E}</Td><Td num>{x.n.N}</Td><Td><Badge tone={x.short ? 'r' : 'g'}>{x.short ? 'Short' : 'Covered'}</Badge></Td></tr>)}
          </Table>
          <p className="mt-2 text-[13.5px] text-muted">Pattern {PATS[f.pat].join(' · ')}, staggered across employees so weekly offs don’t clash.</p>
        </Card>
      </Grid>
    </>
  )
}

const crewCount = (f) => crew().filter((c) => c.stn === f.stn && c.r === f.role).length

// api mode: the live screen (components/LiveCrewTime.jsx); otherwise the reference sample
export default function RosterCreation(props) {
  return USE_API ? <LiveRosterCreation {...props} /> : <SampleRosterCreation {...props} />
}
