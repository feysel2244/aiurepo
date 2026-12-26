// Compact, full-card links for the homepage; detailed descriptions live in records.
import { Link } from 'react-router'
import { Icon } from './ui'

export default function ArchiveRecordCard({ title, type, detail, to, onOpen }: { title: string; type: string; detail: string; to?: string; onOpen?: () => void }) {
  const surface = 'group flex h-full min-h-[124px] w-full flex-col rounded-lg border border-aiu-line bg-white p-4 text-left transition-colors hover:border-aiu hover:bg-aiu-tint'
  const content = <>
    <span className="flex w-full items-center justify-between gap-3">
      <span className="inline-flex items-center gap-1.5 text-sm font-medium capitalize text-aiu-deep"><Icon name="file" className="size-4" />{type}</span>
      <Icon name="arrow" className="size-4 text-aiu" />
    </span>
    <span className="mt-2.5 block break-words text-lg leading-snug font-semibold tracking-tight text-aiu-ink">{title}</span>
    <span className="mt-auto block break-words pt-1.5 text-sm leading-5 text-aiu-muted">{detail}</span>
  </>

  return <article className="min-w-0">{to
    ? <Link to={to} className={surface}>{content}</Link>
    : <button type="button" className={surface} onClick={onOpen} aria-label={`Preview ${title}`}>{content}</button>}
  </article>
}
