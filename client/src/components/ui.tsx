// Shared, accessible primitives for the archive screens.
import { useEffect, useRef, type ComponentPropsWithoutRef, type ReactNode } from 'react'

const paths = {
  book: ['M3 5.5h5a4 4 0 0 1 4 4v11a4 4 0 0 0-4-4H3z', 'M21 5.5h-5a4 4 0 0 0-4 4v11a4 4 0 0 1 4-4h5z'],
  search: ['M15.5 15.5 21 21', 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z'],
  arrow: ['M4 12h15m-6-6 6 6-6 6'],
  right: ['m9 6 6 6-6 6'],
  left: ['m15 6-6 6 6 6'],
  layers: ['m12 3 9 5-9 5-9-5 9-5Z', 'm3 12 9 5 9-5M3 16l9 5 9-5'],
  code: ['m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18'],
  chart: ['M3 3v18h18M7 16l4-5 4 2 5-7'],
  palette: ['M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1.6-3.2 1.4 1.4 0 0 1 1.1-2.3H18a3 3 0 0 0 3-3A9 9 0 0 0 12 3Z', 'M7.5 11h.01m2-4h.01m5 0h.01m3 3h.01'],
  file: ['M6 3h8l4 4v14H6z', 'M14 3v5h4M9 12h6m-6 4h6'],
  close: ['m6 6 12 12M18 6 6 18'],
  menu: ['M4 6h16M4 12h16M4 18h16'],
  info: ['M12 11v5m0-8h.01', 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'],
  shield: ['M12 22s7-4 7-10V5l-7-3-7 3v7c0 6 7 10 7 10Z', 'm9 12 2 2 4-4'],
  spark: ['M12 2v6m0 8v6M2 12h6m8 0h6M5 5l3 3m8 8 3 3m0-14-3 3m-8 8-3 3'],
} as const

export function Icon({ name, className = 'size-5' }: { name: keyof typeof paths; className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>{paths[name].map(d => <path key={d} d={d} />)}</svg>
}

export const buttonStyles = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed'
const buttonVariants = {
  primary: 'bg-aiu text-white hover:bg-aiu-deep disabled:bg-aiu-line disabled:text-aiu-muted',
  secondary: 'bg-aiu-green text-aiu-text hover:bg-[#76c472] disabled:bg-aiu-line',
  outline: 'border border-aiu-line bg-white text-aiu-deep hover:bg-aiu-tint disabled:bg-aiu-bg disabled:text-aiu-muted',
}

export function Button({ variant = 'primary', className = '', type = 'button', ...props }: ComponentPropsWithoutRef<'button'> & { variant?: keyof typeof buttonVariants }) {
  return <button type={type} className={`${buttonStyles} ${buttonVariants[variant]} ${className}`} {...props} />
}

export function TextField({ className = '', id, label, error, ...props }: ComponentPropsWithoutRef<'input'> & { id: string; label: string; error?: string }) {
  return <div className="min-w-0">
    <label htmlFor={id} className="sr-only">{label}</label>
    <div className="relative">
      {props.type === 'search' && <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-aiu" />}
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} className={`min-h-12 w-full rounded-lg border bg-white px-4 text-base text-aiu-text placeholder:text-aiu-muted ${error ? 'border-red-700' : 'border-aiu-line'} ${props.type === 'search' ? 'pl-12' : ''} ${className}`} {...props} />
    </div>
    {error && <p className="mt-2 text-sm text-red-800" id={`${id}-error`}>{error}</p>}
  </div>
}

export function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return <article className={`rounded-lg border border-aiu-line bg-aiu-card ${className}`}>{children}</article>
}

const statuses = {
  Draft: 'bg-slate-100 text-slate-800',
  Pending: 'bg-amber-100 text-amber-950',
  Published: 'bg-aiu-green text-aiu-text',
  Returned: 'bg-orange-100 text-orange-950',
  Removed: 'bg-red-100 text-red-950',
  Featured: 'bg-aiu-green text-aiu-text',
}

export function StatusBadge({ status }: { status: keyof typeof statuses }) {
  return <span className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ${statuses[status]}`}>{status}</span>
}

export function Tag({ children, selected, onClick }: { children: ReactNode; selected?: boolean; onClick?: () => void }) {
  return onClick
    ? <button type="button" aria-pressed={selected} onClick={onClick} className={`inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-medium ${selected ? 'border-aiu-green bg-aiu-green text-aiu-text' : 'border-[#c8ddf0] bg-white text-aiu-deep hover:bg-aiu-tint'}`}>{children}</button>
    : <span className="inline-flex rounded-md bg-aiu-tint px-2 py-1 text-xs font-semibold text-aiu-deep">{children}</span>
}

export function Message({ title, children, tone = 'info' }: { title: string; children: ReactNode; tone?: 'info' | 'success' | 'error' }) {
  const toneStyle = { info: 'border-aiu-line bg-aiu-tint', success: 'border-aiu-green bg-green-50', error: 'border-red-200 bg-red-50' }
  return <div role={tone === 'error' ? 'alert' : undefined} className={`rounded-lg border p-5 ${toneStyle[tone]}`}><p className="font-semibold">{title}</p><div className="mt-1 text-sm leading-relaxed text-aiu-muted">{children}</div></div>
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => { element?.close() }
  }, [])
  return <dialog ref={dialog} onClose={event => { if (!event.currentTarget.open) onClose() }} aria-labelledby="modal-heading" className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-lg border border-aiu-line bg-white p-6 text-aiu-text shadow-xl backdrop:bg-slate-950/50">
    <div className="mb-4 flex items-start justify-between gap-4">
      <h2 id="modal-heading" className="pt-2 text-2xl leading-tight font-bold text-aiu-ink">{title}</h2>
      <Button variant="outline" aria-label="Close project preview" className="size-11 shrink-0 px-0" onClick={() => dialog.current?.close()}><Icon name="close" /></Button>
    </div>
    {children}
  </dialog>
}

export function Pagination({ page, total, onChange }: { page: number; total: number; onChange: (page: number) => void }) {
  if (total <= 1) return null
  return <nav aria-label="Project pages" className="mt-6 flex items-center justify-center gap-3">
    <Button variant="outline" className="size-11 px-0" aria-label="Previous page" disabled={page === 1} onClick={() => onChange(page - 1)}><Icon name="left" /></Button>
    <span className="text-sm font-medium text-aiu-muted">Page {page} of {total}</span>
    <Button variant="outline" className="size-11 px-0" aria-label="Next page" disabled={page === total} onClick={() => onChange(page + 1)}><Icon name="right" /></Button>
  </nav>
}
