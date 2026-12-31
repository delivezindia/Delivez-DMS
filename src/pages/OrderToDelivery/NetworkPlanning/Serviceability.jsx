import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS, STATIONS, stationOfPin } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Chip, Field, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { CARGOC, NETPLAN, RAD, SUSPEND_REASONS, VEHC, addrTest, inPoly, kmOf, polyOf, radOf, svc } from './services/networkPlan.js'
import { USE_API } from '@/config/env.js'
import { LiveServiceability } from './components/LiveNetwork.jsx'

function SampleServiceability({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const { pin } = NETPLAN
  const setPin = (v) => { NETPLAN.pin = v; bump() }
  const [cg, setCg] = useState('gen')
  const [vh, setVh] = useState('Two-wheeler')
  const [addr, setAddr] = useState('')
  const r = svc(pin)
  const k = r.k
  const cargo = CARGOC.find((c) => c[0] === cg)
  const vOk = !cargo[2] || cargo[2].includes(vh)
  const wOk = !(vh === 'Two-wheeler' && ['od', 'dg'].includes(cg))

  const aPin = (addr.match(/\b[1-9]\d{5}\b/) || [''])[0]
  const aStn = aPin && stationOfPin(aPin)
  const aIQ = aStn && addrTest(addr, aStn)
  const suspended = Object.entries(NETPLAN.pinBlk)

  const suspend = () => {
    NETPLAN.pinBlk[pin] = SUSPEND_REASONS[Math.floor(Math.random() * SUSPEND_REASONS.length)]
    bump()
    toast(`${pin} suspended · new orders will fail validation`)
  }
  const resume = (p) => {
    delete NETPLAN.pinBlk[p]
    bump()
    toast(`${p} live again`)
  }
  const toggleZone = () => {
    if (NETPLAN.zoneOff[k]) delete NETPLAN.zoneOff[k]
    else NETPLAN.zoneOff[k] = Date.now()
    bump()
    toast(`${STATIONS[k].name} zone ${NETPLAN.zoneOff[k] ? 'disabled' : 'enabled'}`)
  }
  const pinField = <Field label="PIN code"><input className={inputCls} maxLength={6} inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.trim())} /></Field>

  return (
    <>
      <PageHead title="Serviceability engine" sub="Checks a PIN code against station coverage, the delivery radius around each station and service availability. Suspend a PIN to stop new orders there." />
      <Card title="Zone rules">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-x-3">
          {pinField}
          <Field label={`Delivery radius${k ? ` · ${STATIONS[k].name}` : ''}`}>
            <input type="range" min={2} max={20} className="accent-ink" disabled={!k || readOnly} value={k ? radOf(k) : RAD} onChange={(e) => { NETPLAN.rad[k] = +e.target.value; bump() }} />
            <small className="text-ink">{k ? radOf(k) : RAD} km</small>
          </Field>
          <Field label="Cargo category"><select className={inputCls} value={cg} onChange={(e) => setCg(e.target.value)}>{CARGOC.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Vehicle"><select className={inputCls} value={vh} onChange={(e) => setVh(e.target.value)}>{VEHC.map((v) => <option key={v}>{v}</option>)}</select></Field>
        </div>
        {k && (
          <>
            <p className="my-2.5">
              {cargo[1]} by {vh.toLowerCase()} to {pin}:{' '}
              {r.ok && vOk && wOk ? <Badge tone="g">Allowed</Badge> : <><Badge tone="r">Not allowed</Badge> <small>{!r.ok ? 'PIN suspended or zone disabled' : !vOk ? `Needs ${cargo[2].join(' or ')}` : 'Too large or hazardous for a two-wheeler'}</small></>}
            </p>
            <Table cols={['Service', 'Status', '']}>
              {r.L.map(([s, on, note]) => (
                <tr key={s}>
                  <Td>{s}</Td>
                  <Td>{on ? <Badge tone="g">On</Badge> : <><Badge tone="r">Off</Badge> <small>{note}</small></>}</Td>
                  <Td>{!readOnly && <LinkBtn onClick={() => { const key = `${pin}|${s}`; if (NETPLAN.svcR[key]) delete NETPLAN.svcR[key]; else NETPLAN.svcR[key] = Date.now(); bump() }}>{NETPLAN.svcR[`${pin}|${s}`] ? 'Lift restriction' : 'Restrict'}</LinkBtn>}</Td>
                </tr>
              ))}
            </Table>
            {!readOnly && <Button small className="mt-2.5" variant={NETPLAN.zoneOff[k] ? 'primary' : 'red'} onClick={toggleZone}>{NETPLAN.zoneOff[k] ? 'Enable zone' : 'Disable zone'} {STATIONS[k].name}</Button>}
            <p className="mt-2 text-[13.5px] text-muted">Polygon ({polyOf(k).length} points): {polyOf(k).map((p) => p.map((x) => x.toFixed(3)).join(', ')).join(' · ')}</p>
          </>
        )}
      </Card>
      <Card title="Test an address">
        <Field label="Address with PIN"><input className={inputCls} placeholder="e.g. 12, 5th Cross, Koramangala 5th Block 560034" value={addr} onChange={(e) => setAddr(e.target.value)} /></Field>
        {addr &&
          (aIQ ? (
            <p>
              {STATIONS[aStn].name} · score {aIQ.sc}/100 · {aIQ.lat}, {aIQ.lng} · {inPoly([aIQ.lat, aIQ.lng], polyOf(aStn)) ? <span className="text-ok">inside service polygon</span> : <span className="text-accent">outside service polygon</span>} · {kmOf(aPin, aStn)} km of {radOf(aStn)} km radius
            </p>
          ) : (
            <p className="text-accent">No serviceable PIN in that address</p>
          ))}
      </Card>
      <Card title="Check a PIN code">
        <div className="max-w-[220px]">{pinField}</div>
        {k ? (
          <>
            <p className="mb-1.5 mt-3">
              {r.ok ? <Badge tone="g">Serviceable</Badge> : <Badge tone="r">Suspended</Badge>} · {STATIONS[k].name}, {STATIONS[k].cn} · {r.km} km from station · {r.inR ? `inside the ${RAD} km geofence` : <span className="font-semibold text-accent">outside the {RAD} km geofence</span>}
            </p>
            <Table cols={['Service', 'Available', 'Note']}>
              {r.L.map(([s, on, note]) => <tr key={s}><Td>{s}</Td><Td>{on ? <Badge tone="g">Yes</Badge> : <Badge tone="r">No</Badge>}</Td><Td><small>{note}</small></Td></tr>)}
            </Table>
            {!readOnly && (
              <div className="mt-2.5 flex gap-2">
                {r.blk ? <Button onClick={() => resume(pin)}>Resume service</Button> : <Button variant="red" onClick={suspend}>Suspend this PIN</Button>}
              </div>
            )}
          </>
        ) : (
          <p className="text-accent">{r.why}</p>
        )}
      </Card>
      <Card title="Coverage">
        <Table cols={['Station', 'PIN codes', 'Geofence', 'Same day', 'Status']}>
          {stations.map((s) => (
            <tr key={s}>
              <Td>{STATIONS[s].name}, {STATIONS[s].cn}</Td>
              <Td>{STATIONS[s].pins.map((p, i) => <span key={p}>{i > 0 && ', '}<LinkBtn onClick={() => setPin(p)} className="font-mono">{p}</LinkBtn>{NETPLAN.pinBlk[p] && <> <Chip>Off</Chip></>}</span>)}</Td>
              <Td>{RAD} km radius</Td>
              <Td>{Object.values(FCS).some((f) => f.city === STATIONS[s].city) ? 'Yes' : 'No'}</Td>
              <Td>{STATIONS[s].pins.some((p) => NETPLAN.pinBlk[p]) ? <Badge tone="y">Partly suspended</Badge> : <Badge tone="g">Live</Badge>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      {suspended.length > 0 && (
        <Card title="Suspended PIN codes">
          <Table cols={['PIN', 'Reason', '']}>
            {suspended.map(([p, why]) => (
              <tr key={p}><Td className="font-mono">{p}</Td><Td>{why}</Td><Td>{!readOnly && <Button small onClick={() => resume(p)}>Resume</Button>}</Td></tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  )
}

// API mode: live data from the DMS backend (Network planning service); otherwise the reference sample.
export default function Serviceability(props) {
  return USE_API ? <LiveServiceability {...props} /> : <SampleServiceability {...props} />
}
