import { useState } from 'react';
import { ArrowDown, ArrowUp, Check } from 'lucide-react';
import type { PhotoCrop } from '../types';
import { StudentPortrait } from './StudentPortrait';
import { planetaBlauWorkLabels } from '../core/config/rubrics/08_planeta_blau.js';

const sessions = Array.from({ length: 10 }, (_, index) => index + 1);
const localDate = () => new Date().toLocaleDateString('sv-SE');
const levels = [
  { color: 'bg-rose-50 border-rose-200 text-rose-900', label: 'Necessita molt de suport', self: 'M’ha costat molt' },
  { color: 'bg-amber-50 border-amber-200 text-amber-900', label: 'Ha de guanyar constància', self: 'M’ha costat a estones' },
  { color: 'bg-emerald-50 border-emerald-200 text-emerald-900', label: 'Bona feina', self: 'Ho he fet bé' },
  { color: 'bg-indigo-50 border-indigo-200 text-indigo-900', label: 'Feina excel·lent', self: 'Ho he fet molt bé' },
];
export type PlanetaCriterion = 'organitzo' | 'implico';
export type PlanetaRegisterMode = 'teacher' | 'self' | 'peer';
const ratingSources = [
  { id: 'teacher', label: 'Docent', initial: 'D' },
  { id: 'self', label: 'Autoavaluació', initial: 'A' },
  { id: 'peer', label: 'Coevaluació', initial: 'C' },
] as const;
const criteria = [
  { id: 'organitzo', title: planetaBlauWorkLabels.organitzo, question: 'He seguit els passos i he fet la meva part?' },
  { id: 'implico', title: planetaBlauWorkLabels.implico, question: 'He participat i m’he esforçat?' },
] as const;
type Pupil = { id: string | number; info: { name: string; photoUrl?: string; photoCrop?: PhotoCrop } };
type Register = Record<string, number>;

