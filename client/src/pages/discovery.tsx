// Sign-in flows, member home, debounced suggestions and URL-driven search.
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { api, useData, useSession, type Data } from '../archive-api'
import ArchiveHero from '../components/ArchiveHero'
import ArchiveDirectory from '../components/ArchiveDirectory'
import ArchiveRecordCard from '../components/ArchiveRecordCard'
import { Button, Card, Icon, Message, Pagination, TextField, buttonStyles } from '../components/ui'
import { Feedback, Field, Load, Page, Tiles, get, linkStyle, outlineLink, pageWidth, useAction, values } from '../components/archive-fields'

export function SearchBox({ id, compact = false, hero = false }: { id: string; compact?: boolean; hero?: boolean }) {
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  useEffect(() => { setOpen(false) }, [location])
  useEffect(() => { const timer = setTimeout(() => setDebounced(query.trim()), 280); return () => clearTimeout(timer) }, [query])
  const { data } = useData<Data>(open && debounced.length >= 2 ? `/suggestions?q=${encodeURIComponent(debounced)}` : null)
  const suggestions = data ? [
    ...data.titles.map((item: Data) => ({ ...item, label: 'Project', url: `/projects/${item.id}` })),
    ...(data.faculties ?? []).map((item: Data) => ({ ...item, label: 'Faculty', url: `/search?faculty=${item.id}` })),
    ...data.courses.map((item: Data) => ({ ...item, label: 'Course', url: `/search?course=${item.id}` })),
    ...data.tools.map((item: Data) => ({ ...item, label: 'Tool', url: `/search?tool=${item.id}` })),
  ] : []
  return <div className="relative" onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
    <form role="search" aria-label={compact ? 'Header archive search' : 'Archive search'} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" onSubmit={event => { event.preventDefault(); setOpen(false); navigate(`/search?${new URLSearchParams({ q: query.trim() })}`) }}>
      <TextField id={id} type="search" label="Search the archive" placeholder="Title, course, or faculty" maxLength={160} value={query} onFocus={() => setOpen(true)} onChange={event => { setQuery(event.target.value); setOpen(true) }} className={hero ? 'min-h-13 focus-visible:outline-white' : ''} />
      <Button type="submit" variant={hero ? 'secondary' : compact ? 'outline' : 'primary'} className={hero ? 'px-3 focus-visible:outline-white sm:px-6' : ''}>Search {!compact && <Icon name="arrow" className="hidden size-4 sm:block" />}</Button>
    </form>
    {open && suggestions.length > 0 && <ul aria-label="Search suggestions" className="absolute top-full z-30 mt-2 max-h-64 w-full overflow-auto rounded-lg border border-aiu-line bg-white p-1 text-aiu-deep shadow-lg">
      {suggestions.map((item: Data) => <li key={item.url}><Link to={item.url} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg px-3 py-2 text-left text-sm hover:bg-aiu-tint"><span className="break-words">{item.value}</span><span className="font-semibold">{item.label}</span></Link></li>)}
    </ul>}
  </div>
}

export function ArchiveHome({ signedIn, offline }: { signedIn: boolean; offline: boolean }) {
  const recent = useData(signedIn ? '/projects?sort=newest' : null)
  return <>
    <ArchiveHero>
      {signedIn ? <SearchBox id="home-search" hero /> : <div className="flex flex-wrap gap-3"><Link className={`${buttonStyles} bg-aiu-green text-aiu-text hover:bg-[#76c472] focus-visible:outline-white`} to="/signin">University sign in <Icon name="arrow" className="size-4" /></Link><Link className={`${outlineLink} focus-visible:outline-white`} to="/register">Create account</Link></div>}
      {offline && <div className="mt-4 text-aiu-text"><Message tone="error" title="Server unavailable">Start the standalone Express server, then refresh.</Message></div>}
    </ArchiveHero>
    <div className={`${pageWidth} space-y-7 pt-4 sm:space-y-8`}>
      <ArchiveDirectory />
      {!signedIn ? <Link to="/preview" className={linkStyle}>Open archive preview <Icon name="arrow" className="size-4" /></Link> :
        <section aria-labelledby="recent-heading">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4"><h2 id="recent-heading" className="text-2xl font-bold tracking-tight text-aiu-ink">Recent projects</h2><div className="flex flex-wrap gap-x-4"><Link to="/search?featured=1" className={linkStyle}>Featured</Link><Link to="/search" className={linkStyle}>View all <Icon name="arrow" className="size-4" /></Link></div></div>
          <Load state={recent}>{data => data.items.length > 0 ?
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">{data.items.slice(0,3).map((item: Data) => <ArchiveRecordCard key={item.id} title={item.title} type={item.type || 'Project'} detail={[item.course, item.year].filter(Boolean).join(' · ')} to={`/projects/${item.id}`} />)}</div> :
            <Message title="No published projects yet">Check back after the next archive update.</Message>}</Load>
        </section>}
    </div>
  </>
}

const authTitles = { signin: 'Sign in', register: 'Create your account', verify: 'Verify your email', forgot: 'Reset your password', reset: 'Choose a new password' }
export function AuthPage({ mode }: { mode: keyof typeof authTitles }) {
  const session = useSession()
  const registrationFaculties = useData<{ id: string; name: string }[]>(mode === 'register' && session.mode === 'archive' ? '/auth/faculties' : null)
  const facultyOptions = registrationFaculties.data ?? []
  const action = useAction()
  const navigate = useNavigate()
  const location = useLocation()
  const [query] = useSearchParams()
  const token = query.get('token') ?? ''
  const expectsEmail = ['signin','register','forgot'].includes(mode) || (mode === 'verify' && !token)
  const expectsPassword = ['signin','register','reset'].includes(mode)
  const endpoint = { signin: 'login', register: 'register', verify: token ? 'verify' : 'resend', forgot: 'forgot', reset: 'reset' }[mode]
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = values(event)
    void action.run(async () => {
      const result = await api(`/auth/${endpoint}`, { email: get(form,'email'), name: get(form,'name'), password: String(form.get('password') ?? ''), token, ...(mode === 'register' ? { faculty: get(form,'faculty') } : {}) })
      if (mode === 'signin') {
        await session.reload()
        const from = location.state?.from
        navigate(typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/', { replace: true })
      }
      return result
    })
  }
  return <Page title={authTitles[mode]} info={mode === 'register' ? 'Use any valid email address. New accounts are registered as students.' : 'Sign in with your registered email address.'}>
    <Card className="mx-auto max-w-lg p-5 sm:p-6">
      {session.mode === 'preview' && <Message title="Preview mode">For working accounts, run Express and MySQL using the repository setup instructions.</Message>}
      <form key={mode} className="mt-4 grid gap-4" onSubmit={submit}>
        {mode === 'register' && <Field name="name" label="Full name" error={action.fields?.name} required />}
        {expectsEmail && <Field name="email" label="Email address" type="email" error={action.fields?.email} required />}
        {mode === 'register' && <div>
          <Field name="faculty" label="Your faculty" options={facultyOptions} error={action.fields?.faculty} required />
          {session.mode === 'archive' && !registrationFaculties.data && !registrationFaculties.error && <p role="status" className="mt-2 text-sm text-aiu-muted">Loading faculties…</p>}
          {registrationFaculties.error && <Message title="Faculty list unavailable">{registrationFaculties.error} <Button variant="outline" onClick={registrationFaculties.reload}>Retry</Button></Message>}
          {registrationFaculties.data?.length === 0 && <Message title="No faculties are available yet">Ask the archive administrator to add your faculty before you register.</Message>}
        </div>}
        {expectsPassword && <Field name="password" label={mode === 'reset' ? 'New password (6 or more characters)' : 'Password (6 or more characters)'} type="password" error={action.fields?.password} required minLength={6} />}
        {mode === 'reset' && !token ? <Link className={outlineLink} to="/forgot">Request a reset link</Link> : <Button type="submit" disabled={action.busy || session.mode === 'preview' || (mode === 'register' && !facultyOptions.length)}>{mode === 'verify' && !token ? 'Resend verification email' : authTitles[mode]}</Button>}
      </form>
      <Feedback action={action} />
      <div className="mt-3 flex flex-wrap gap-x-4">
        {mode !== 'signin' && <Link to="/signin" className={linkStyle}>Sign in</Link>}
        {mode === 'signin' && <><Link to="/register" className={linkStyle}>Register</Link><Link to="/forgot" className={linkStyle}>Forgot password?</Link><Link to="/verify" className={linkStyle}>Resend verification</Link></>}
      </div>
    </Card>
  </Page>
}

const modes = [{ id:'keyword', name:'Keyword' }, { id:'meaning', name:'Meaning-based' }]
const projectTypes = ['project','assignment','capstone'].map(name => ({ id:name, name }))
const booleanOptions = [{ id:'yes', name:'Yes' }, { id:'no', name:'No' }]
const sorts = [{ id:'relevance',name:'Relevance' }, { id:'newest',name:'Newest' }, { id:'rating',name:'Highest rated' }, { id:'views',name:'Most viewed' }]

export function SearchPage() {
  const [query, setQuery] = useSearchParams()
  const q = query.get('q') ?? ''
  const catalog = useData('/catalog')
  const searches = useData('/searches')
  const action = useAction(searches.reload)
  const result = useData(`/projects?${new URLSearchParams([...query, ...(q ? [['record','1']] : [])])}`)
  const cleaned = () => Object.fromEntries([...query].filter(([key]) => !['page','record'].includes(key)))
  const options = (name: string) => (catalog.data?.[name] ?? []) as { id: string; name: string }[]
  const facultyName = options('faculties').find(item => String(item.id) === query.get('faculty'))?.name
  const courseName = options('courses').find(item => String(item.id) === query.get('course'))?.name
  const scope = [facultyName, courseName].filter(Boolean).join(' · ')
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setQuery(new URLSearchParams([...values(event)].filter(([,value]) => Boolean(String(value).trim())).map(([key,value]) => [key,String(value).trim()])))
  }
  const select = (name: string, label: string, opts: { id: string | number; name: string }[]) => <Field key={name} name={name} label={label} defaultValue={query.get(name) ?? (name === 'sort' ? 'relevance' : name === 'mode' ? 'keyword' : '')} options={opts} />
  return <Page title={query.get('featured') === '1' ? 'Featured projects' : 'Search the archive'} info={scope ? `Searching within: ${scope}` : 'Find published work by keyword, faculty, course, or tool. Search filters are shareable using this page’s URL.'} action={<Link className={outlineLink} to={`/collections?group=${query.has('course') ? 'course' : 'faculty'}`}>Browse collections</Link>}>
    <Card className="mb-5 p-4 sm:p-5">
      <form onSubmit={apply} key={`${query}:${catalog.data ? 'catalog' : 'pending'}`} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2"><Field name="q" label="Keywords" defaultValue={q} type="search" placeholder="Search project titles, text, and tools" /></div>
        {select('mode','Search mode',modes)}{select('sort','Sort by',sorts)}
        {select('faculty','Faculty',options('faculties'))}{select('course','Course',options('courses'))}{select('year','Year',(catalog.data?.years ?? []).map((item: Data) => ({ id:item.year,name:String(item.year) })))}{select('type','Project type',projectTypes)}
        {select('lecturer','Lecturer',options('lecturers'))}{select('tool','Tool',options('tools'))}{select('demo','Has demo',booleanOptions)}{select('source','Has available source code',booleanOptions)}
        {query.has('tag') && <input type="hidden" name="tag" value={query.get('tag') ?? ''} />}
        {query.get('featured') === '1' && <input type="hidden" name="featured" value="1" />}
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2"><Button type="submit">Apply search</Button><Link className={outlineLink} to="/search">Clear filters</Link></div>
      </form>
      {catalog.error && <Message tone="error" title="Filters could not load">{catalog.error}</Message>}
    </Card>
    <Load state={result}>{data => <>
      <div className="mb-4 flex flex-wrap items-center gap-3"><h2 className="text-2xl font-bold text-aiu-ink">{data.total} {data.total === 1 ? 'result' : 'results'}</h2>{data.meaningUnavailable && <span className="text-sm font-medium text-aiu-muted">Meaning-based results are unavailable; showing keyword matches.</span>}</div>
      <Tiles items={data.items} query={q} empty="No exact results." />
      {data.close.length > 0 && <Card className="mt-4 p-4"><h3 className="font-semibold">Close matches</h3><ul>{data.close.map((item: Data) => <li key={item.id}><Link to={`/projects/${item.id}`} className={linkStyle}>{item.title} · {item.course}</Link></li>)}</ul></Card>}
      {!data.items.length && <Link to="/ideas" className={`${linkStyle} mt-2`}>Check a topic or visit the ideas board <Icon name="arrow" className="size-4" /></Link>}
      <Pagination page={data.page} total={data.pages} onChange={page => setQuery({ ...cleaned(), page:String(page) })} />
    </>}</Load>
    <Card className="mt-6 p-5">
      <h2 className="mb-3 text-xl font-semibold">Save this search</h2>
      <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); const form = values(event); void action.send('/searches', { label:get(form,'label'), query:cleaned() }) }}><Field name="label" label="Search name" required /><Button type="submit">Save search</Button></form>
      <Feedback action={action} />
      <Load state={searches}>{data => <div className="mt-4 grid gap-4 sm:grid-cols-2">{(['saved','recent'] as const).map(key => <div key={key}><h3 className="mb-1 font-semibold capitalize">{key} searches</h3>
        {!data[key].length && <p className="text-sm text-aiu-muted">No {key} searches yet.</p>}
        {data[key].map((item: Data) => <div className="flex flex-wrap items-center gap-3" key={item.id}><Link className={linkStyle} to={`/search?${new URLSearchParams(Object.entries(item.query_state).map(([name,value]) => [name,String(value)]))}`}>{item.label || item.query_state.q || 'Filtered projects'}</Link>{key === 'saved' && <Button variant="outline" onClick={() => action.send(`/searches/${item.id}`, undefined, 'DELETE')}>Remove</Button>}</div>)}</div>)}</div>}</Load>
    </Card>
  </Page>
}
