// Form and list building blocks for member and staff pages.
import { useRef, useState, type ReactNode, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api, type Data } from '../archive-api'
import { Button, Card, Icon, Message, StatusBadge, buttonStyles } from './ui'

export const pageWidth = 'mx-auto w-full max-w-[1248px] px-5 sm:px-8 lg:px-12'
export const staff = ['reviewer','professor','admin'] as const
export const facultyStaff = ['professor','admin'] as const
export const inputStyle = 'min-h-11 min-w-0 w-full rounded-lg border border-aiu-line bg-white px-3 py-2 text-base text-aiu-text'
export const linkStyle = 'inline-flex min-h-11 items-center gap-2 break-words rounded-lg text-sm font-semibold text-aiu-deep hover:underline'
export const primaryLink = `${buttonStyles} bg-aiu text-white hover:bg-aiu-deep`
export const outlineLink = `${buttonStyles} border border-aiu-line bg-white text-aiu-deep hover:bg-aiu-tint`
export const formatDate = (value: string) => value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value)) : ''
export const values = (event: FormEvent<HTMLFormElement>) => new FormData(event.currentTarget)
export const get = (form: FormData, field: string) => String(form.get(field) ?? '').trim()
export const split = (value: string) => value.split(',').map(x => x.trim()).filter(Boolean)

export function Page({ title, info, action, children }: { title: string; info?: string; action?: ReactNode; children: ReactNode }) {
  return <section className={`${pageWidth} pt-8 sm:pt-10`}>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-aiu-line pb-5">
      <div className="min-w-0"><h1 className="break-words font-editorial text-[36px] leading-tight font-semibold tracking-tight text-aiu-ink sm:text-[42px]">{title}</h1>{info && <p className="mt-2 max-w-2xl leading-7 text-aiu-muted">{info}</p>}</div>
      {action}
    </div>
    {children}
  </section>
}
export function Field({ name, label, error, defaultValue, options, multiline, type = 'text', required, placeholder, accept, min, max, minLength }: {
  name: string; label: string; error?: string; defaultValue?: string | number; options?: { id: string | number; name: string }[]; multiline?: boolean; type?: string; required?: boolean; placeholder?: string; accept?: string; min?: number; max?: number; minLength?: number
}) {
  const valid = error ? { 'aria-invalid': true, 'aria-describedby': `${name}-error` } : {}
  return <label className="grid min-w-0 gap-1.5 text-sm font-semibold text-aiu-ink">{label}
    {options ? <select {...valid} name={name} required={required} defaultValue={defaultValue ?? ''} className={inputStyle}>
      <option value="">{required ? 'Select an option' : 'Any / none'}</option>{options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
    </select> : multiline ? <textarea {...valid} name={name} defaultValue={defaultValue} required={required} minLength={minLength} rows={4} placeholder={placeholder} className={inputStyle} /> :
      <input {...valid} className={inputStyle} name={name} type={type} required={required} minLength={minLength} defaultValue={defaultValue} placeholder={placeholder} accept={accept} min={min} max={max} />}
    {error && <span className="text-red-800" id={`${name}-error`}>{error}</span>}
  </label>
}
export function Check({ name, children, checked }: { name: string; children: ReactNode; checked?: boolean }) {
  return <label className="flex min-h-11 items-center gap-3 text-sm leading-6 text-aiu-ink"><input type="checkbox" name={name} defaultChecked={checked} className="size-5 shrink-0 accent-aiu" />{children}</label>
}
export function useAction(after?: () => void) {
  const running = useRef(false)
  const [state, setState] = useState<{ busy?: boolean; good?: string; error?: string; fields?: Record<string,string> }>({})
  async function run(work: () => Promise<Data | void>) {
    if (running.current) return
    running.current = true
    setState({ busy: true })
    try {
      const result = await work()
      setState({ good: result?.message || 'Saved.' })
      after?.()
      return result
    } catch (error) {
      const e = error as Error & { fields?: Record<string,string> }
      setState({ error: e.message, fields: e.fields })
    } finally { running.current = false }
  }
  return { ...state, run, send: (path: string, body?: unknown, method?: string) => run(() => api(path, body, method)) }
}
export function Feedback({ action }: { action: ReturnType<typeof useAction> }) {
  return <div aria-live="polite" className={action.good || action.error || action.busy ? 'my-3' : ''}>
    {action.busy && <p className="text-sm text-aiu-muted">Saving…</p>}
    {action.error && <Message tone="error" title="Could not complete the action">{action.error}</Message>}
    {action.good && <Message tone="success" title={action.good}>Your request was completed.</Message>}
  </div>
}
export function Load({ state, children }: { state: { data?: any; error?: string; reload: () => void }; children: (data: any) => ReactNode }) {
  if (state.error) return <Message title="Could not load this page" tone="error">{state.error} <Button variant="outline" onClick={state.reload}>Try again</Button></Message>
  if (!state.data) return <p className="py-5 text-aiu-muted" role="status">Loading…</p>
  return children(state.data)
}
export function Highlight({ value, query = '' }: { value: string; query?: string }) {
  const words = [...new Set(query.match(/[\p{L}\p{N}]+/gu) ?? [])]
  if (!words.length) return value
  const selected = new Set(words.map(word => word.toLowerCase()))
  // React escapes each fragment; no user text is inserted as HTML.
  return value.split(new RegExp(`(${words.join('|')})`, 'giu')).map((part, i) => selected.has(part.toLowerCase()) ? <mark className="rounded-xs bg-[#d5edcd] text-aiu-text" key={i}>{part}</mark> : part)
}
export function Tiles({ items, query, empty = 'No projects to show.' }: { items: Data[]; query?: string; empty?: string }) {
  return items.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{items.map(p => <Card className="flex flex-col p-5" key={p.id}>
    <div className="flex flex-wrap items-center justify-between gap-2"><span className="inline-flex items-center gap-1.5 text-sm font-semibold text-aiu-deep capitalize"><Icon name="file" className="size-4" />{p.type || 'Project'}</span>{p.featured_at && <StatusBadge status="Featured" />}</div>
    <h3 className="mt-3 break-words text-xl font-semibold text-aiu-ink"><Highlight value={p.title} query={query} /></h3>
    <p className="mt-1 text-sm text-aiu-muted">{[p.course,p.year].filter(Boolean).join(' · ')}</p>
    <p className="mt-2 flex-1 break-words text-sm leading-6 text-aiu-muted"><Highlight value={p.snippet ?? p.summary ?? ''} query={query} /></p>
    <div className="mt-4 border-t border-aiu-line pt-1"><Link className={linkStyle} to={`/projects/${p.id}`} aria-label={`View ${p.title}`}>View record <Icon name="arrow" className="size-4" /></Link></div>
  </Card>)}</div> : <Message title={empty}>Check back later or explore a different collection.</Message>
}