export function PlanetaBlauRegister({ groupId, trimester, pupils, onApply, onExit, initialMode = 'teacher', initialPupil = '', teamName }: {
  groupId: string;
  trimester: number;
  pupils: Pupil[];
  onApply: (id: string, criterion: PlanetaCriterion, level: number) => Promise<void>;
  onExit: () => void;
  initialMode?: PlanetaRegisterMode;
  initialPupil?: string;
  teamName?: string;
}) {
  const storageKey = `evaluo_planeta_sessions_${trimester}_${groupId}`;
  const sessionKey = `${storageKey}:active`;
  const [register, setRegister] = useState<Register>(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) || '{}') || {}; }
    catch { return {}; }
  });
  const [session, setSession] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(sessionKey) || 'null');
      if (saved?.date === localDate() && sessions.includes(saved.session)) return saved.session as number;
    } catch { /* A missing or unreadable preference leaves the automatic suggestion available. */ }
    const lastRated = Math.max(0, ...Object.keys(register).map(cell => Number(cell.match(/,(\d+)\]$/)?.[1]) || 0));
    return Math.min(sessions.length, lastRated + 1);
  });
  const [mode, setMode] = useState<PlanetaRegisterMode | 'history'>(initialMode);
  const [selected, setSelected] = useState(initialMode === 'self' ? initialPupil : '');
  const [selfStep, setSelfStep] = useState(0);
  const [completedName, setCompletedName] = useState('');
  const [showComparison, setShowComparison] = useState(false);
  const [status, setStatus] = useState('');
  const [applying, setApplying] = useState(false);
  const pupil = pupils.find(item => String(item.id) === selected);
  const key = (id: string | number, criterion: PlanetaCriterion, source: string, day: number) =>
    JSON.stringify([id, criterion, source, day]);

  function rememberSession(day: number) {
    try {
      localStorage.setItem(sessionKey, JSON.stringify({ date: localDate(), session: day }));
    } catch {
      setStatus('La sessió queda seleccionada en aquesta pantalla. No s’ha pogut recordar per a més tard.');
    }
  }

  function record(id: string | number, criterion: PlanetaCriterion, level: number) {
    try {
      const latest = JSON.parse(localStorage.getItem(storageKey) || '{}') || {};
      const cell = key(id, criterion, mode, session);
      const next = { ...latest };
      if (level === 0) delete next[cell];
      else next[cell] = level;
      localStorage.setItem(storageKey, JSON.stringify(next));
      setRegister(next);
      setStatus('');
      rememberSession(session);
      return next;
    } catch {
      setStatus('No s’ha pogut desar aquesta valoració.');
      return false;
    }
  }

  const nextPupil = teamName && pupil ? pupils.find(item => item.id !== pupil.id &&
    criteria.some(criterion => !register[key(item.id, criterion.id, 'self', session)])) : undefined;

  function openSelfEvaluation(item: Pupil, saved = register) {
    const started = saved[key(item.id, 'organitzo', 'self', session)] && !saved[key(item.id, 'implico', 'self', session)];
    setSelfStep(started ? 1 : 0);
    setShowComparison(false);
    setCompletedName('');
    setSelected(String(item.id));
  }

  function finishSelfEvaluation(saved = register) {
    if (!pupil) return;
    if (nextPupil) {
      openSelfEvaluation(nextPupil, saved);
      return;
    }
    setCompletedName(pupil.info.name);
    setShowComparison(false);
    setSelected('');
  }

  const portrait = (item: Pupil, size = 'h-12 w-12') => item.info.photoUrl
    ? <StudentPortrait src={item.info.photoUrl} name={item.info.name} crop={item.info.photoCrop} thumbnail size={size} />
    : <span aria-hidden="true" className={`grid ${size} shrink-0 place-items-center rounded-full bg-warm-100 font-bold`}>{item.info.name[0]}</span>;
  const identity = (item: Pupil) => <div className="flex items-center gap-3">{portrait(item)}<strong>{item.info.name}</strong></div>;
  const buttonStyle = 'min-h-11 min-w-11 rounded-lg border px-2 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
  const ratings = (item: Pupil, criterion: typeof criteria[number]) => {
    const selectedLevel = register[key(item.id, criterion.id, mode, session)];
    return <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold">{mode === 'self' ? criterion.question : criterion.title}</legend>
      <div className="flex flex-wrap gap-2">
        {levels.map((level, index) => <button key={level.label} type="button" aria-pressed={selectedLevel === index + 1}
          aria-label={`${item.info.name}, ${criterion.title}, ${index + 1}. ${mode === 'self' ? level.self : level.label}`}
          title={mode === 'self' ? level.self : level.label}
          onClick={() => record(item.id, criterion.id, index + 1)}
          className={`${buttonStyle} ${level.color} ${selectedLevel === index + 1 ? 'ring-2 ring-primary-900 ring-offset-2' : 'hover:shadow-sm'}`}>
          {index + 1}{selectedLevel === index + 1 ? ' ✓' : ''}
        </button>)}
        {selectedLevel && <button type="button" aria-label={`Esborra ${criterion.title}`} onClick={() => record(item.id, criterion.id, 0)}
          className={`${buttonStyle} border-warm-200 bg-white text-slate-700`}>×</button>}
      </div>
    </fieldset>;
  };

  return <section className="space-y-4 rounded-2xl border border-warm-200 bg-white p-4">
    {teamName && <h2 className="text-lg font-bold">{teamName} · {pupils.length} alumnes</h2>}
    <div className="flex flex-wrap items-center gap-2">
      {mode === 'self' && pupil && <button type="button" className={`${buttonStyle} bg-primary-900 text-white`}
        onClick={() => { setSelected(''); setShowComparison(false); setStatus(''); }}>← Tornar a les fotos</button>}
      <button type="button" className={`${buttonStyle} border-warm-200 text-slate-800 hover:bg-warm-50`}
        onClick={onExit}>Sortir del registre</button>
    </div>
    {!(mode === 'self' && pupil) && <div className="flex flex-wrap gap-2" aria-label="Vista del registre">
      {[...ratingSources.filter(source => source.id !== 'peer' || (teamName && pupils.length > 1)),
        { id: 'history', label: '10 sessions i rúbrica' } as const].map(({ id: value, label }) =>
        <button key={value} type="button" aria-pressed={mode === value} className={`${buttonStyle} border-warm-200 aria-pressed:bg-primary-900 aria-pressed:text-white`}
          onClick={() => {
            setMode(value);
            setSelected(value === 'self' ? initialPupil : '');
            setSelfStep(0);
            setShowComparison(false);
            setCompletedName('');
            setStatus('');
          }}>{label}</button>)}
    </div>}
    {mode !== 'history' && !(mode === 'self' && pupil) && <div className="space-y-2">
      <p className="font-semibold">Sessió {session} de {sessions.length}</p>
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-10" aria-label="Tria la sessió">
        {sessions.map(day => <button type="button" key={day} aria-label={`Sessió ${day}`} aria-pressed={session === day}
          className={`${buttonStyle} border-warm-200 aria-pressed:bg-primary-900 aria-pressed:text-white`}
          onClick={() => {
            setSession(day);
            setSelected('');
            setCompletedName('');
            setStatus('');
            rememberSession(day);
          }}>{day}</button>)}
      </div>
    </div>}
    {mode !== 'self' && <div className="flex flex-wrap gap-2 text-xs">
      {levels.map((level, index) => <span key={level.label} className={`rounded-full border px-2 py-1 ${level.color}`}>
        {index + 1} · {mode === 'self' ? level.self : level.label}
      </span>)}
    </div>}
    {mode === 'self' && !pupil && <div className="space-y-3">
      <h2 className="text-xl font-bold">Tria la teva foto</h2>
      {completedName && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-2 text-emerald-900">✓ Autoavaluació desada · {completedName}</p>}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {pupils.map(item => {
          const completed = criteria.every(criterion => register[key(item.id, criterion.id, 'self', session)]);
          return <button type="button" key={item.id} className="relative flex min-h-28 min-w-0 flex-col items-center justify-center gap-2 rounded-2xl border border-warm-200 p-2 text-center font-semibold hover:bg-warm-50 focus-visible:outline focus-visible:outline-2"
            onClick={() => openSelfEvaluation(item)}>
            {portrait(item, 'h-16 w-16 sm:h-20 sm:w-20')}
            <span className="break-words text-sm">{item.info.name}</span>
            {completed && <span title="Autoavaluació feta" aria-label="Autoavaluació feta" className="absolute right-1 top-1 rounded-full bg-emerald-100 px-1.5 text-emerald-900">✓</span>}
          </button>;
        })}
      </div>
    </div>}
    {mode === 'self' && pupil && showComparison && <div className="mx-auto max-w-xl space-y-4 py-4">
      <style>{`@media (prefers-reduced-motion: no-preference) {
        @keyframes evaluo-rating-reveal { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        .evaluo-rating-reveal { animation: evaluo-rating-reveal .35s ease-out both; }
        @keyframes evaluo-rating-arrow { from { opacity: .95; transform: translateY(5px); } to { opacity: .55; transform: translateY(0); } }
        .evaluo-rating-arrow { animation: evaluo-rating-arrow 1.1s ease-out both; }
      }`}</style>
      <div className="flex flex-col items-center gap-2 text-center">
        {portrait(pupil, 'h-20 w-20')}
        <h2 className="text-2xl font-bold">Com hem vist la sessió?</h2>
        <p className="text-sm text-slate-600">{pupil.info.name} · Sessió {session}</p>
      </div>
      {criteria.map((criterion, index) => {
        const own = register[key(pupil.id, criterion.id, 'self', session)];
        const teacher = register[key(pupil.id, criterion.id, 'teacher', session)];
        const difference = own - teacher;
        const Indicator = difference > 0 ? ArrowUp : difference < 0 ? ArrowDown : Check;
        const indicatorColor = difference > 0 ? 'bg-rose-100 text-rose-800' : difference < 0 ? 'bg-sky-100 text-sky-800' : 'bg-emerald-100 text-emerald-800';
        return <div key={criterion.id} className="evaluo-rating-reveal space-y-2 rounded-2xl border border-warm-200 bg-warm-50 p-3"
          style={{ animationDelay: `${index * 100}ms` }}>
          <h3 className="font-bold">{criterion.title}</h3>
          {teacher ? <>
            <div className="grid grid-cols-2 gap-2 text-center">
              {[{ name: 'Tu', value: own }, { name: 'Docent', value: teacher }].map(({ name, value }) =>
                <div key={name} className={`rounded-xl border p-2 ${levels[value - 1]?.color || 'bg-white'}`}>
                  <div className="text-sm font-semibold">{name}</div><div className="text-3xl font-bold">{value}</div>
                </div>)}
            </div>
            <div className="flex items-center justify-center gap-2 text-sm font-semibold text-slate-700" role="status">
              <span className={`grid h-10 w-10 place-items-center rounded-full ${indicatorColor}`}>
                <Indicator size={23} strokeWidth={2.5} aria-hidden="true" className={difference > 0 ? 'evaluo-rating-arrow' : undefined} />
              </span>
              {difference > 0 ? 'T’has posat un nivell més alt.' : difference < 0 ? 'T’has posat un nivell més baix.' : 'Heu coincidit!'}
            </div>
          </> : <p className="text-sm text-slate-600">Pendent de valoració docent.</p>}
        </div>;
      })}
      <button type="button" className={`${buttonStyle} w-full bg-primary-900 text-white`}
        onClick={() => finishSelfEvaluation()}>{nextPupil ? 'Fet · Següent alumne' : 'Fet · Torna a les fotos'}</button>
    </div>}
    {mode === 'self' && pupil && !showComparison && <div className="mx-auto max-w-2xl space-y-4 py-2 sm:space-y-6 sm:py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {selfStep > 0 && <button type="button" className={`${buttonStyle} border-warm-200`} onClick={() => setSelfStep(0)}>← Pregunta anterior</button>}
        <span className="text-sm font-semibold text-slate-600">Sessió {session} · {selfStep + 1} de {criteria.length}</span>
      </div>
      <div className="flex flex-col items-center gap-2 text-center">
        {portrait(pupil, 'h-20 w-20 sm:h-24 sm:w-24')}
        <strong>{pupil.info.name}</strong>
        <h2 className="text-xl font-bold sm:text-3xl">{criteria[selfStep].question}</h2>
      </div>
      <div key={selfStep} className="grid grid-cols-2 gap-3 sm:gap-4">
        {levels.map((level, index) => <button key={level.label} type="button"
          aria-pressed={register[key(pupil.id, criteria[selfStep].id, 'self', session)] === index + 1}
          className={`flex min-h-24 flex-col items-center justify-center rounded-2xl border p-3 text-center font-bold transition active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 aria-pressed:ring-2 aria-pressed:ring-primary-900 aria-pressed:ring-offset-2 sm:min-h-32 sm:text-lg ${level.color}`}
          onClick={() => {
            const saved = record(pupil.id, criteria[selfStep].id, index + 1);
            if (!saved) return;
            if (selfStep === 0) setSelfStep(1);
            else if (criteria.some(criterion => saved[key(pupil.id, criterion.id, 'teacher', session)])) setShowComparison(true);
            else finishSelfEvaluation(saved);
          }}>
          <span className="text-2xl sm:text-4xl">{index + 1}</span>
          {level.self}
        </button>)}
      </div>
    </div>}
    {mode === 'peer' && <p className="text-sm text-slate-600">Per a cada company, els altres membres de la taula acorden una valoració.</p>}
    {(mode === 'teacher' || mode === 'peer') && <div className="divide-y divide-warm-200">
      {pupils.map(item => <div key={item.id} className="grid gap-3 py-3 md:grid-cols-[minmax(10rem,1fr)_1fr_1fr]">
        {identity(item)}{criteria.map(criterion => <div key={criterion.id}>{ratings(item, criterion)}</div>)}
      </div>)}
    </div>}
    {mode === 'history' && <div className="overflow-x-auto">
      <p className="mb-2 text-sm text-slate-600"><strong>D</strong> Docent · <strong>A</strong> Autoavaluació · <strong>C</strong> Coevaluació · <strong>·</strong> Sense valoració</p>
      <table className="w-full min-w-[790px] text-left text-sm">
        <thead><tr><th className="p-2">Alumnat</th><th className="p-2">Criteri</th>
          {sessions.map(day => <th key={day} scope="col" className="p-2 text-center">{day}</th>)}
          <th className="p-2">Rúbrica del trimestre</th></tr></thead>
        <tbody>{pupils.flatMap(item => criteria.map((criterion, index) => <tr key={`${item.id}:${criterion.id}`} className="border-t border-warm-200">
          {index === 0 && <th rowSpan={2} scope="rowgroup" className="p-2">{identity(item)}</th>}
          <th scope="row" className="p-2">{criterion.title}</th>
          {sessions.map(day => <td key={day} className="p-1 text-center">
            {ratingSources.map(source => {
              const value = register[key(item.id, criterion.id, source.id, day)];
              return <span key={source.id} title={source.label}
                className={`mb-1 block rounded border px-1 py-0.5 text-xs ${levels[value - 1]?.color || 'border-warm-200 bg-warm-100 text-slate-600'}`}>
                {source.initial} {value || '·'}
              </span>;
            })}
          </td>)}
          <td className="p-2"><select aria-label={`Rúbrica de ${item.info.name}, ${criterion.title}`} value="" disabled={applying}
            className="min-h-11 rounded-lg border border-warm-200 bg-white px-2" onChange={async event => {
              const value = Number(event.target.value);
              if (!value) return;
              setApplying(true);
              try { await onApply(String(item.id), criterion.id, value); setStatus(`Rúbrica desada per a ${item.info.name}.`); }
              catch { setStatus('No s’ha pogut desar la rúbrica.'); }
              finally { setApplying(false); }
            }}>
            <option value="">Posa el nivell</option>
            {levels.map((level, i) => <option key={level.label} value={i + 1}>{i + 1} · {level.label}</option>)}
          </select></td>
        </tr>))}</tbody>
      </table>
    </div>}
    {status && <p role="status" className="text-sm">{status}</p>}
  </section>;
}
