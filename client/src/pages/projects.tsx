// Project details, citations, upload/edit, submissions, bookmarks and author profiles.
import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api, useData, useSession, type CourseChoice, type Data } from '../archive-api'
import CoursePicker from '../components/CoursePicker'
import { Button, Card, Icon, Message, StatusBadge } from '../components/ui'
import { Check, Feedback, Field, Load, Page, Tiles, facultyStaff, formatDate, get, linkStyle, outlineLink, primaryLink, split, useAction, values } from '../components/archive-fields'

export const fileKinds = ['document','presentation','source'].map(name => ({ id:name, name }))
const projectTypes = ['project','assignment','capstone'].map(name => ({ id:name, name }))
const badge = { draft:'Draft', pending:'Pending', published:'Published', returned:'Returned', removed:'Removed' } as const

function citation(p: Data) {
  const names = p.authors.map((author: Data) => {
    const parts = author.credit_name.trim().split(/\s+/)
    const last = parts.pop()
    return parts.length ? `${last}, ${parts.map((value: string) => `${Array.from(value)[0]}.`).join(' ')}` : last
  })
  const credits = names.length > 1 ? `${names.slice(0,-1).join(', ')}, & ${names.at(-1)}` : names[0] ?? 'Unknown author'
  const type = p.type === 'assignment' ? 'Course assignment' : p.type === 'capstone' ? 'Capstone project' : 'Student project'
  return `${credits} (${p.year}). ${p.title.replace(/\.$/,'')} [${type}]. repoaiu. ${window.location.origin}/projects/${p.id}`
}

