// Shareable faculty and course directory backed by the archive catalogue.
import { Link, useLocation, useSearchParams } from 'react-router'
import { useData, useSession } from '../archive-api'
import { inputStyle, linkStyle, outlineLink, pageWidth, primaryLink } from '../components/archive-fields'
import { Button, Icon, Message } from '../components/ui'

type Faculty = { id: string; name: string; code?: string; detail?: string }
type Course = { id: string; name: string; code?: string | null; faculty_id: string }
type Directory = { faculties: readonly Faculty[]; courses: readonly Course[] }
type Group = 'faculty' | 'course'
const views: { id: Group; label: string; icon: 'layers' | 'book' }[] = [
  { id: 'course', label: 'By course', icon: 'book' },
  { id: 'faculty', label: 'By faculty', icon: 'layers' },
]
const previewDirectory: Directory = { faculties: [], courses: [] }

const searchable = (value: string) => value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]/gu, '')

export default function CollectionsPage() {
  const session = useSession()
  const location = useLocation()
  const isPreview = session.mode === 'preview' || location.pathname === '/preview/collections'
  const catalog = useData<Directory>(!isPreview && session.user ? '/catalog' : null)
  const directory = isPreview ? previewDirectory : catalog.data
  const [params, setParams] = useSearchParams()
  const mode: Group = params.get('group') === 'faculty' ? 'faculty' : 'course'
  const query = (params.get('q') ?? '').slice(0, 120)
  const facultyFilter = params.get('faculty') ?? ''
  const terms = query.trim().split(/\s+/).map(searchable).filter(Boolean)
  const matches = (...fields: (string | undefined)[]) => {
    const index = searchable(fields.filter(Boolean).join(' '))
    return terms.every(term => index.includes(term))
  }
  const sorted = <T extends { name: string },>(items: readonly T[]) => [...items].sort((a, b) => a.name.localeCompare(b.name))
  const allFaculties = sorted(directory?.faculties ?? [])
  const allCourses = sorted(directory?.courses ?? [])
  const facultyNames = new Map(allFaculties.map(faculty => [String(faculty.id), faculty.name]))
  const courseGroups = new Map<string, Course[]>()
  for (const course of allCourses) {
    const key = String(course.faculty_id)
    const group = courseGroups.get(key) ?? []
    group.push(course)
    courseGroups.set(key, group)
  }
  const matchingFaculties = allFaculties.filter(faculty => matches(faculty.name, faculty.code, faculty.detail))
  const matchingCourses = allCourses.filter(course => (!facultyFilter || String(course.faculty_id) === facultyFilter) && matches(course.name, course.code, facultyNames.get(String(course.faculty_id))))
  const count = mode === 'faculty' ? matchingFaculties.length : matchingCourses.length
  const resultsLabel = mode === 'faculty' ? (count === 1 ? 'faculty' : 'faculties') : (count === 1 ? 'course' : 'courses')
  const projectLink = (group: Group, key: string) => `${isPreview ? '/preview' : '/search'}?${new URLSearchParams({ [group]: key })}`
  const update = (changes: Record<string, string>, replace = false) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) value ? next.set(key, value) : next.delete(key)
    setParams(next, { replace, preventScrollReset: true })
  }
  const viewLink = (group: Group) => {
    const next = new URLSearchParams(params)
    next.set('group', group)
    if (group === 'faculty') next.delete('faculty')
    return `?${next}`
  }

  return <>
    <section className="border-b border-aiu-line bg-aiu-paper" aria-labelledby="collections-title">
      <div className={`${pageWidth} py-7 sm:py-10`}>
        <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-2 text-sm text-aiu-muted">
          <Link to={isPreview ? '/preview' : '/'} className={linkStyle}>Archive</Link><Icon name="right" className="size-4" /><span aria-current="page">Collections</span>
        </nav>
        <h1 id="collections-title" className="font-editorial text-4xl leading-tight font-semibold tracking-tight text-aiu-ink sm:text-5xl">Archive collections</h1>
        <p className="mt-2 max-w-xl leading-7 text-aiu-muted">Find a faculty or course, then search the projects in that collection.</p>
        {isPreview && <p className="mt-2 text-sm text-aiu-muted">Official university catalogue records will appear here after they are added to the database.</p>}
      </div>
    </section>
    <div className={`${pageWidth} pt-6 sm:pt-8`}>
      {!isPreview && !directory && !catalog.error && session.mode === 'loading' ? <p role="status">Loading collections…</p> :
        !isPreview && !session.user ? <Message title={session.mode === 'offline' ? 'Archive unavailable' : 'Sign in to browse AIU collections'}>
          {session.mode === 'offline' ? 'The standalone archive is not connected.' : 'The live collections are available to verified university members.'}
          <div className="mt-3 flex flex-wrap gap-3">{session.mode !== 'offline' && <Link to="/signin" state={{ from: location.pathname + location.search }} className={primaryLink}>Sign in</Link>}<Link to="/preview/collections" className={outlineLink}>Browse preview collections</Link></div>
        </Message> :
        catalog.error && !isPreview ? <Message tone="error" title="Could not load collections">{catalog.error} <Button variant="outline" onClick={catalog.reload}>Try again</Button></Message> :
        !directory ? <p role="status">Loading collections…</p> :
        <>
          <nav aria-label="Group collections" className="flex flex-wrap gap-x-6 border-b border-aiu-line">
            {views.map(view => <Link key={view.id} to={viewLink(view.id)} preventScrollReset aria-current={mode === view.id ? 'page' : undefined} className={`inline-flex min-h-12 items-center gap-2 border-b-2 px-1 text-sm font-semibold hover:text-aiu ${mode === view.id ? 'border-aiu text-aiu' : 'border-transparent text-aiu-muted'}`}><Icon name={view.icon} className="size-4" />{view.label}</Link>)}
          </nav>
          <form role="search" aria-label={mode === 'faculty' ? 'Search faculties' : 'Search courses'} onSubmit={event => event.preventDefault()} className="my-5 grid items-end gap-3 rounded-lg border border-aiu-line bg-white p-4 sm:flex">
            <div className="min-w-0 flex-1">
              <label htmlFor="collection-search" className="mb-1.5 block text-sm font-semibold text-aiu-ink">{mode === 'faculty' ? 'Find a faculty' : 'Find a course'}</label>
              <div className="relative">
                <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-aiu-deep" />
                <input id="collection-search" className={`${inputStyle} min-h-12 pl-10 placeholder:text-aiu-muted`} type="search" value={query} maxLength={120} placeholder={mode === 'faculty' ? 'Faculty name or code' : 'Course name, code, or faculty'} onChange={event => update({ q: event.target.value }, true)} />
              </div>
            </div>
            {mode === 'course' && <label className="grid min-w-0 gap-1.5 text-sm font-semibold text-aiu-ink sm:w-60">Faculty
              <select value={facultyFilter} onChange={event => update({ faculty: event.target.value })} className={`${inputStyle} min-h-12`}><option value="">All faculties</option>{allFaculties.map(faculty => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}</select>
            </label>}
            {(query || (mode === 'course' && facultyFilter)) && <Button variant="outline" className="min-h-12" onClick={() => update({ q: '', faculty: '' })}>Clear filters</Button>}
          </form>
          <h2 className="sr-only">{mode === 'faculty' ? 'Faculty results' : 'Course results'}</h2>
          <p role="status" className="mb-3 text-sm font-medium text-aiu-muted">{count} {resultsLabel}{terms.length ? ' found' : ''}</p>
          {count === 0 ? <Message title={mode === 'faculty' ? 'No faculties found' : 'No courses found'}>{terms.length || facultyFilter ? 'Try another name or code, or clear the filters.' : 'There are no active collections in this view yet.'}</Message> :
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {mode === 'faculty' ? matchingFaculties.map(faculty => {
                const courses = courseGroups.get(String(faculty.id)) ?? []
                return <li key={faculty.id} className="flex min-w-0 flex-col rounded-lg border border-aiu-line bg-white p-5">
                  <div className="mb-3 flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-aiu-tint text-aiu-deep"><Icon name="layers" /></span><p className="text-sm font-medium text-aiu-muted">{faculty.code && <span className="font-semibold text-aiu-deep">{faculty.code} · </span>}{courses.length} {courses.length === 1 ? 'course' : 'courses'}</p></div>
                  <h3 className="break-words text-xl font-semibold leading-snug text-aiu-ink">{faculty.name}</h3>
                  {faculty.detail && <p className="mt-1 text-sm leading-6 text-aiu-muted">{faculty.detail}</p>}
                  {courses.length > 0 ? <ul className="mt-3 flex-1 divide-y divide-aiu-line border-y border-aiu-line">{courses.slice(0, 3).map(course => <li key={course.id}><Link to={projectLink('course', course.id)} className={`${linkStyle} w-full justify-between gap-3`}><span className="min-w-0 break-words">{course.name}</span>{course.code && <span className="shrink-0 font-normal text-aiu-muted">{course.code}</span>}</Link></li>)}</ul> : <p className="mt-3 text-sm text-aiu-muted">No active courses in this faculty yet.</p>}
                  <div className="mt-auto flex flex-wrap gap-x-4 pt-2">
                    {courses.length > 0 && <Link to={`?${new URLSearchParams({ group: 'course', faculty: String(faculty.id) })}`} className={linkStyle} aria-label={`Browse courses in ${faculty.name}`}>Browse courses <Icon name="arrow" className="size-4" /></Link>}
                    <Link to={projectLink('faculty', faculty.id)} className={linkStyle} aria-label={`Search projects in ${faculty.name}`}>Search projects <Icon name="arrow" className="size-4" /></Link>
                  </div>
                </li>
              }) : matchingCourses.map(course => <li key={course.id} className="flex min-w-0 flex-col rounded-lg border border-aiu-line bg-white p-5">
                <div className="mb-3 flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-aiu-tint text-aiu-deep"><Icon name="book" /></span>{course.code && <p className="text-sm font-semibold text-aiu-deep">{course.code}</p>}</div>
                <h3 className="break-words text-xl font-semibold leading-snug text-aiu-ink">{course.name}</h3>
                <p className="mt-1 flex-1 break-words text-sm leading-6 text-aiu-muted">{facultyNames.get(String(course.faculty_id))}</p>
                <div className="mt-3 border-t border-aiu-line pt-1"><Link to={projectLink('course', course.id)} className={linkStyle} aria-label={`Search projects in ${course.name}`}>Search projects <Icon name="arrow" className="size-4" /></Link></div>
              </li>)}
            </ul>}
        </>}
    </div>
  </>
}
