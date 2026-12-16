import { useNavigate } from 'react-router-dom'
import { bump } from '@/data/store.js'
import { Button, Card, Grid, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { GOVC, GO_UI, TYPES, go, goVc, newForm } from './services/go.js'
import { GoHead, GoSum, KV, useGo } from './components/parts.jsx'
import { say } from './components/shared.jsx'

/* ---------- Booking details ---------- */
export default function BookingDetails({ readOnly }) {
  const { b } = useGo()
  const toast = useToast()
  const navigate = useNavigate()
  const f = (GO_UI.f ??= newForm())
  const set = (k, v) => { f[k] = v; bump() }
  const vc = goVc(f.vc)
  const over = +f.kg > vc[2]
  const create = () => {
    const r = go.create(f)
    say(toast, r)
    if (r.id) navigate('/delivez-go/driver-allocation')
  }
  const fld = (l, el) => <label className="flex flex-col gap-1 text-[13px] text-muted">{l}{el}</label>
  return (
    <>
      <GoHead title="Booking details" sub="Vehicle category, pickup, drops and payload for each booking." b={b} />
      <Grid>
        <Card title={b.id}>
          <GoSum b={b} />
          <KV rows={[
            ['Customer', b.cust], ['Mode', b.mode === 'Scheduled' ? `Scheduled for ${fT(b.at)}` : 'Instant'], ['Vehicle category', goVc(b.vc)[1]], ['Pickup', b.pu],
            ['Drops', <span key="d">{b.drops.map((d, i) => <span key={i}>{i > 0 && <br />}{i + 1}. {d}</span>)}</span>], ['Trip type', b.ty], ['Payload', `${b.kg} kg`],
            ['Driver and vehicle', b.drv ? `${b.drv} · ${b.veh}` : 'Not allocated'],
          ]} />
        </Card>
        {!readOnly && (
          <Card title="New booking">
            <div className="grid gap-2.5 sm:grid-cols-2">
              {fld('Customer', <input className={inputCls} value={f.cust} onChange={(e) => set('cust', e.target.value)} />)}
              {fld('Mode', <select className={inputCls} value={f.mode} onChange={(e) => set('mode', e.target.value)}>{['Instant', 'Scheduled'].map((x) => <option key={x}>{x}</option>)}</select>)}
              {fld('Vehicle category', <select className={inputCls} value={f.vc} onChange={(e) => set('vc', e.target.value)}>{GOVC.map((v) => <option key={v[0]} value={v[0]}>{v[1]} · up to {v[2]} kg</option>)}</select>)}
              {fld('Payload (kg)', <input type="number" min="1" className={inputCls} value={f.kg} onChange={(e) => set('kg', e.target.value)} />)}
              {fld('Pickup', <input className={inputCls} value={f.pu} onChange={(e) => set('pu', e.target.value)} />)}
              {fld('Drops (comma separated)', <input className={inputCls} value={f.drops} onChange={(e) => set('drops', e.target.value)} />)}
              {fld('Trip type', <select className={inputCls} value={f.ty} onChange={(e) => set('ty', e.target.value)}>{TYPES.map((x) => <option key={x}>{x}</option>)}</select>)}
            </div>
            {over && <p className="mt-2 font-semibold text-accent">{f.kg} kg is over the {vc[1]} limit of {vc[2]} kg</p>}
            <Button variant="yellow" className="mt-3" onClick={create}>Create booking</Button>
          </Card>
        )}
      </Grid>
    </>
  )
}
