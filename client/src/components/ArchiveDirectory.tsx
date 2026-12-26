// Explicit entry points for browsing the full catalogue, not a personalized feed.
import { Link } from 'react-router'
import { Icon } from './ui'

const entries = [
  { key: 'course', label: 'Browse courses', icon: 'book' },
  { key: 'faculty', label: 'Browse faculties', icon: 'layers' },
] as const

export default function ArchiveDirectory({ preview = false }: { preview?: boolean }) {
  const path = preview ? '/preview/collections' : '/collections'
  return <nav aria-label="Browse collections">
    <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4">
      {entries.map(entry => <li key={entry.key}>
        <Link to={`${path}?group=${entry.key}`} className="group flex min-h-[68px] items-center gap-3 rounded-lg border border-aiu-line bg-white p-3 font-semibold text-aiu-ink transition-colors hover:border-aiu hover:bg-aiu-tint hover:text-aiu sm:px-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-aiu-tint text-aiu"><Icon name={entry.icon} /></span>
          <span className="min-w-0 flex-1">{entry.label}</span>
          <Icon name="arrow" className="size-[18px] text-aiu" />
        </Link>
      </li>)}
    </ul>
  </nav>
}
