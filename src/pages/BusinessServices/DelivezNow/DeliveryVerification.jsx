import { useState } from 'react'
import { Button, Card, Empty, Grid, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { CATS, DEMO_OTP, NOWO, NOWV, cat, nw } from './services/now.js'
import { say, useNow } from './components/shared.jsx'

/* ---------- Delivery verification ---------- */
export default function DeliveryVerification({ readOnly }) {
  useNow()
  const toast = useToast()
  const [otp, setOtp] = useState({})
  const L = NOWO.filter((o) => o.st === 'Picked')
  return (
    <>
      <PageHead title="Delivery verification" sub="Each category has its configured proof: OTP, handover, or an approved safe drop with photo." />
      <Grid>
        <Card title="Verification rules">
          <Table cols={['Category', 'Proof required']}>{CATS.map((c) => <tr key={c}><Td><b>{c}</b></Td><Td>{NOWV[c]}</Td></tr>)}</Table>
        </Card>
        <Card title="Orders to verify">
          {L.length ? (
            <Table cols={['Order', 'Category', 'Proof', '']}>
              {L.map((o) => {
                const pr = NOWV[cat(o)]
                return (
                  <tr key={o.id}>
                    <Td className="font-mono">{o.id}<br /><small className="font-sans text-muted">{o.cust}</small></Td><Td>{cat(o)}</Td><Td className="text-[13.5px]">{pr}</Td>
                    <Td>{!readOnly && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {/OTP/.test(pr) ? <>
                          <input className={`${inputCls} min-h-9 w-32 font-mono`} placeholder={`OTP (demo ${DEMO_OTP})`} value={otp[o.id] ?? ''} onChange={(e) => setOtp({ ...otp, [o.id]: e.target.value })} />
                          <Button small variant="primary" onClick={() => say(toast, nw.verify(o, 'otp', (otp[o.id] ?? '').trim()))}>Verify</Button>
                        </> : <>
                          <Button small variant="primary" onClick={() => say(toast, nw.verify(o, 'hand'))}>Handed over</Button>
                          {cat(o) === 'Grocery' && <Button small onClick={() => say(toast, nw.verify(o, 'drop'))}>Safe drop with photo</Button>}
                        </>}
                        <Button small variant="red" onClick={() => say(toast, nw.fail(o))}>Failed</Button>
                      </div>
                    )}</Td>
                  </tr>
                )
              })}
            </Table>
          ) : <Empty>No orders on the way</Empty>}
        </Card>
      </Grid>
    </>
  )
}
