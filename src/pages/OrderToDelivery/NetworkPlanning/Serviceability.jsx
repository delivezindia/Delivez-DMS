import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS, STATIONS, stationOfPin } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Chip, Empty, Field, Grid, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { addrIQ } from '@/pages/OrderToDelivery/DeliveryManagement/AddressIntelligence.jsx'
import { CARGOC, NETPLAN, RAD, SUSPEND_REASONS, VEHC, inPoly, kmOf, polyOf, radOf, svc } from './services/networkPlan.js'

export default function Serviceability({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const [pin, setPin] = useState('560034')
  const [cg, setCg] = useState('gen')
  const [vh, setVh] = useState('Two-wheeler')
  const [addr, setAddr] = useState('')
  const [reason, setReason] = useState(SUSPEND_REASONS[0])
  const r = svc(pin)
  const k = r.k
  const cargo = CARGOC.find((c) => c[0] === cg)

  let allowed = true
  let why = ''
  if (k) {
    if (!r.ok) [allowed, why] = [false, 'PIN suspended or zone disabled']
    else if (cargo[2] && !cargo[2].includes(vh)) [allowed, why] = [false, `Needs ${cargo[2].join(' or ')}`]
  }

  const aPin = (addr.match(/\b\d{6}\b/) || [''])[0]
  const aStn = aPin && stationOfPin(aPin)
  const aIQ = aStn && addrIQ(addr, aPin)
  const suspended = Object.entries(NETPLAN.pinBlk)

  const togglePin = () => {
    if (NETPLAN.pinBlk[pin]) {
      delete NETPLAN.pinBlk[pin]
      toast(`${pin} live again`)
    } else {
      NETPLAN.pinBlk[pin] = reason
      toast(`${pin} suspended (${reason.toLowerCase()}) · new orders will fail validation`)
    }
    bump()
  }
  const toggleZone = () => {
    if (NETPLAN.zoneOff[k]) delete NETPLAN.zoneOff[k]
    else NETPLAN.zoneOff[k] = Date.now()
    bump()
    toast(`${STATIONS[k].name} zone ${NETPLAN.zoneOff[k] ? 'disabled' : 'enabled'}`)
  }

  return (
    <>
      <PageHead title="Serviceability engine" sub="Checks a PIN code against station coverage, the delivery radius around each station and service availability. Suspend a PIN to stop new orders there." />
      <Grid>
        <Card title="Zone rules">
          <div className="grid grid-cols-2 gap-x-3">
            <Field label="PIN code"><input className={inputCls} maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.trim())} /></Field>
            <Field label={`Delivery radius${k ? ` · ${STATIONS[k].name}` : ''}`}>
              <span className="flex items-center gap-2">
                <input type="range" min={2} max={20} className="flex-1 accent-ink" disabled={!k || readOnly} value={k ? radOf(k) : RAD} onChange={(e) => { NETPLAN.rad[k] = +e.target.value; bump() }} />
                <b className="w-12 text-ink">{k ? radOf(k) : RAD} km</b>
              </span>
            </Field>
            <Field label="Cargo category"><select className={inputCls} value={cg} onChange={(e) => setCg(e.target.value)}>{CARGOC.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Vehicle"><select className={inputCls} value={vh} onChange={(e) => setVh(e.target.value)}>{VEHC.map((v) => <option key={v}>{v}</option>)}</select></Field>
          </div>
          {k ? (
            <>
              <p className="mb-2">{cargo[1]} by {vh.toLowerCase()} to {pin}: {allowed ? <Badge tone="g">Allowed</Badge> : <><Badge tone="r">Not allowed</Badge> <small className="text-accent">{why}</small></>}</p>
              <Table cols={['Service', 'Status', '']}>
                {r.L.map(([s, on, note]) => (
                  <tr key={s}>
                    <Td>{s}</Td>
                    <Td>{on ? <Badge tone="g">On</Badge> : <><Badge tone="r">Off</Badge> <small className="text-muted">{note}</small></>}</Td>
                    <Td>{!readOnly && <LinkBtn onClick={() => { const key = `${pin}|${s}`; NETPLAN.svcR[key] = !NETPLAN.svcR[key]; bump() }}>{NETPLAN.svcR[`${pin}|${s}`] ? 'Lift restriction' : 'Restrict'}</LinkBtn>}</Td>
                  </tr>
                ))}
              </Table>
              {!readOnly && <Button className="mt-3" variant={NETPLAN.zoneOff[k] ? 'default' : 'red'} onClick={toggleZone}>{NETPLAN.zoneOff[k] ? 'Enable' : 'Disable'} zone {STATIONS[k].name}</Button>}
              <p className="mt-2 text-[13px] text-muted">Polygon ({polyOf(k).length} points): {polyOf(k).map((p) => p.map((x) => x.toFixed(3)).join(', ')).join(' · ')}</p>
            </>
          ) : (
            <p className="font-semibold text-accent">PIN code not served by any Delivez station</p>
          )}
        </Card>
        <Card title="Test an address">
          <Field label="Address with PIN"><input className={inputCls} placeholder="e.g. 12, 5th Cross, Koramangala 5th Block 560034" value={addr} onChange={(e) => setAddr(e.target.value)} /></Field>
          {addr.trim() &&
            (aIQ ? (
              <p className="text-sm">
                {STATIONS[aStn].name} · score {aIQ.sc}/100 · {aIQ.lat}, {aIQ.lng} · {inPoly([aIQ.lat, aIQ.lng], polyOf(aStn)) ? <b className="text-ok">inside service polygon</b> : <b className="text-accent">outside service polygon</b>} · {kmOf(aPin, aStn)} km of {radOf(aStn)} km radius
              </p>
            ) : (
              <p className="font-semibold text-accent">No serviceable PIN in that address</p>
            ))}
          <h3 className="mb-1 mt-5 font-display text-lg font-bold">Check a PIN code</h3>
          {k ? (
            <>
              <p className="mb-2 text-sm">
                {r.ok ? <Badge tone="g">Serviceable</Badge> : <Badge tone="r">Suspended</Badge>} · {STATIONS[k].name} · {r.km} km from station · {r.inR ? `inside the ${radOf(k)} km geofence` : <span className="font-semibold text-accent">outside the {radOf(k)} km geofence</span>}
              </p>
              <Table cols={['Service', 'Available', 'Note']}>
                {r.L.map(([s, on, note]) => <tr key={s}><Td>{s}</Td><Td>{on ? <b className="text-ok">Yes</b> : <b className="text-accent">No</b>}</Td><Td><small>{note}</small></Td></tr>)}
              </Table>
              {!readOnly && (
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  {!NETPLAN.pinBlk[pin] && <select className={`${inputCls} w-auto`} aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)}>{SUSPEND_REASONS.map((x) => <option key={x}>{x}</option>)}</select>}
                  <Button variant={NETPLAN.pinBlk[pin] ? 'default' : 'red'} onClick={togglePin}>{NETPLAN.pinBlk[pin] ? 'Resume service' : 'Suspend this PIN'}</Button>
                </div>
              )}
            </>
          ) : (
            <p className="font-semibold text-accent">PIN code not served by any Delivez station</p>
          )}
        </Card>
      </Grid>
      <Card title="Coverage">
        {!stations.length ? <Empty>No delivery station in this scope. Pick a city or a delivery station in the header.</Empty> : (
        <Table cols={['Station', 'PIN codes', 'Geofence', 'Same day', 'Status']}>
          {stations.map((s) => {
            const part = STATIONS[s].pins.some((p) => NETPLAN.pinBlk[p])
            return (
              <tr key={s}>
                <Td><b>{STATIONS[s].name}</b></Td>
                <Td>{STATIONS[s].pins.map((p) => <span key={p} className="mr-2"><LinkBtn onClick={() => setPin(p)} className="font-mono">{p}</LinkBtn>{NETPLAN.pinBlk[p] && <Chip>Off</Chip>}</span>)}</Td>
                <Td>{radOf(s)} km radius</Td>
                <Td>{Object.values(FCS).some((f) => f.city === STATIONS[s].city) ? 'Yes' : 'No'}</Td>
                <Td>{NETPLAN.zoneOff[s] ? <Badge tone="r">Zone disabled</Badge> : part ? <Badge tone="y">Partly suspended</Badge> : <Badge tone="g">Live</Badge>}</Td>
              </tr>
            )
          })}
        </Table>
        )}
        <p className="mt-2 text-[13.5px] text-muted">Same day needs FC stock in the city and the PIN inside the station radius.</p>
      </Card>
      {suspended.length > 0 && (
        <Card title="Suspended PIN codes">
          <Table cols={['PIN', 'Reason', '']}>
            {suspended.map(([p, why]) => (
              <tr key={p}><Td className="font-mono">{p}</Td><Td>{why}</Td><Td>{!readOnly && <Button small onClick={() => { delete NETPLAN.pinBlk[p]; bump(); toast(`${p} live again`) }}>Resume</Button>}</Td></tr>
            ))}
          </Table>
        </Card>
      )}
    </>
  )
}
