import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { usePickups } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveFirstMileCollection } from './components/LivePickups.jsx'

function SampleFirstMileCollection({ readOnly }) {
  const { pickups } = usePickups()
  const toast = useToast()
  const runs = {}
  pickups.filter((p) => p.r).forEach((p) => (runs[`${p.stn}|${p.r}`] ??= []).push(p))

  const handOver = (L) => {
    // Only packages not handed over yet; earlier handovers keep their time.
    const t = Date.now()
    L.filter((p) => p.st === 'Picked' && !p.ho).forEach((p) => (p.ho = t))
    bump()
    toast('Handed over to FC')
  }

  return (
    <>
      <PageHead title="First-mile collection" sub="Each rider’s pickup run: packages collected and handed over to the fulfilment centre." />
      {Object.keys(runs).length ? (
        <Card title="Pickup runs">
          <Table cols={['Rider', 'Station', 'Pickups#', 'Packages collected#', 'Handed over', '']}>
            {Object.entries(runs).map(([key, L]) => {
              const [k, r] = key.split('|')
              const picked = L.filter((p) => p.st === 'Picked')
              const got = L.reduce((a, p) => a + (p.got || 0), 0)
              const done = picked.length > 0 && picked.every((p) => p.ho)
              return (
                <tr key={key}>
                  <Td><b>{r}</b></Td>
                  <Td>{STATIONS[k].name}</Td>
                  <Td num>{`${L.length} (${picked.length} done)`}</Td>
                  <Td num>{got}</Td>
                  <Td>{done ? <Badge tone="g">Handed over {fT(Math.max(...picked.map((p) => p.ho)))}</Badge> : got ? <Badge tone="y">With rider</Badge> : '—'}</Td>
                  <Td>{!readOnly && !done && got > 0 && <Button small variant="primary" onClick={() => handOver(L)}>Hand over to FC</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      ) : (
        <Empty>No pickup runs</Empty>
      )}
    </>
  )
}

// api mode: the same screen on the server's pickups
export default function FirstMileCollection(props) {
  return USE_API ? <LiveFirstMileCollection {...props} /> : <SampleFirstMileCollection {...props} />
}
