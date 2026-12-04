import { useTranslation } from 'react-i18next'

const STEPS = [
  { num: '01', key: 'read' },
  { num: '02', key: 'chunk' },
  { num: '03', key: 'extract' },
  { num: '04', key: 'merge' }
] as const

export default function IndexingStepsStrip() {
  const { t } = useTranslation()

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {STEPS.map((step) => (
        <div
          key={step.num}
          className="seshat-card rounded-xl px-4 py-3"
        >
          <div className="text-muted-foreground font-mono text-[10px] font-medium tracking-wider uppercase">
            {step.num} · {t(`seshat.docs.steps.${step.key}.title`)}
          </div>
          <p className="mt-1 text-xs leading-snug text-foreground">
            {t(`seshat.docs.steps.${step.key}.description`)}
          </p>
        </div>
      ))}
    </div>
  )
}
