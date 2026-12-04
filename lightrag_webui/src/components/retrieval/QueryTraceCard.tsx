import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react'
import type { QueryDataResponse } from '@/api/lightrag'

interface QueryTraceCardProps {
  evidence: QueryDataResponse | null | undefined
  isLoading?: boolean
}

export default function QueryTraceCard({ evidence, isLoading = false }: QueryTraceCardProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(true)

  const highKeywords = evidence?.metadata?.keywords?.high_level ?? []
  const lowKeywords = evidence?.metadata?.keywords?.low_level ?? []
  const entityCount = evidence?.data?.entities?.length ?? 0
  const relationCount = evidence?.data?.relationships?.length ?? 0
  const chunkCount = evidence?.data?.chunks?.length ?? 0
  const docCount = new Set(
    (evidence?.data?.chunks ?? [])
      .map((c) => c.file_path)
      .filter((p): p is string => Boolean(p))
  ).size

  if (!isLoading && !evidence) return null

  return (
    <section className="seshat-card rounded-2xl p-4">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full cursor-pointer items-center gap-2 text-left text-sm font-semibold text-foreground"
      >
        {open ? (
          <ChevronDownIcon className="text-muted-foreground size-4 shrink-0" />
        ) : (
          <ChevronRightIcon className="text-muted-foreground size-4 shrink-0" />
        )}
        <span>{t('seshat.ask.traceTitle')}</span>
      </button>

      {open && (
        <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="bg-[var(--surface-well)] rounded-xl p-3">
            <div className="text-muted-foreground font-mono text-[10px] tracking-wider uppercase">
              {t('seshat.ask.traceStep1')}
            </div>
            <div className="mt-1.5 space-y-1 text-xs leading-snug text-foreground">
              {lowKeywords.length > 0 && (
                <p>
                  <span className="text-muted-foreground">{t('seshat.ask.concreteKeywords')} </span>
                  <span className="font-semibold">{lowKeywords.slice(0, 3).join(', ')}</span>
                </p>
              )}
              {highKeywords.length > 0 && (
                <p>
                  <span className="text-muted-foreground">{t('seshat.ask.themeKeywords')} </span>
                  <span className="font-semibold">{highKeywords.slice(0, 3).join(', ')}</span>
                </p>
              )}
              {lowKeywords.length === 0 && highKeywords.length === 0 && (
                <p className="text-muted-foreground">{isLoading ? '…' : '—'}</p>
              )}
            </div>
          </div>

          <div className="bg-[var(--surface-well)] rounded-xl p-3">
            <div className="text-muted-foreground font-mono text-[10px] tracking-wider uppercase">
              {t('seshat.ask.traceStep2')}
            </div>
            <p className="mt-1.5 text-xs leading-snug text-foreground tabular-nums">
              <span className="font-semibold">{entityCount}</span>{' '}
              {t('seshat.ask.traceEntitiesBody')}
            </p>
          </div>

          <div className="bg-[var(--surface-well)] rounded-xl p-3">
            <div className="text-muted-foreground font-mono text-[10px] tracking-wider uppercase">
              {t('seshat.ask.traceStep3')}
            </div>
            <p className="mt-1.5 text-xs leading-snug text-foreground tabular-nums">
              <span className="font-semibold">{relationCount}</span>{' '}
              {t('seshat.ask.traceRelationsBody')}
            </p>
          </div>

          <div className="bg-[var(--surface-well)] rounded-xl p-3">
            <div className="text-muted-foreground font-mono text-[10px] tracking-wider uppercase">
              {t('seshat.ask.traceStep4')}
            </div>
            <p className="mt-1.5 text-xs leading-snug text-foreground tabular-nums">
              <span className="font-semibold">{chunkCount}</span>{' '}
              {t('seshat.ask.traceChunksBody', { docs: docCount || 0 })}
            </p>
          </div>
        </div>
      )}
    </section>
  )
}
