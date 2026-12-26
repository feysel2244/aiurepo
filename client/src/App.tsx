// Route shell shared by the standalone archive and the empty Make preview.
import { useState } from 'react'
import { Link, NavLink, Outlet, RouterProvider, createBrowserRouter, useLocation, useNavigate } from 'react-router'
import ArchiveHero from './components/ArchiveHero'
import ArchiveDirectory from './components/ArchiveDirectory'
import { Card, Icon, Message, buttonStyles } from './components/ui'
import { Member, SessionProvider, api, useSession } from './archive-api'
import { ArchiveHome, AuthPage, SearchPage, SearchBox } from './pages/discovery'
import { EditPage, ProjectPage, Submissions, Bookmarks, AuthorPage } from './pages/projects'
import { AdminPage, ReviewPage, StatsPage, IdeasPage, ResourcesPage, ContactPage } from './pages/community'
import CollectionsPage from './pages/collections'
import SupportPage, { supportLinks } from './pages/support'

const shell = 'mx-auto w-full max-w-[1248px] px-5 sm:px-8 lg:px-12'

function ArchiveFooter({ preview, signedIn }: { preview: boolean; signedIn: boolean }) {
  const collections = preview ? '/preview/collections' : '/collections'
  const groups = [
    { title: 'Explore', links: [
      signedIn && !preview ? ['Search the archive', '/search'] : ['Archive preview', '/preview'],
      ['Browse courses', `${collections}?group=course`],
      ['Browse faculties', `${collections}?group=faculty`],
      ...(signedIn && !preview ? [['Submit a project', '/upload']] : []),
    ] },
    { title: 'Support', links: supportLinks },
  ]

  return <footer className="mt-16 bg-aiu-ink text-aiu-tint">
    <div className={shell}>
      <div className="grid grid-cols-2 gap-x-4 gap-y-6 py-8 sm:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1fr)] sm:gap-8 sm:py-10 lg:gap-12">
        <div className="col-span-2 min-w-0 sm:col-span-1">
          <Link to="/" className="inline-flex min-h-11 items-center gap-3 rounded-md text-white">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-aiu"><Icon name="book" className="size-5" /></span>
            <span className="text-2xl font-bold tracking-[-0.055em]">repoaiu<span aria-hidden="true" className="text-aiu-green">.</span></span>
          </Link>
          <p className="mt-2 max-w-[34ch] text-sm leading-relaxed">A student project and assignment archive for Albukhary International University.</p>
        </div>
        {groups.map(({ title, links }) => <nav key={title} aria-label={`Footer ${title.toLowerCase()}`} className="min-w-0">
          <h2 className="text-base font-semibold text-white">{title}</h2>
          <ul className="mt-1">
            {links.map(([label, to]) => <li key={to}>
              <Link to={to} className="inline-flex min-h-11 items-center rounded-sm text-sm leading-5 hover:text-white hover:underline hover:underline-offset-4">{label}</Link>
            </li>)}
          </ul>
        </nav>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-aiu-tint/25 py-5 text-sm">
        <span>© {new Date().getFullYear()} repoaiu</span>
        <span>Albukhary International University · Kedah, Malaysia</span>
      </div>
    </div>
  </footer>
}

function Layout() {
  const [menu, setMenu] = useState(false)
  const session = useSession()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [accountError, setAccountError] = useState('')
  const member = session.user
  const previewMode = session.mode === 'preview' || session.mode === 'loading'
  const navigation = member ? [
    ['Collections','/collections'], ['Search','/search'], ['My submissions','/submissions'], ['Ideas','/ideas'], ['Resources','/resources'],
    ...(member.role !== 'student' ? [['Reviews','/reviews']] : []),
    ...(member.role === 'professor' || member.role === 'admin' ? [['Statistics','/statistics']] : []),
    ...(member.role === 'admin' ? [['Admin','/admin']] : []),
  ] : [['Browse archive', previewMode ? '/' : '/preview'], ['Collections','/collections'], ['Archive guide','/archive-guide']]
  return <>
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3">Skip to main content</a>
    <header className="border-b border-aiu-line bg-aiu-bg text-aiu-ink">
      <div className={`${shell} flex min-h-[68px] flex-wrap items-center justify-between gap-x-4 py-2`}>
        <Link to="/" onClick={() => setMenu(false)} className="inline-flex min-h-12 min-w-0 items-center gap-3 rounded-lg">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-aiu text-white"><Icon name="book" className="size-5" /></span>
          <span className="block text-[25px] leading-tight font-bold tracking-[-0.055em]">repoaiu<span aria-hidden="true" className="text-aiu">.</span></span>
        </Link>
        <button type="button" aria-controls="archive-nav" aria-expanded={menu} aria-label={menu ? 'Close navigation' : 'Open navigation'} onClick={() => setMenu(!menu)} className="grid size-11 place-items-center rounded-lg border border-aiu-line md:hidden"><Icon name={menu ? 'close' : 'menu'} /></button>
        <nav aria-label="Main" id="archive-nav" className={`${menu ? 'flex' : 'hidden'} min-w-0 w-full flex-wrap items-center gap-x-6 gap-y-2 pb-2 md:flex md:w-auto md:pb-0`}>
          {navigation.map(([label, to]) => <NavLink end key={to} to={to} onClick={() => setMenu(false)} className={({ isActive }) => `inline-flex min-h-11 items-center border-b-2 px-1 text-sm font-semibold hover:text-aiu ${isActive ? 'border-aiu text-aiu' : 'border-transparent text-aiu-muted'}`}>{label}</NavLink>)}
          {member ? <details className="relative">
            <summary className="flex min-h-11 cursor-pointer items-center rounded-lg border border-aiu-line px-3 text-sm font-semibold">Account</summary>
            <div className="absolute right-auto z-30 w-48 rounded-lg border border-aiu-line bg-white p-2 text-aiu-deep shadow-lg md:right-0">
              <p className="break-words px-2 py-1 text-sm font-semibold">{member.name}</p>
              {member.role === 'student' && member.faculty_name && <p className="break-words px-2 pb-1 text-sm text-aiu-muted">{member.faculty_name}</p>}
              <Link to={`/authors/${member.id}`} className="flex min-h-11 items-center px-2 text-sm hover:underline" onClick={event => event.currentTarget.closest('details')?.removeAttribute('open')}>My profile</Link>
              <Link to="/bookmarks" className="flex min-h-11 items-center px-2 text-sm hover:underline" onClick={event => event.currentTarget.closest('details')?.removeAttribute('open')}>Bookmarks</Link>
              <button className="min-h-11 px-2 text-sm font-semibold hover:underline" onClick={async () => { try { await api('/auth/logout', {}); await session.reload(); setMenu(false); navigate('/signin') } catch (error) { setAccountError((error as Error).message) } }}>Sign out</button>
            </div>
          </details> : <Link to="/signin" onClick={() => setMenu(false)} className={`${buttonStyles} bg-aiu text-white hover:bg-aiu-deep`}>Sign in <Icon name="arrow" className="size-4" /></Link>}
        </nav>
        {member && pathname !== '/' && <div className={`${menu ? 'block' : 'hidden'} relative z-20 w-full max-w-lg pb-2 md:block`}><SearchBox id="header-search" compact /></div>}
        {accountError && <p role="alert" className="w-full text-sm">{accountError}</p>}
      </div>
    </header>
    <main id="main-content" tabIndex={-1}><Outlet /></main>
    <ArchiveFooter preview={session.mode === 'preview' || pathname === '/preview' || pathname.startsWith('/preview/')} signedIn={Boolean(member)} />
  </>
}

function Preview() {
  return <>
    <ArchiveHero><p className="leading-7 text-white">The archive preview is ready for official university records.</p></ArchiveHero>
    <div className={`${shell} space-y-7 pt-4 sm:space-y-8`}>
      <ArchiveDirectory preview />
      <Message title="No archive records have been loaded">Official university records will appear here after they are added to the database.</Message>
    </div>
  </>
}

const guide = [
  { title: 'Learn from examples', body: 'Compare how earlier projects framed a problem, chose a method, and explained their results.' },
  { title: 'Cite what you build on', body: 'Credit the original authors when you use their ideas or methods. Submit your own work, not a copy.' },
  { title: 'Respect privacy', body: 'Only share material you have permission to publish. Leave grades, student IDs, and private contact details out of submissions.' },
]

function Guide() {
  return <section className={`${shell} pt-12`}>
    <p className="text-xs font-bold tracking-[0.13em] text-aiu-deep uppercase">Academic archive</p>
    <h1 className="mt-2 font-editorial text-4xl font-semibold tracking-tight text-aiu-ink">Archive guide</h1>
    <p className="mt-3 max-w-2xl leading-7 text-aiu-muted">The archive is for learning from earlier work while protecting its authors. Published work is available to verified university members, and files may have additional restrictions.</p>
    <div className="mt-6 grid gap-4 md:grid-cols-3">{guide.map(item => <Card key={item.title} className="p-5"><h2 className="text-xl font-semibold text-aiu-ink">{item.title}</h2><p className="mt-2 leading-7 text-aiu-muted">{item.body}</p></Card>)}</div>
    <Link to="/" className={`${buttonStyles} mt-6 bg-aiu text-white hover:bg-aiu-deep`}><Icon name="left" className="size-4" /> Back to archive</Link>
  </section>
}

function NotFound() {
  return <section className={`${shell} pt-12`}><h1 className="text-[32px] font-bold text-aiu-ink">Page not found</h1><p className="mt-3 text-aiu-muted">This page isn’t part of the archive.</p><Link to="/" className={`${buttonStyles} mt-6 bg-aiu text-white hover:bg-aiu-deep`}>Back to the archive</Link></section>
}

function Home() {
  const session = useSession()
  if (session.mode === 'preview' || session.mode === 'loading') return <Preview />
  return <ArchiveHome signedIn={Boolean(session.user)} offline={session.mode === 'offline'} />
}

const router = createBrowserRouter([
  { path: '/', Component: Layout, children: [
    { index: true, Component: Home },
    { path: 'preview', Component: Preview },
    { path: 'collections', Component: CollectionsPage },
    { path: 'preview/collections', Component: CollectionsPage },
    { path: 'archive-guide', Component: Guide },
    ...(['about','contact','terms','privacy'] as const).map(section => ({ path: section, element: <SupportPage section={section} /> })),
    ...(['signin','register','verify','forgot','reset'] as const).map(path => ({ path, element: <AuthPage mode={path} /> })),
    { path: 'search', element: <Member><SearchPage /></Member> },
    { path: 'projects/:id', element: <Member><ProjectPage /></Member> },
    { path: 'upload', element: <Member><EditPage /></Member> },
    { path: 'edit/:id', element: <Member><EditPage /></Member> },
    { path: 'submissions', element: <Member><Submissions /></Member> },
    { path: 'bookmarks', element: <Member><Bookmarks /></Member> },
    { path: 'authors/:id', element: <Member><AuthorPage /></Member> },
    { path: 'reviews', element: <Member roles={['reviewer','professor','admin']}><ReviewPage /></Member> },
    { path: 'statistics', element: <Member roles={['professor','admin']}><StatsPage /></Member> },
    { path: 'admin', element: <Member roles={['admin']}><AdminPage /></Member> },
    { path: 'ideas', element: <Member><IdeasPage /></Member> },
    { path: 'resources', element: <Member><ResourcesPage /></Member> },
    { path: 'help', element: <Member><ContactPage /></Member> },
    { path: '*', Component: NotFound },
  ] },
], { basename: new URL(import.meta.env.BASE_URL, window.location.origin).pathname })

export default function App() {
  return <SessionProvider><RouterProvider router={router} /></SessionProvider>
}
