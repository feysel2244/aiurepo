import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { useSession } from '../archive-api'
import { Page, outlineLink, primaryLink } from '../components/archive-fields'
import { Card } from '../components/ui'
import { ContactPage } from './community'

export const supportLinks = [
  ['About', '/about'],
  ['Contact', '/contact'],
  ['Terms of Use', '/terms'],
  ['Privacy Policy', '/privacy'],
] as const

const information = {
  about: {
    title: 'About repoaiu',
    intro: 'An academic archive for students at Albukhary International University.',
    sections: [
      ['Learn from earlier work', 'Browse student projects and assignments by course or faculty to see how other students approached a topic, chose a method, and presented their results.'],
      ['How projects are shared', 'Verified members can submit work for review. A reviewer decides whether a submission is ready to publish. The public preview contains no project records or student files.'],
    ],
  },
  terms: {
    title: 'Terms of Use',
    intro: 'Use the archive to learn from earlier work, not to submit someone else’s work as your own.',
    sections: [
      ['Use your own account', 'Use an email address you control. Do not share your account or bypass access limits on files and records.'],
      ['Share only what you have permission to share', 'Get permission from co-authors and rights holders before uploading. Do not include confidential material, private student details, or credentials.'],
      ['Credit the original work', 'Cite sources, code, and ideas you build on. Archive access does not give you permission to republish or redistribute someone else’s files.'],
      ['Report a concern', 'Use the report action on a project page or contact archive support about copyright, privacy, or other concerns.'],
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    intro: 'This page explains what repoaiu records and how the archive uses it.',
    sections: [
      ['Account and activity information', 'The archive stores your name, email address, and selected faculty to manage your account. It uses a session cookie to keep you signed in and records activity such as submissions, saves, and reports to provide those features.'],
      ['Who can see your work', 'Published project records are available to verified members. Access to drafts, submissions in review, and files depends on a user’s role and the project’s file settings. Keep grades, student IDs, and private contact details out of uploads.'],
      ['Optional AI review', 'When enabled, the archive can send a submission summary to Gemini for suggested review flags. It does not send the uploaded files to Gemini. A reviewer makes the publication decision.'],
      ['Questions and removal requests', 'Use Contact to ask about account information, flag a privacy issue, or request help with a submission that should be removed.'],
    ],
  },
} as const

export default function SupportPage({ section }: { section: keyof typeof information | 'contact' }) {
  const { user, mode } = useSession()
  const content = useRef<HTMLDivElement>(null)
  useEffect(() => {
    content.current?.focus()
    content.current?.scrollIntoView({ block: 'start' })
  }, [section])

  return <div ref={content} tabIndex={-1} aria-label="Archive support">
    {section === 'contact' ? user ? <ContactPage /> :
      <Page title="Contact" info="Get help with your account, a submission, or an archive concern.">
        <Card className="max-w-3xl p-5 sm:p-6">
          <h2 className="text-xl font-semibold text-aiu-ink">Contact archive support</h2>
          <p className="mt-2 leading-7 text-aiu-muted">{mode === 'preview'
            ? 'This preview does not send messages. In the live archive, verified members can sign in to contact support.'
            : 'Sign in with your university account to send a message to archive support.'}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            {mode === 'archive' && <Link to="/signin" state={{ from: '/contact' }} className={primaryLink}>Sign in to contact support</Link>}
            {mode === 'archive' && <Link to="/forgot" className={outlineLink}>Reset password</Link>}
            <Link to="/archive-guide" className={outlineLink}>Read the archive guide</Link>
          </div>
        </Card>
      </Page>
      : <Page title={information[section].title} info={information[section].intro}>
        <Card className="max-w-3xl divide-y divide-aiu-line px-5 sm:px-6">
          {information[section].sections.map(([title, body]) => <section key={title} className="py-5">
            <h2 className="text-lg font-semibold text-aiu-ink">{title}</h2>
            <p className="mt-1 leading-7 text-aiu-muted">{body}</p>
          </section>)}
        </Card>
        <Link to={section === 'about' ? '/archive-guide' : '/contact'} className={`${outlineLink} mt-5`}>{section === 'about' ? 'Read the archive guide' : 'Contact archive support'}</Link>
      </Page>}
  </div>
}
