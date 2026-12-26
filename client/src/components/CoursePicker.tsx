// The student selects a course; the catalogue supplies its parent faculty.
import { useState } from 'react'
import type { CourseChoice } from '../archive-api'
import { inputStyle } from './archive-fields'

export default function CoursePicker({ courses, initial = '', error }: { courses: readonly CourseChoice[]; initial?: string; error?: string }) {
  const [course, setCourse] = useState(initial)
  const parent = courses.find(item => String(item.id) === course)?.faculty_name
  return <div className="min-w-0">
    <label className="grid gap-1.5 text-sm font-semibold text-aiu-ink">
      Your course
      <select className={inputStyle} name="course" required value={course} aria-invalid={error ? true : undefined} aria-describedby={error ? 'course-parent course-error' : 'course-parent'} onChange={event => setCourse(event.target.value)}>
        <option value="">Select your course</option>
        {courses.map(item => <option key={item.id} value={item.id}>{item.code ? `${item.code} · ` : ''}{item.name} ({item.faculty_name})</option>)}
      </select>
    </label>
    <p id="course-parent" aria-live="polite" className="mt-1 text-sm leading-6 text-aiu-muted">{parent ? <><strong className="text-aiu-ink">Faculty:</strong> {parent}</> : 'Your faculty is set automatically from the course you choose.'}</p>
    {error && <p id="course-error" className="mt-1 text-sm text-red-800">{error}</p>}
  </div>
}
