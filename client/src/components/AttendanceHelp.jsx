import React, { useEffect, useRef, useState } from 'react';
import guide from '../help/attendance-guide.md?raw';
import { createHelpSearch } from '../help/retrieve.mjs';

const search = createHelpSearch(guide);
const examples = ['Why did my second scan say already checked in?', 'Why was my location blocked?', 'What counts as late?'];

export default function AttendanceHelp() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState([]);
  const end = useRef(null);
  const input = useRef(null);
  const toggle = useRef(null);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    if (open) end.current?.scrollIntoView({ block: 'nearest' });
  }, [turns, open]);

  function ask(text) {
    const question = text.trim();
    if (!question) return;
    setTurns(previous => [...previous, { question, ...search(question) }]);
    setDraft('');
    input.current?.focus();
  }

  return <div className="fixed bottom-3 right-3 z-50">
    {open && <section id="attendance-help-panel" aria-label="Attendance help" onKeyDown={e => {
      if (e.key === 'Escape') { setOpen(false); toggle.current?.focus(); }
    }} className="mb-2 flex flex-col overflow-hidden rounded-xl bg-white border border-slate-300 shadow-xl"
      style={{ width: 'min(25rem, calc(100vw - 1.5rem))', maxHeight: 'min(32rem, 75dvh)' }}>
      <header className="px-4 py-3 border-b"><h2 className="font-bold">Attendance help</h2>
        <p className="text-xs text-slate-600">Ask about scan rules and reports. Personal records are outside this guide.</p></header>
      <div className="overflow-y-auto p-3 space-y-3" role="log" aria-live="polite">
        {!turns.length && examples.map(q => <button key={q} onClick={() => ask(q)} className="block text-left text-sm text-teal-800 underline">{q}</button>)}
        {turns.map((t, i) => <article key={i} className="space-y-1 text-sm"><p className="font-semibold">{t.question}</p><p>{t.answer}</p>
          {t.source && <details className="text-xs text-slate-600"><summary className="cursor-pointer">Source · {t.title}</summary><p className="break-words mt-1">{t.source}</p></details>}</article>)}
        <div ref={end}/></div>
      <form className="flex gap-2 p-2 border-t" onSubmit={e => {e.preventDefault(); ask(draft);}}>
        <input ref={input} value={draft} maxLength={400} onChange={e => setDraft(e.target.value)} aria-label="Attendance question" placeholder="Ask an attendance question" className="border rounded p-2 min-w-0 flex-1 text-sm"/>
        <button disabled={!draft.trim()} className="bg-teal-700 text-white rounded px-3 disabled:opacity-50">Ask</button></form>
    </section>}
    <button ref={toggle} aria-expanded={open} aria-controls="attendance-help-panel" onClick={() => setOpen(!open)} className="block ml-auto bg-teal-700 text-white px-4 py-2 rounded-full shadow">{open ? 'Close help' : 'Attendance help'}</button>
  </div>;
}
