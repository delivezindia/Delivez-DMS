import { Construction } from 'lucide-react'
import PageHead from '@/components/ui/PageHead.jsx'

export default function ModulePlaceholder({ mod, sub, readOnly }) {
  return (
    <>
      <PageHead
        title={sub.name}
        sub={`${mod.groupName} · ${mod.name}`}
        actions={readOnly && <span className="rounded-full bg-panel-2 px-3 py-1 text-[13px] font-bold">Read-only for your role</span>}
      />
      <div className="flex flex-col items-center justify-center rounded-lg border-[1.5px] border-dashed border-line bg-panel py-20 text-center">
        <Construction className="size-10 text-[#c9c8bf]" />
        <p className="mt-3 font-semibold">This screen is not built yet</p>
        <p className="mt-1 text-sm text-muted">{sub.name} will appear here.</p>
      </div>
    </>
  )
}
