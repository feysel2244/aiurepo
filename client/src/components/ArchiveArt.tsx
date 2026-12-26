// Decorative inline illustration: the academic collection as a stack of indexed papers.
export default function ArchiveArt() {
  return <svg aria-hidden="true" viewBox="0 0 440 292" fill="none" className="mx-auto max-h-70 w-full max-w-[440px]">
    <defs>
      <pattern id="archive-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" stroke="#9fbfdd" strokeWidth="1" opacity=".6" /></pattern>
      <radialGradient id="grid-fade"><stop offset=".48" stopColor="white" /><stop offset="1" stopColor="black" /></radialGradient>
      <mask id="archive-mask"><rect width="440" height="292" fill="url(#grid-fade)" /></mask>
    </defs>
    <rect width="440" height="292" fill="url(#archive-grid)" mask="url(#archive-mask)" />
    <circle cx="224" cy="145" r="98" fill="#d8ebff" />
    <circle cx="224" cy="145" r="116" stroke="#9bbfe0" strokeDasharray="4 6" />
    <path d="M60 102h20m-10-10v20m281 97h24m-12-12v24M313 37h14m-7-7v14" stroke="#6a9dc9" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="96" cy="177" r="4" fill="#55b450" /><circle cx="354" cy="75" r="4" fill="#55b450" /><circle cx="132" cy="52" r="3" fill="#0056a3" />
    <g transform="rotate(-17 166 151)">
      <rect x="105" y="81" width="122" height="145" rx="10" fill="#b9d8f5" stroke="#5992c4" strokeWidth="1.5" />
      <path d="M123 116h52m-52 14h77m-77 14h66" stroke="#5992c4" strokeWidth="2" strokeLinecap="round" />
    </g>
    <g transform="rotate(16 277 148)">
      <rect x="224" y="71" width="110" height="153" rx="10" fill="#c7ebc7" stroke="#68a66d" strokeWidth="1.5" />
      <path d="M264 114h53m-53 14h53m-53 14h42" stroke="#68a66d" strokeWidth="2" strokeLinecap="round" />
    </g>
    <g transform="rotate(-4 221 153)">
      <rect x="158" y="61" width="134" height="181" rx="12" fill="#87b9e7" opacity=".32" />
      <rect x="153" y="54" width="134" height="181" rx="12" fill="white" stroke="#0056a3" strokeWidth="1.6" />
      <rect x="169" y="70" width="102" height="72" rx="7" fill="#0056a3" />
      <path d="M196 88h12c7 0 12 4 12 9 0-5 5-9 12-9h12v29h-12c-7 0-12 4-12 8-1-4-6-8-12-8h-12V88Zm24 10v25" stroke="white" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M173 159h92m-92 13h74m-74 13h84" stroke="#8fb7da" strokeWidth="2" strokeLinecap="round" />
      <path d="M174 208h31" stroke="#55b450" strokeWidth="5" strokeLinecap="round" />
    </g>
    <circle cx="303" cy="204" r="26" fill="#55b450" stroke="#eaf4ff" strokeWidth="4" />
    <path d="m293 204 7 7 13-14" stroke="#102b49" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
}
