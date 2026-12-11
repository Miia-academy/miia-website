import { useRouter } from 'next/router'
import React, { useState } from 'react'
import { Button } from '@components/ui/button'
import { dayText, type Period } from '@modules/admin/periods'

/** Scelta del periodo: ciclo di promozione, ultimi 30/90 giorni o date libere (nell'indirizzo). */
export function PeriodPicker({
  period,
  cycles,
  pathname = '/admin',
}: {
  period: Period
  cycles: Array<Pick<Period, 'id' | 'label' | 'from' | 'to'>>
  pathname?: string
}) {
  const router = useRouter()
  const [da, setDa] = useState(period.from)
  const [a, setA] = useState(period.to)
  const go = (query: Record<string, string>) => router.push({ pathname, query })
  const selected = period.kind === 'ciclo' ? period.id : ''

  return (
    <div className="flex flex-col gap-3 rounded border border-neutral-200 bg-white p-4 lg:flex-row lg:items-end">
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-neutral-500">Ciclo di promozione</span>
        <select
          className="rounded border border-neutral-300 px-2 py-1.5"
          value={selected}
          onChange={(e) => e.target.value && go({ ciclo: e.target.value })}
        >
          {!selected && <option value="">Periodo libero</option>}
          {cycles.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label} ({dayText(c.from)} – {dayText(c.to)})
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        {[30, 90].map((g) => (
          <Button key={g} size="sm" variant="bordered" onPress={() => go({ giorni: String(g) })}>
            Ultimi {g} giorni
          </Button>
        ))}
      </div>
      <form
        className="flex flex-wrap items-end gap-2 text-sm"
        onSubmit={(e) => {
          e.preventDefault()
          if (da && a) go({ da, a })
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="text-neutral-500">Dal</span>
          <input type="date" className="rounded border border-neutral-300 px-2 py-1" value={da} onChange={(e) => setDa(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-neutral-500">Al</span>
          <input type="date" className="rounded border border-neutral-300 px-2 py-1" value={a} onChange={(e) => setA(e.target.value)} />
        </label>
        <Button size="sm" type="submit" color="primary">
          Mostra
        </Button>
      </form>
    </div>
  )
}

