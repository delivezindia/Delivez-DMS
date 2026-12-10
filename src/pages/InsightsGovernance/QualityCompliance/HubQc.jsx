import { useState } from 'react'
import { STATIONS } from '@/config/scope.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, PageHead, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { QHUB, hubInspect, pctOk, qScore, stnLabel } from './services/quality.js'
import { Bar, CheckModal } from './components/shared.jsx'

/* ---------- Hub QC ---------- */
export default function HubQc({ readOnly }) {
  const { stations } = useNetwork()
  const { user } = useAuth()
  const toast = useToast()
  const [m, setM] = useState('')
  return (
    <>
      <PageHead title="Hub QC" sub="Facility inspections against a fixed checklist. Tick each item on the floor; failures raise a nonconformance report." />
      <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,290px),1fr))] gap-3">
        {stations.map((k) => {
          const q = qScore(k, QHUB.length)
          return (
            <Card key={k} title={`${stnLabel(k)} · ${pctOk(q)}%`}>
              <Bar v={pctOk(q)} />
              <ul className="my-2 flex flex-col gap-0.5 text-[14px]">{QHUB.map((x, i) => <li key={x} className={q.ok[i] ? '' : 'font-semibold text-accent'}>{q.ok[i] ? '✓' : '✕'} {x}</li>)}</ul>
              <p className="mb-2 text-[13px] text-muted">Last inspected {fD(q.t)} by {q.by}</p>
              {!readOnly && <Button small onClick={() => setM(k)}>Inspect now</Button>}
            </Card>
          )
        })}
      </div>
      {m && <CheckModal title={`Inspect ${STATIONS[m].name}`} items={QHUB} onClose={() => setM('')} onSave={(ok) => { toast(hubInspect(m, ok, user?.name ?? 'QA')); setM('') }} />}
    </>
  )
}
