// Staff reviews, reports and moderation, statistics, ideas, resources and help.
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api, useData, useSession, type Data } from '../archive-api'
import { Button, Card, Message, StatusBadge } from '../components/ui'
import { Check, Feedback, Field, Load, Page, facultyStaff, formatDate, get, linkStyle, outlineLink, useAction, values } from '../components/archive-fields'
import { fileKinds } from './projects'

const checklist = [
  ['complete','Required fields are complete and files open.'],
  ['consent','Authors are named and publication consent is confirmed.'],
  ['privacy','No grades, identifiers, phone numbers, or other private data.'],
  ['citations','Sources are cited and similarity warnings checked.'],
  ['release','Files may be shared now or have a release date.'],
  ['safety','File types are acceptable; no passwords or keys.'],
]

function ReviewCase({ item, reload }: { item: Data; reload: () => void }) {
  const key = item.id
  const { user } = useSession()
  const details = useData(`/projects/${key}`)
  const flags = useData(`/reviews/${key}/flags`)
  const action = useAction(() => { flags.reload(); reload() })
  return <Card className="p-5">
    <h2 className="text-2xl font-semibold text-aiu-ink">{item.title}</h2>
    <Load state={details}>{p => <><p className="my-2 whitespace-pre-wrap break-words text-sm leading-6 text-aiu-muted">{p.summary}</p>
      {p.files.map((file: Data) => <a className={`${linkStyle} mr-3 break-all`} key={file.id} href={`/api/files/${file.id}`}>{file.original_name}</a>)}
      <Link className={outlineLink} to={`/projects/${key}`}>Open project details</Link></>}</Load>
    <div className="mt-4 border-y border-aiu-line py-4">
      <h3 className="mb-2 text-xl font-semibold">Similarity and AI warnings</h3>
      <Load state={flags}>{data => <div className="space-y-2">
        {!data.duplicates.length && !data.close.length && <p className="text-sm text-aiu-muted">No duplicate files or close published matches were found.</p>}
        {data.duplicates.length > 0 && <Message title="Identical file warning">{data.duplicates.map((file: Data) => file.original_name).join(', ')}. This is a warning, not an automatic rejection.</Message>}
        {data.close.map((project: Data) => <Link key={project.id} className={linkStyle} to={`/projects/${project.id}`}>Similar project: {project.title}</Link>)}
        {data.zipWarning && <Message title="ZIP files require manual scrutiny">ZIP contents are not checked for secrets. Do not execute any submitted files.</Message>}
        {data.flags.map((flag: Data) => <div key={flag.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-aiu-tint p-3 text-sm"><span className="flex-1">{flag.explanation} · {flag.disposition}</span><Button variant="outline" onClick={() => action.send(`/reviews/${key}/flags/${flag.id}`, { disposition:'accepted' }, 'PATCH')}>Accept</Button><Button variant="outline" onClick={() => action.send(`/reviews/${key}/flags/${flag.id}`, { disposition:'dismissed' }, 'PATCH')}>Dismiss</Button></div>)}
        <Button variant="outline" onClick={() => action.send(`/reviews/${key}/flags`, {})} disabled={action.busy}>Generate optional AI flags</Button>
      </div>}</Load>
    </div>
    <form className="mt-4 space-y-3" onSubmit={event => {
      event.preventDefault()
      const form = values(event)
      const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement
      void action.send(`/reviews/${key}`, { decision:submitter?.value, reason:get(form,'reason'), checklist:Object.fromEntries(checklist.map(([name]) => [name,form.has(name)])) })
    }}>
      <fieldset><legend className="font-semibold">Review checklist</legend>{checklist.map(([name,label]) => <Check key={name} name={name}>{label}</Check>)}</fieldset>
      <Field name="reason" label="Review notes (required when returning)" multiline />
      <div className="flex flex-wrap gap-2"><Button type="submit" value="approve" disabled={action.busy}>Approve and publish</Button><Button type="submit" value="return" variant="outline" disabled={action.busy}>Return to author</Button>{user?.role === 'reviewer' && <Button type="submit" value="pass" variant="outline" disabled={action.busy}>Pass to professor</Button>}</div>
    </form>
    <Feedback action={action} />
  </Card>
}

export function ReviewPage() {
  const data = useData<Data[]>('/reviews')
  const [selected, setSelected] = useState('')
  const caseItem = data.data?.find(item => String(item.id) === selected)
  return <Page title="Review queue" info="Review submissions manually. Warnings assist the reviewer but never publish or reject work.">
    <Load state={data}>{items => items.length ? <div className="grid items-start gap-5 lg:grid-cols-[0.65fr_1.35fr]">
      <div className="space-y-3">{items.map((item: Data) => <Card className="p-4" key={item.id}><p className="text-sm text-aiu-muted">{item.course}</p><button aria-pressed={selected === String(item.id)} type="button" className={`${linkStyle} text-left text-base`} onClick={() => setSelected(String(item.id))}>{item.title}</button><p className={`text-sm font-medium ${item.workingDays > 5 ? 'text-red-800' : 'text-aiu-muted'}`}>{item.workingDays} working days{item.workingDays > 5 ? ' · Overdue' : ''}{item.passed_at ? ' · Passed to professor' : ''}</p></Card>)}</div>
      {caseItem ? <ReviewCase key={caseItem.id} item={caseItem} reload={data.reload} /> : <Message title="Choose a submission">Open a case to view its files, warnings, and review checklist.</Message>}
    </div> : <Message title="No submissions waiting">There are no eligible cases in your review queue.</Message>}</Load>
  </Page>
}

const statNames = { uploads:'Submissions', published:'Published projects', pending:'Pending review', active:'Active members · 30 days' }
export function StatsPage() {
  const data = useData('/stats')
  return <Page title="Archive statistics" info="Submission, adoption, course activity, and review turnaround from database records.">
    <Load state={data}>{result => <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Object.entries(statNames).map(([key,label]) => <Card key={key} className="p-4"><p className="text-sm font-semibold text-aiu-muted">{label}</p><p className="mt-2 text-[32px] font-bold text-aiu-ink">{Number(result.totals[key]).toLocaleString()}</p></Card>)}</div>
      <div className="grid gap-4 md:grid-cols-2">{[['Published projects per course','courses','count','projects'],['Average review time','turnaround','hours','hours']].map(([title,key,metric,unit]) => <Card key={key} className="p-5">
        <h2 className="mb-3 text-xl font-semibold">{title}</h2>
        {!result[key].length && <p className="text-sm text-aiu-muted">Not enough completed activity yet.</p>}
        {result[key].map((item: Data) => <div key={item.id} className="mb-3"><p className="flex items-start justify-between gap-3 text-sm"><span>{item.name}</span><span className="shrink-0 font-semibold">{item[metric]} {unit}</span></p><progress aria-label={`${item.name}: ${item[metric]} ${unit}`} value={Number(item[metric])} max={Math.max(1,...result[key].map((row: Data) => Number(row[metric])))} className="mt-1 h-2 w-full accent-aiu" /></div>)}
      </Card>)}</div>
    </div>}</Load>
  </Page>
}

export function IdeasPage() {
  const data = useData('/ideas')
  const catalog = useData('/catalog')
  const action = useAction(data.reload)
  const topicAction = useAction()
  const [matches, setMatches] = useState<Data[] | null>(null)
  return <Page title="Ideas board" info="Explore ideas from professors and seniors, or check whether a topic resembles published work.">
    <div className="grid items-start gap-5 lg:grid-cols-[1.15fr_0.85fr]">
      <Load state={data}>{result => <div className="space-y-4">
        {result.canPost && <Card className="p-5"><h2 className="mb-3 text-xl font-semibold">Post a project idea</h2>
          <form className="grid gap-3" onSubmit={event => { event.preventDefault(); const form = values(event); void action.send('/ideas', { title:get(form,'title'),description:get(form,'description'),course:get(form,'course') || null }) }}>
            <Field name="title" label="Idea title" required /><Field name="description" label="Description" multiline required /><Field name="course" label="Course (optional)" options={catalog.data?.courses ?? []} /><Button type="submit" disabled={action.busy}>Post idea</Button>
          </form><Feedback action={action} />
        </Card>}
        {result.ideas.length ? result.ideas.map((idea: Data) => <Card key={idea.id} className="p-5"><h2 className="break-words text-xl font-semibold">{idea.title}</h2><p className="mt-1 text-sm text-aiu-muted">{[idea.name,idea.course,formatDate(idea.created_at)].filter(Boolean).join(' · ')}</p><p className="mt-3 whitespace-pre-wrap break-words leading-7">{idea.description}</p></Card>) : <Message title="No ideas posted yet">Professors and designated seniors can add ideas.</Message>}
      </div>}</Load>
      <Card className="p-5"><h2 className="text-xl font-semibold">Topic checker</h2><p className="mt-2 text-sm leading-6 text-aiu-muted">Compare a topic with published projects. If Gemini is unavailable, the checker uses keyword overlap.</p>
        <form className="mt-3 grid gap-3" onSubmit={event => {
          event.preventDefault(); const topic = get(values(event),'topic'); setMatches(null)
          void topicAction.run(async () => { const result = await api<Data[]>('/topics/check',{ topic }); setMatches(result); return { message:'Topic comparison complete.' } })
        }}><Field name="topic" label="Describe your topic" multiline required /><Button type="submit" variant="outline" disabled={topicAction.busy}>Check topic</Button></form>
        <Feedback action={topicAction} />{matches && (matches.length ? <ul>{matches.map(item => <li key={item.id}><Link className={linkStyle} to={`/projects/${item.id}`}>{item.title}</Link></li>)}</ul> : <p className="mt-3 text-sm text-aiu-muted">No similar published projects were found.</p>)}
      </Card>
    </div>
  </Page>
}

const resourceKinds = ['sample','guideline'].map(name => ({ id:name,name }))
export function ResourcesPage() {
  const { user } = useSession()
  const [query,setQuery] = useSearchParams()
  const [edit,setEdit] = useState('')
  const course = query.get('course')
  const list = useData(course ? `/resources?course=${encodeURIComponent(course)}` : '/resources')
  const catalog = useData('/catalog')
  const action = useAction(list.reload)
  const courses = catalog.data?.courses ?? []
  const staff = user && facultyStaff.some(role => role === user.role)
  return <Page title="Samples and guidelines" info="Course resources published by professors.">
    <Card className="mb-4 p-5"><form className="flex flex-wrap items-end gap-3" key={course ?? ''} onSubmit={event => { event.preventDefault(); const value = get(values(event),'course'); setQuery(value ? { course:value } : {}) }}><Field name="course" label="Filter by course" options={courses} defaultValue={course ?? ''} /><Button type="submit">Filter</Button></form></Card>
    {staff && <Card className="mb-4 p-5"><h2 className="mb-3 text-xl font-semibold">Publish a resource</h2><form className="grid gap-3 sm:grid-cols-2" onSubmit={event => { event.preventDefault(); void action.send('/resources', values(event)) }}>
      <Field name="title" label="Resource title" required /><Field name="course" label="Course" options={courses} required /><Field name="kind" label="Resource type" options={resourceKinds} required /><Field name="purpose" label="File purpose" options={fileKinds} defaultValue="document" required /><Field name="description" label="Description" multiline required /><Field name="file" label="PDF, PPTX or ZIP (25 MB maximum)" type="file" accept=".pdf,.pptx,.zip" required /><Button type="submit" disabled={action.busy}>Publish resource</Button>
    </form></Card>}
    <Feedback action={action} />
    <Load state={list}>{items => items.length ? <div className="grid gap-4 md:grid-cols-2">{items.map((item: Data) => <Card className="p-5" key={item.id}>
      <p className="text-xs font-semibold text-aiu-deep uppercase">{item.kind}</p><h2 className="mt-1 text-xl font-semibold">{item.title}</h2><p className="mt-1 text-sm text-aiu-muted">{item.course}</p><p className="mt-3 whitespace-pre-wrap break-words leading-7">{item.description}</p>
      {item.files.length ? item.files.map((file: Data) => <a className={`${linkStyle} mr-2 break-all`} href={`/api/files/${file.id}`} key={file.id}>Download {file.original_name}</a>) : <p className="mt-2 text-sm text-aiu-muted">No available downloads.</p>}
      {staff && (user?.role === 'admin' || String(user?.id) === String(item.professor_id)) && <div className="mt-2 flex flex-wrap gap-2"><Button variant="outline" onClick={() => setEdit(edit === item.id ? '' : item.id)}>Edit resource</Button><Button variant="outline" onClick={() => action.send(`/resources/${item.id}`, undefined, 'DELETE')}>Remove resource</Button></div>}
      {edit === item.id && <form className="mt-3 grid gap-3" onSubmit={event => { event.preventDefault(); const form = values(event); void action.send(`/resources/${item.id}`, Object.fromEntries(form), 'PATCH').then(result => { if (result) setEdit('') }) }}><Field name="title" label="Title" defaultValue={item.title} required /><Field name="course" label="Course" options={courses} defaultValue={item.course_id} required /><Field name="kind" label="Type" options={resourceKinds} defaultValue={item.kind} required /><Field name="description" label="Description" defaultValue={item.description} multiline required /><Button type="submit">Save</Button></form>}
    </Card>)}</div> : <Message title="No resources for this selection">Try another course or check back later.</Message>}</Load>
  </Page>
}

const adminTabs = { users:'Users', faculties:'Faculties', courses:'Courses', lecturers:'Lecturers', reports:'Reports', withdrawals:'Withdrawals', activity:'Activity log', contact:'Contact messages' }
const accountRoles = ['student','reviewer','professor','admin'].map(name => ({ id:name,name }))
export function AdminPage() {
  const [query,setQuery] = useSearchParams()
  const key = query.get('tab') as keyof typeof adminTabs
  const tab = key && Object.hasOwn(adminTabs,key) ? key : 'users'
  const list = useData(`/admin/${tab}`)
  const catalog = useData('/catalog')
  const action = useAction(() => { list.reload(); catalog.reload() })
  const [editing,setEditing] = useState('')
  const directory = ['faculties','courses','lecturers'].includes(tab)
  function directoryForm(record?: Data) {
    return <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(event: FormEvent<HTMLFormElement>) => {
      event.preventDefault(); const form = values(event)
      void action.send(`/admin/${tab}${record ? `/${record.id}` : ''}`, { name:get(form,'name'),code:get(form,'code') || undefined,faculty:get(form,'faculty') || undefined,archived:form.has('archived') }, record ? 'PATCH' : 'POST').then(result => { if (result) setEditing('') })
    }}>
      <Field name="name" label="Name" defaultValue={record?.name} required />{tab !== 'lecturers' && <Field name="code" label="Code (optional)" defaultValue={record?.code} />}
      {tab === 'courses' && <Field name="faculty" label="Faculty" options={catalog.data?.faculties ?? []} defaultValue={record?.faculty_id} required />}
      {record && <Check name="archived" checked={Boolean(record.archived_at)}>Archive this catalogue entry</Check>}<Button type="submit" disabled={action.busy}>{record ? 'Save changes' : 'Add to catalogue'}</Button>
    </form>
  }
  return <Page title="Administration" info="Manage the university catalogue, membership, moderation, and incoming messages.">
    <nav aria-label="Administration sections" className="mb-5 flex flex-wrap gap-2">{Object.entries(adminTabs).map(([path,label]) => <Button key={path} variant={path === tab ? 'secondary' : 'outline'} aria-current={path === tab ? 'page' : undefined} onClick={() => { setEditing(''); setQuery({ tab:path }) }}>{label}</Button>)}</nav>
    <Feedback action={action} />
    {directory && <Card key={tab} className="mb-4 p-5"><h2 className="text-xl font-semibold">Add {tab === 'faculties' ? 'faculty' : tab === 'courses' ? 'course' : 'lecturer'}</h2>{directoryForm()}</Card>}
    <Load state={list}>{items => items.length ? <div className="space-y-3">{items.map((item: Data) => <Card key={`${tab}-${item.id}`} className="p-4 sm:p-5">
      <h2 className="break-words text-xl font-semibold">{item.title || item.name || item.subject || item.action}</h2>
      <p className="mt-1 break-words text-sm text-aiu-muted">{[item.email || item.reply_email,item.code,item.role,item.status,item.created_at && formatDate(item.created_at),item.archived_at && 'Archived',item.disabled_at && 'Disabled',item.senior ? 'Senior' : ''].filter(Boolean).join(' · ')}</p>
      {tab === 'activity' && <p className="mt-1 text-sm text-aiu-muted">Actor {item.actor_id ?? 'system'} · {item.target_type} #{item.target_id}</p>}
      {(item.reason || item.message) && <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{item.reason || item.message}</p>}
      {item.project_id && <Link className={linkStyle} to={`/projects/${item.project_id}`}>Open project</Link>}
      {(tab === 'users' || directory) && <Button className="mt-2" variant="outline" onClick={() => setEditing(editing === item.id ? '' : item.id)}>{editing === item.id ? 'Close' : 'Edit'}</Button>}
      {directory && editing === item.id && directoryForm(item)}
      {tab === 'users' && editing === item.id && <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={event => { event.preventDefault(); const form = values(event); void action.send(`/admin/users/${item.id}`, { role:get(form,'role'),senior:form.has('senior'),disabled:form.has('disabled') }, 'PATCH') }}>
        <Field name="role" label="Role" options={accountRoles} defaultValue={item.role} required /><Check name="senior" checked={Boolean(item.senior)}>May post ideas as a senior</Check><Check name="disabled" checked={Boolean(item.disabled_at)}>Disable account</Check><Button type="submit">Save account changes</Button>
      </form>}
      {['reports','withdrawals'].includes(tab) && item.status === 'open' && <div className="mt-2 flex flex-wrap gap-2"><Button variant="outline" onClick={() => action.send(`/admin/${tab}/${item.id}`, { decision:'accept' }, 'PATCH')}>{tab === 'reports' ? 'Action report and remove' : 'Approve withdrawal'}</Button><Button variant="outline" onClick={() => action.send(`/admin/${tab}/${item.id}`, { decision:'dismiss' }, 'PATCH')}>Dismiss</Button></div>}
      {tab === 'contact' && !item.resolved_at && <Button className="mt-2" variant="outline" onClick={() => action.send(`/admin/contact/${item.id}`, {}, 'PATCH')}>Mark resolved</Button>}
      {tab === 'contact' && item.resolved_at && <p className="mt-2 text-sm font-semibold">Resolved {formatDate(item.resolved_at)}</p>}
    </Card>)}</div> : <Message title={`No ${adminTabs[tab].toLowerCase()} records`}>New records will appear here.</Message>}</Load>
  </Page>
}

export function ContactPage() {
  const action = useAction()
  return <Page title="Help and contact" info="Send a message to the archive team about access, submissions, privacy, or accessibility.">
    <Card className="max-w-2xl p-5"><form className="grid gap-3" onSubmit={event => { event.preventDefault(); const form = values(event); void action.send('/contact', { subject:get(form,'subject'),message:get(form,'message') }) }}>
      <Field name="subject" label="Subject" required error={action.fields?.subject} /><Field name="message" label="Message" multiline required error={action.fields?.message} /><Button type="submit" disabled={action.busy}>Send message</Button>
    </form><Feedback action={action} /></Card>
  </Page>
}