function RatingStars({ value, onChange }: { value: number; onChange: (score: number) => void }) {
  const [hovered, setHovered] = useState(0)
  const shown = hovered || value
  return <div role="radiogroup" aria-label="Your rating" className="flex items-center gap-1" onMouseLeave={() => setHovered(0)}>
    {[1,2,3,4,5].map(star => <button key={star} type="button" role="radio" aria-checked={value === star} aria-label={`${star} star${star === 1 ? '' : 's'}`}
      onMouseEnter={() => setHovered(star)} onFocus={() => setHovered(star)} onBlur={() => setHovered(0)} onClick={() => onChange(star)}
      className="rounded p-1 text-amber-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aiu-deep">
      <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-9 ${star <= shown ? 'fill-current' : 'fill-none'}`} stroke="currentColor" strokeWidth="1.7">
        <path strokeLinejoin="round" d="m12 2.8 2.82 5.72 6.31.92-4.57 4.45 1.08 6.29L12 17.21l-5.64 2.97 1.08-6.29-4.57-4.45 6.31-.92L12 2.8Z" />
      </svg>
    </button>)}</div>
}

export function ProjectPage() {
  const key = useParams().id!
  const data = useData(`/projects/${encodeURIComponent(key)}?view=1`)
  const { user } = useSession()
  const action = useAction(data.reload)
  const [copied, setCopied] = useState('')
  const [ratingChoice, setRatingChoice] = useState<{ project: string; score: number } | null>(null)
  const selectedRating = ratingChoice?.project === key ? ratingChoice.score : null
  const formAction = (event: FormEvent<HTMLFormElement>, route: string, field: string) => {
    event.preventDefault()
    void action.send(`/projects/${key}/${route}`, { [field]:get(values(event),field) })
  }
  return <Page title={data.data?.title ?? 'Project details'} info={data.data ? `${data.data.course} · ${data.data.year} · ${data.data.type}` : undefined}
    action={data.data?.editable && <Link to={`/edit/${key}`} className={outlineLink}>Edit submission</Link>}>
    <Load state={data}>{p => <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(270px,0.45fr)]">
      <div className="min-w-0 space-y-5">
        <Card className="p-5">
          <div className="mb-3 flex flex-wrap items-center gap-2"><StatusBadge status={badge[p.status as keyof typeof badge]} />{p.featured && <StatusBadge status="Featured" />}</div>
          <h2 className="text-2xl font-semibold text-aiu-ink">Summary</h2><p className="mt-2 whitespace-pre-wrap break-words leading-7 text-aiu-muted">{p.summary}</p>
          <div className="mt-4 flex flex-wrap gap-2">{p.tags.map((tag: Data) => <Link className={outlineLink} key={tag.id} to={`/search?tag=${tag.id}`}>{tag.name}</Link>)}</div>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="font-semibold">Faculty</dt><dd>{p.faculty}</dd></div>
            <div><dt className="font-semibold">Lecturer</dt><dd>{p.lecturer_name ?? 'Not listed'}</dd></div>
            <div><dt className="font-semibold">Tools</dt><dd>{p.tools.length ? p.tools.map((tool: Data) => tool.name).join(', ') : 'Not listed'}</dd></div>
            <div><dt className="font-semibold">Authors</dt><dd>{p.authors.map((author: Data, i: number) => <span key={i} className="mr-2 inline-block">{author.user_id ? <Link className={linkStyle} to={`/authors/${author.user_id}`}>{author.credit_name}</Link> : author.credit_name}{Boolean(author.open_to_questions) && <span className="ml-1 text-xs font-semibold text-aiu-deep">Open to questions</span>}</span>)}</dd></div>
          </dl>
          {p.demo && <a href={p.demo} target="_blank" rel="noreferrer" className={linkStyle}>Open project demo <Icon name="arrow" className="size-4" /></a>}
          {p.parent && <p className="mt-2 text-sm font-medium">Builds on: <Link className={linkStyle} to={`/projects/${p.parent}`}>{p.parent_title}</Link></p>}
        </Card>
        {p.published && <Card className="p-5">
          <h2 className="text-2xl font-semibold text-aiu-ink">Comments</h2>
          {p.authors.some((author: Data) => author.open_to_questions) && <p className="mt-1 text-sm text-aiu-muted">Ask an author a question about their project in the comments.</p>}
          <form className="mt-4 grid gap-3" onSubmit={event => formAction(event,'comments','body')}><Field name="body" label="Write a comment" multiline required /><Button type="submit" className="justify-self-start" disabled={action.busy}>Post comment</Button></form>
          {!p.comments.length && <p className="mt-4 text-sm text-aiu-muted">No comments yet.</p>}
          {p.comments.map((comment: Data) => <article className="mt-3 border-t border-aiu-line pt-3" key={comment.id}><div className="flex flex-wrap items-center gap-3"><Link className={linkStyle} to={`/authors/${comment.user_id}`}>{comment.name}</Link><time className="text-sm text-aiu-muted">{formatDate(comment.created_at)}</time></div><p className="whitespace-pre-wrap break-words text-sm leading-6">{comment.body}</p></article>)}
        </Card>}
        {p.related.length > 0 && <Card className="p-5"><h2 className="text-xl font-semibold">Related projects</h2><ul>{p.related.map((entry: Data) => <li key={entry.id}><Link className={linkStyle} to={`/projects/${entry.id}`}>{entry.title}</Link></li>)}</ul></Card>}
      </div>
      <aside className="min-w-0 space-y-5">
        <Feedback action={action} />
        <Card className="p-5"><h2 className="text-xl font-semibold">Project files</h2>{p.files.length ? p.files.map((file: Data) => <div className="border-b border-aiu-line pb-2 last:border-0" key={file.id}>
          <a className={linkStyle} href={`/api/files/${file.id}`}><Icon name="file" className="size-4" /> <span className="break-all">{file.original_name}</span></a>
          <p className="text-sm text-aiu-muted">{file.kind.toUpperCase()} · {Math.ceil(file.byte_size/1024)} KB {Boolean(file.hidden) && '· Hidden'} {file.release_at && `· Release ${formatDate(file.release_at)}`}</p>
          {user && facultyStaff.some(role => role === user.role) && ['pending','published'].includes(p.status) && <form className="mt-2 grid gap-2" onSubmit={event => {
            event.preventDefault(); const form = values(event); const release = get(form,'release')
            void action.send(`/projects/${key}/visibility`, { file:String(file.id), hidden:form.has('hidden'), release:release ? new Date(release).toISOString() : null }, 'PATCH')
          }}><Field name="release" label="Release date and time (local)" type="datetime-local" defaultValue={file.release_at ? new Date(new Date(file.release_at).getTime() - new Date(file.release_at).getTimezoneOffset()*60_000).toISOString().slice(0,16) : undefined} /><Check name="hidden" checked={Boolean(file.hidden)}>Hide this file until manually enabled</Check><Button type="submit" variant="outline">Update visibility</Button></form>}
        </div>) : <p className="mt-2 text-sm text-aiu-muted">No files are available to this account.</p>}</Card>
        {p.published && <>
          <Card className="p-5"><h2 className="text-xl font-semibold">APA 7th citation</h2><p className="mt-2 break-words text-sm leading-6 text-aiu-muted">{citation(p)}</p><Button className="mt-3" variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(citation(p)); setCopied('Citation copied.') } catch { setCopied('Could not copy automatically. Select the citation text to copy it.') } }}>Copy citation</Button><p role="status" className="mt-1 text-sm text-aiu-muted">{copied}</p></Card>
          <Card className="p-5"><h2 className="text-xl font-semibold">Save and rate</h2><p className="mt-2 text-sm text-aiu-muted">{p.rating.count ? `${Number(p.rating.average).toFixed(1)} out of 5 · ${p.rating.count} ratings` : 'No ratings yet.'}</p>
            <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); void action.send(`/projects/${key}/rating`, { score:selectedRating ?? Number(p.rating.mine ?? 0) }) }}>
              <div><p className="mb-1 font-semibold">Your rating</p><RatingStars value={selectedRating ?? Number(p.rating.mine ?? 0)} onChange={score => setRatingChoice({ project:key, score })} /></div>
              <Button type="submit" disabled={action.busy || (selectedRating ?? Number(p.rating.mine ?? 0)) < 1}>Rate</Button>
            </form><Button variant="outline" className="mt-3" aria-pressed={p.bookmarked} onClick={() => action.send(`/projects/${key}/bookmark`, { saved:!p.bookmarked })}>{p.bookmarked ? 'Remove bookmark' : 'Bookmark project'}</Button>
          </Card>
          <Card className="p-5"><h2 className="text-xl font-semibold">Report this project</h2><form className="mt-3 grid gap-3" onSubmit={event => formAction(event,'report','reason')}><Field name="reason" label="Reason for reporting" multiline required /><Button variant="outline" type="submit">Send report</Button></form></Card>
          {user && facultyStaff.some(role => role === user.role) && <Button variant="secondary" onClick={() => action.send(`/projects/${key}/featured`, { featured:!p.featured }, 'PATCH')}>{p.featured ? 'Unfeature project' : 'Feature project'}</Button>}
          {user?.role === 'admin' && <Card className="p-5"><h2 className="text-xl font-semibold">Remove content</h2><form className="mt-3 grid gap-3" onSubmit={event => { event.preventDefault(); void action.send(`/admin/projects/${key}/remove`, { reason:get(values(event),'reason') }) }}><Field name="reason" label="Removal reason" required /><Button variant="outline" type="submit">Remove from archive</Button></form></Card>}
        </>}
      </aside>
    </div>}</Load>
  </Page>
}

function Editor({ project, catalog, reload }: { project?: Data; catalog: Data; reload: () => void }) {
  const navigate = useNavigate()
  const formRef = useRef<HTMLFormElement>(null)
  const key = project?.id
  const actions = useAction()
  const fileActions = useAction(reload)
  const [confirmation, setConfirmation] = useState(false)
  const fields = actions.fields ?? {}
  const submit = (send: boolean) => {
    const form = formRef.current
    if (!form?.reportValidity()) return
    const data = new FormData(form)
    const authors = get(data,'authors').split(/\n+/).filter(Boolean).map(line => {
      const [name, email] = line.split('|').map(value => value.trim())
      return { name, ...(email ? { email } : {}) }
    })
    const body = { title:get(data,'title'),summary:get(data,'summary'),course:get(data,'course'),lecturer:get(data,'lecturer') || null,year:Number(get(data,'year')),type:get(data,'type'),authors,tools:split(get(data,'tools')),tags:split(get(data,'tags')),demo:get(data,'demo') || null,parent:get(data,'parent') || null,consent:data.has('consent') }
    void actions.run(async () => {
      const result = await api(key ? `/projects/${key}` : '/projects', body, key ? 'PUT' : 'POST')
      if (send) {
        const submitted = await api(`/projects/${result.id}/submit`, {})
        navigate('/submissions')
        return submitted
      }
      if (!key) navigate(`/edit/${result.id}`, { state:{ saved:true } })
      else setConfirmation(true)
      return result
    })
  }
  return <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(270px,0.48fr)]">
    <Card className="p-5">
      <form ref={formRef} className="grid gap-4" onSubmit={event => { event.preventDefault(); submit(false) }}>
        <Field name="title" label="Project title" defaultValue={project?.title} error={fields.title} required />
        <Field name="summary" label="Summary (edit suggestions before submitting)" defaultValue={project?.summary} error={fields.summary} multiline required />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field name="course" label="Course or programme" options={catalog.courses.map((c: Data) => ({ id:c.id,name:`${c.code ? `${c.code} · ` : ''}${c.name}` }))} defaultValue={project?.course_id} error={fields.course} required />
          <Field name="lecturer" label="Lecturer (optional)" options={catalog.lecturers} defaultValue={project?.lecturer_id} error={fields.lecturer} />
          <Field name="year" label="Academic year" type="number" min={1900} max={2200} defaultValue={project?.year ?? new Date().getFullYear()} error={fields.year} required />
          <Field name="type" label="Project type" options={projectTypes} defaultValue={project?.type} error={fields.type} required />
        </div>
        <Field name="authors" label="Co-authors (one per line; optional | university email)" multiline defaultValue={project?.authors.slice(1).map((a: Data) => a.email ? `${a.credit_name} | ${a.email}` : a.credit_name).join('\n')} />
        <div className="grid gap-3 sm:grid-cols-2"><Field name="tools" label="Tools (comma-separated)" defaultValue={project?.tools.map((item: Data) => item.name).join(', ')} /><Field name="tags" label="Tags (comma-separated)" defaultValue={project?.tags.map((item: Data) => item.name).join(', ')} /></div>
        <Field name="demo" label="Public demo URL (optional)" type="url" defaultValue={project?.demo} error={fields.demo} />
        <Field name="parent" label="Builds on published project ID (optional)" type="number" min={1} defaultValue={project?.parent} error={fields.parent} />
        <Check name="consent" checked={project?.consent}>I confirm authorship, co-author consent, and permission to publish these materials.</Check>
        <div className="flex flex-wrap gap-3"><Button type="submit" disabled={actions.busy}>Save draft</Button>{key && <Button variant="secondary" disabled={actions.busy} onClick={() => submit(true)}>Submit for review</Button>}</div>
      </form>
      <Feedback action={actions} />
      {confirmation && !actions.error && <p className="text-sm text-aiu-muted">Files can be managed from the upload panel.</p>}
    </Card>
    <aside className="space-y-5">
      <Card className="p-5"><h2 className="text-xl font-semibold">Upload files</h2><p className="mt-2 text-sm leading-6 text-aiu-muted">PDF, PPTX or ZIP, up to 25 MB each. ZIP contents are not checked for secrets.</p>
        {key ? <><form className="mt-3 grid gap-3" onSubmit={event => { event.preventDefault(); void fileActions.send(`/projects/${key}/files`, values(event)) }}>
          <Field name="file" label="Choose a file" type="file" accept=".pdf,.pptx,.zip" required /><Field name="purpose" label="File purpose" options={fileKinds} defaultValue="document" required /><Button type="submit" disabled={fileActions.busy}>Upload file</Button>
        </form>{project.files.map((file: Data) => <div key={file.id} className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-aiu-line pt-2"><a className={`${linkStyle} break-all`} href={`/api/files/${file.id}`}>{file.original_name}</a><Button variant="outline" onClick={() => fileActions.send(`/projects/${key}/files/${file.id}`, undefined, 'DELETE')}>Remove</Button></div>)}</> :
          <p className="mt-3 text-sm text-aiu-deep">Save the draft first to make file uploads available.</p>}
        <Feedback action={fileActions} />
      </Card>
      <Card className="p-5"><h2 className="text-xl font-semibold">Optional AI draft</h2><p className="mt-2 text-sm leading-6 text-aiu-muted">Use non-sensitive notes only. Gemini suggests copy; you decide what to save.</p>
        <form className="mt-3 grid gap-3" onSubmit={event => {
          event.preventDefault()
          const notes = get(values(event),'notes')
          void actions.run(async () => {
            const result = await api('/ai/draft', { notes })
            const form = formRef.current
            if (form) {
              const summary = form.elements.namedItem('summary') as HTMLTextAreaElement
              const tags = form.elements.namedItem('tags') as HTMLInputElement
              summary.value = result.summary; tags.value = result.tags.join(', '); summary.focus()
            }
            return { message:'Draft suggestions added. Review and edit before saving.' }
          })
        }}><Field name="notes" label="Project notes" multiline required /><Button type="submit" variant="outline" disabled={actions.busy}>Suggest summary and tags</Button></form>
      </Card>
    </aside>
  </div>
}

export function EditPage() {
  const key = useParams().id
  const catalogue = useData('/catalog')
  const record = useData(key ? `/projects/${encodeURIComponent(key)}` : null)
  return <Page title={key ? 'Edit submission' : 'New submission'} info="Save a draft, upload your files, and submit when you’re ready for review.">
    <Load state={catalogue}>{catalog => key ? <Load state={record}>{project => project.editable ? <Editor key={key} project={project} catalog={catalog} reload={record.reload} /> : <Message title="This project cannot be edited">Only your own drafts and returned submissions can be edited.</Message>}</Load> : <Editor catalog={catalog} reload={record.reload} />}</Load>
  </Page>
}

export function Submissions() {
  const data = useData('/submissions')
  const action = useAction(data.reload)
  const [withdraw, setWithdraw] = useState('')
  return <Page title="My submissions" info="Manage drafts and track work through review." action={<Link className={primaryLink} to="/upload">New submission <Icon name="arrow" className="size-4" /></Link>}>
    <Feedback action={action} />
    <Load state={data}>{items => items.length ? <div className="space-y-3">{items.map((p: Data) => <Card className="p-5" key={p.id}>
      <div className="flex flex-wrap items-start justify-between gap-3"><div><StatusBadge status={badge[p.status as keyof typeof badge]} /><h2 className="mt-2 break-words text-xl font-semibold">{p.title}</h2><p className="text-sm text-aiu-muted">Updated {formatDate(p.updated_at)}</p></div><div className="flex flex-wrap gap-2">{['draft','returned'].includes(p.status) && <Link className={outlineLink} to={`/edit/${p.id}`}>{p.status === 'returned' ? 'Edit and resubmit' : 'Edit draft'}</Link>}{p.status !== 'removed' && <Link className={outlineLink} to={`/projects/${p.id}`}>View</Link>}{p.status === 'published' && !p.withdrawal_pending && <Button variant="outline" onClick={() => setWithdraw(withdraw === p.id ? '' : p.id)}>Request withdrawal</Button>}</div></div>
      {p.status === 'returned' && p.return_reason && <p className="mt-3 rounded-lg bg-orange-50 p-3 text-sm text-orange-950">Return reason: {p.return_reason}</p>}
      {Boolean(p.withdrawal_pending) && <p className="mt-3 text-sm text-aiu-muted">Withdrawal request pending.</p>}
      {withdraw === p.id && <form className="mt-4 grid max-w-lg gap-3" onSubmit={event => { event.preventDefault(); void action.send(`/projects/${p.id}/withdraw`, { reason:get(values(event),'reason') }).then(result => { if (result) setWithdraw('') }) }}><Field name="reason" label="Reason for withdrawal" required multiline /><Button type="submit">Send withdrawal request</Button></form>}
    </Card>)}</div> : <Message title="No submissions yet">Create your first draft to get started.</Message>}</Load>
  </Page>
}

export function Bookmarks() {
  const data = useData('/bookmarks')
  return <Page title="Bookmarks" info="Published work you saved for later."><Load state={data}>{items => <Tiles items={items} empty="No bookmarks yet." />}</Load></Page>
}
export function AuthorPage() {
  const key = useParams().id!
  const { user, reload } = useSession()
  const canChooseCourse = user?.role === 'student' && String(user.id) === key
  const courseOptions = useData<CourseChoice[]>(canChooseCourse ? '/auth/courses' : null)
  const courseAction = useAction()
  const data = useData(`/users/${encodeURIComponent(key)}`)
  const action = useAction(data.reload)
  return <Page title={data.data?.name ?? 'Author profile'} info="Only published projects are displayed here.">
    <Feedback action={action} />
    <Load state={data}>{author => <>
      <Card className="mb-5 p-5"><p className="text-sm text-aiu-muted">{author.open_to_questions ? 'Open to questions through project comments.' : 'Not currently open to questions.'}</p>
      {author.own && <form className="mt-2 flex flex-wrap items-center gap-3" onSubmit={event => { event.preventDefault(); void action.send('/profile', { open:values(event).has('open') }, 'PATCH') }}><Check name="open" checked={Boolean(author.open_to_questions)}>I’m open to questions on my published projects</Check><Button type="submit">Save preference</Button></form>}</Card>
      {canChooseCourse && author.own && <Card className="mb-5 p-5">
        <h2 className="text-xl font-semibold text-aiu-ink">Course preference</h2>
        <p className="mt-1 text-sm leading-6 text-aiu-muted">Your course and faculty are not shown on your public profile.</p>
        <Load state={courseOptions}>{options => options.length > 0 ? <form key={user.course_id ?? ''} className="mt-3 grid max-w-lg gap-3" onSubmit={event => {
          event.preventDefault()
          const course = get(values(event),'course')
          void courseAction.run(async () => { const saved = await api('/auth/course', { course }, 'PATCH'); await reload(); return saved })
        }}><CoursePicker courses={options} initial={user.course_id ? String(user.course_id) : ''} error={courseAction.fields?.course} /><Button type="submit" className="justify-self-start" disabled={courseAction.busy}>Save course</Button></form> : <p className="mt-3 text-sm text-aiu-muted">No courses are available yet.</p>}</Load>
        <Feedback action={courseAction} />
      </Card>}
      <Tiles items={author.projects} empty="No published projects from this author yet." />
    </>}</Load>
  </Page>
}
