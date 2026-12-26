// Shared editorial masthead for the live archive and its preview.
import { useState, type ReactNode } from 'react'

export default function ArchiveHero({ children }: { children: ReactNode }) {
  const [failed, setFailed] = useState(false)

  return <section className="mx-auto w-full max-w-[1248px] px-5 pt-5 sm:px-8 sm:pt-7 lg:px-12" aria-labelledby="archive-hero-heading">
    <div className="relative isolate rounded-lg bg-aiu-deep">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-lg">
        {failed
          ? <svg className="absolute inset-y-0 right-0 h-full w-3/4 text-white/20" viewBox="0 0 560 300" preserveAspectRatio="xMaxYMid slice" fill="none">
            {Array.from({ length: 9 }, (_, index) => <circle key={index} cx="460" cy="152" r={36 + index * 23} stroke="currentColor" />)}
            <circle cx="460" cy="152" r="5" fill="var(--color-aiu-green)" />
          </svg>
          : <img src={`${import.meta.env.BASE_URL}repoaiu-campus.webp`} alt="" width={1536} height={864} fetchPriority="high" onError={() => setFailed(true)} className="absolute inset-0 h-full w-full object-cover object-[61%_52%] sm:object-[center_58%]" />}
        <div className="absolute inset-0 bg-linear-to-r from-[#002b56] via-[#002e58]/95 to-aiu-deep/20 max-sm:to-[#002e58]/75" />
      </div>
      <div className="relative max-w-[660px] p-6 py-9 text-white sm:p-11 lg:p-12 lg:py-14">
        <span aria-hidden="true" className="mb-5 block h-1 w-10 rounded-full bg-aiu-green" />
        <h1 id="archive-hero-heading" className="text-[clamp(2.35rem,5.6vw,4rem)] leading-[1.02] font-bold tracking-[-0.055em]">AIU Project<br />Archive</h1>
        <p className="mt-3 leading-6 text-[#e7f2ff]">Find student projects and assignments.</p>
        <div className="mt-6 max-w-[520px]">{children}</div>
      </div>
    </div>
  </section>
}
