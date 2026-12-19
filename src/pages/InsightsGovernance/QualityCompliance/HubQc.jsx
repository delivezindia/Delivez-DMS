import { useNetwork } from '@/hooks/useNetwork.js'
import { Button, Card, PageHead, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { QHUB, hubInspect, pctOk, qScore, stnLabel } from './services/quality.js'
import { Bar } from './components/shared.jsx'

/* ---------- Hub QC ---------- */
export default function HubQc({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  return (
    <>
      <PageHead title="Hub QC" sub="Facility inspections against a fixed checklist. Do one now from your phone." />
      <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,290px),1fr))] gap-3 [&>section]:mb-0">
        {stations.map((k) => {
          const q = qScore(k, QHUB)
          const sc = pctOk(q, QHUB.length)
          return (
            <Card key={k} title={`${stnLabel(k)} · ${sc}%`}>
              <Bar v={sc} />
              <ul className="mt-1.5 text-[13.5px]">
                {QHUB.map((x, i) => (
                  <li key={x} className={`flex gap-[7px] py-[3px] before:w-3.5 before:flex-none before:font-extrabold ${q.ok[i] ? "before:text-ok before:content-['✓']" : "before:text-accent before:content-['✕']"}`}>
                    <span>{x}</span>
                  </li>
                ))}
              </ul>
              <p className="my-2 text-[13.5px] text-muted">Last inspected {fD(q.t)}</p>
              {!readOnly && <Button small onClick={() => toast(hubInspect(k))}>Inspect now</Button>}
            </Card>
          )
        })}
      </div>
    </>
  )
}
