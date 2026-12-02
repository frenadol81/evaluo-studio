import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  X, Layers, Sparkles, FileDown, FileSpreadsheet, Copy, Check,
  Loader2, RefreshCw, Search, Eye, EyeOff, AlertCircle, CheckCircle2,
  UserCircle, FileText, ListChecks
} from 'lucide-react';
import { StudentPortrait } from './StudentPortrait';
import {
  getReportBlocksForTrimester,
  getBlockCoverage,
  getStudentBlockEvidence,
  compileRawEvidenceForBlocks,
  extractBlocksFromFullReport,
  buildPartialSectionKey,
  exportBlocksToWord,
  exportBlocksToCSV,
  formatBlocksForClipboard,
  type ReportBlockId,
  type PartialExportRow,
} from '../infrastructure/services/partialReportExport';
import { executeGeneratePartialReport } from '../application/useCases/generateStudentReport.js';

type ContentSourceMode = 'ai_partial' | 'existing_report' | 'raw_evidence';

interface PartialExportModalProps {
  students: any[];
  className: string;
  trimester: number;
  initialActiveTabId?: string;
  onUpdateStudentField: (id: string, updates: any) => Promise<any>;
  onClose: () => void;
}

const TAB_TO_BLOCK: Record<string, ReportBlockId> = {
  introduccio_informe: 'intro_personality',
  personality_block: 'intro_personality',
  habits_treball: 'habits',
  ambit_linguistic: 'ambit_linguistic',
  ambit_matematic: 'ambit_matematic',
  ambit_medi: 'ambit_medi',
  ambit_fisica: 'ambit_fisica',
  ambit_valors: 'ambit_valors',
  ambit_maker: 'ambit_maker',
  ambit_planeta_blau: 'ambit_planeta_blau',
};

export const PartialExportModal: React.FC<PartialExportModalProps> = ({
  students,
  className,
  trimester,
  initialActiveTabId,
  onUpdateStudentField,
  onClose,
}) => {
  const blocks = useMemo(() => getReportBlocksForTrimester(trimester), [trimester]);
  const coverage = useMemo(() => getBlockCoverage(students, trimester), [students, trimester]);

  const [selectedBlocks, setSelectedBlocks] = useState<ReportBlockId[]>(() => {
    const mapped = initialActiveTabId ? TAB_TO_BLOCK[initialActiveTabId] : undefined;
    if (mapped && blocks.some((b) => b.id === mapped)) {
      return [mapped];
    }
    return ['intro_personality'];
  });

  const hasExistingFullReports = useMemo(
    () => students.some((s) => Boolean(s.state?.generatedReport?.trim())),
    [students]
  );

  const [sourceMode, setSourceMode] = useState<ContentSourceMode>('ai_partial');
  const [onlyWithData, setOnlyWithData] = useState(true);
  const [pageBreakPerStudent, setPageBreakPerStudent] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showEvidenceFor, setShowEvidenceFor] = useState<Record<string, boolean>>({});

  // Edicions manuals temporals per a modes 'existing_report' o 'raw_evidence' (i sincronització suau en 'ai_partial')
  const [localEdits, setLocalEdits] = useState<Record<string, string>>({});
  const [generatingStudentId, setGeneratingStudentId] = useState<string | null>(null);
  const [isBulkGenerating, setIsBulkGenerating] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [isStopping, setIsStopping] = useState(false);
  const cancelBulkRef = useRef(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [banner, setBanner] = useState<{ type: 'info' | 'success' | 'error'; message: string } | null>(null);

  const sectionKey = useMemo(() => buildPartialSectionKey(selectedBlocks), [selectedBlocks]);

  // Reiniciem edicions locals quan canvia la combinació de blocs o el mode
  useEffect(() => {
    setLocalEdits({});
    setBanner(null);
  }, [sectionKey, sourceMode]);

  const selectedBlockDefs = useMemo(
    () => blocks.filter((b) => selectedBlocks.includes(b.id)),
    [blocks, selectedBlocks]
  );

  const toggleBlock = (blockId: ReportBlockId) => {
    setSelectedBlocks((prev) =>
      prev.includes(blockId) ? prev.filter((id) => id !== blockId) : [...prev, blockId]
    );
  };

  const selectOnlyBlock = (blockId: ReportBlockId) => {
    setSelectedBlocks([blockId]);
  };

  const selectAllBlocksWithData = () => {
    const withData = blocks.filter((b) => (coverage[b.id]?.withData || 0) > 0).map((b) => b.id);
    setSelectedBlocks(withData.length > 0 ? withData : blocks.map((b) => b.id));
  };

  const selectAllBlocks = () => {
    setSelectedBlocks(blocks.map((b) => b.id));
  };

  const studentItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return students
      .map((student) => {
        const sid = String(student.id);
        const rawCompiled = compileRawEvidenceForBlocks(student, selectedBlocks, trimester);
        const savedDraft = student.content?.sectionDrafts?.[sectionKey];
        const extracted = extractBlocksFromFullReport(student.state?.generatedReport, selectedBlocks);

        let baseText = '';
        if (sourceMode === 'ai_partial') {
          baseText = savedDraft?.text || '';
        } else if (sourceMode === 'existing_report') {
          baseText = extracted.text;
        } else {
          baseText = rawCompiled.text;
        }

        const currentText = sid in localEdits ? localEdits[sid] : baseText;
        const hasInputData =
          sourceMode === 'existing_report'
            ? Boolean(student.state?.generatedReport?.trim())
            : rawCompiled.hasAnyData;

        const evidenceCount = selectedBlocks.reduce((acc, blockId) => {
          return acc + getStudentBlockEvidence(student, blockId, trimester).itemCount;
        }, 0);

        return {
          student,
          sid,
          name: student.info?.name || 'Alumne/a',
          course: student.info?.course || '',
          photoUrl: student.info?.photoUrl || '',
          photoCrop: student.info?.photoCrop,
          rawText: rawCompiled.text,
          hasInputData,
          evidenceCount,
          hasSavedDraft: Boolean(savedDraft?.text?.trim()),
          text: currentText,
        };
      })
      .filter((item) => {
        if (onlyWithData && !item.hasInputData && !item.text.trim()) return false;
        if (q && !item.name.toLowerCase().includes(q)) return false;
        return true;
      });
  }, [students, selectedBlocks, trimester, sectionKey, sourceMode, localEdits, onlyWithData, searchQuery]);

  const readyRows: PartialExportRow[] = useMemo(
    () =>
      studentItems
        .filter((item) => item.text.trim().length > 0)
        .map((item) => ({
          studentId: item.sid,
          studentName: item.name,
          course: item.course,
          text: item.text.trim(),
        })),
    [studentItems]
  );

  const pendingAiItems = useMemo(
    () => studentItems.filter((item) => item.hasInputData && !item.text.trim()),
    [studentItems]
  );

  const persistPartialDraft = async (student: any, text: string, fingerprint?: string) => {
    const sid = String(student.id);
    await onUpdateStudentField(sid, (current: any) => ({
      content: {
        sectionDrafts: {
          ...(current.content?.sectionDrafts || {}),
          [sectionKey]: {
            text,
            fingerprint: fingerprint || current.content?.sectionDrafts?.[sectionKey]?.fingerprint,
            updatedAt: new Date().toISOString(),
          },
        },
      },
    }));
  };

  const handleGenerateOne = async (student: any) => {
    if (selectedBlocks.length === 0 || generatingStudentId || isBulkGenerating) return;
    const sid = String(student.id);
    setGeneratingStudentId(sid);
    setBanner(null);
    try {
      const result = await executeGeneratePartialReport(
        student,
        selectedBlocks,
        { styleLevel: 0.5, intensityLevel: 0 },
        trimester
      );
      await persistPartialDraft(student, result.text, result.fingerprint);
      setLocalEdits((prev) => {
        const next = { ...prev };
        delete next[sid];
        return next;
      });
    } catch (err: any) {
      setBanner({
        type: 'error',
        message: `Error redactant ${student.info?.name || "l'alumne"}: ${err?.message || 'Error desconegut'}`,
      });
    } finally {
      setGeneratingStudentId(null);
    }
  };

  const handleBulkGenerate = async (regenerateAll = false) => {
    if (selectedBlocks.length === 0 || isBulkGenerating) return;
    const targets = regenerateAll
      ? studentItems.filter((item) => item.hasInputData)
      : pendingAiItems;

    if (targets.length === 0) {
      setBanner({
        type: 'info',
        message: 'Tots els alumnes amb dades en aquests blocs ja tenen el comentari redactat.',
      });
      return;
    }

    setIsBulkGenerating(true);
    setIsStopping(false);
    cancelBulkRef.current = false;
    setBulkProgress({ done: 0, total: targets.length });
    setBanner(null);

    let completed = 0;
    for (const item of targets) {
      if (cancelBulkRef.current) break;
      setGeneratingStudentId(item.sid);
      try {
        const result = await executeGeneratePartialReport(
          item.student,
          selectedBlocks,
          { styleLevel: 0.5, intensityLevel: 0 },
          trimester
        );
        await persistPartialDraft(item.student, result.text, result.fingerprint);
        setLocalEdits((prev) => {
          const next = { ...prev };
          delete next[item.sid];
          return next;
        });
        completed++;
        setBulkProgress({ done: completed, total: targets.length });
      } catch (err: any) {
        console.error('Error en redacció parcial:', item.name, err);
        const msg = err?.message || 'Error desconegut';
        const isQuota = msg.includes('quota') || msg.includes('429') || msg.includes('QUOTA_EXCEEDED');
        setBanner({
          type: 'error',
          message: isQuota
            ? `S'ha assolit el límit de quota després de redactar ${completed} alumnes. Els textos completats s'han desat.`
            : `Error en redactar ${item.name}: ${msg}`,
        });
        if (isQuota) break;
      }
    }

    setGeneratingStudentId(null);
    setIsBulkGenerating(false);
    setIsStopping(false);
    if (!cancelBulkRef.current && completed > 0) {
      setBanner({
        type: 'success',
        message: `S'han redactat ${completed} comentaris per als blocs seleccionats. Ja els pots revisar, modificar i exportar.`,
      });
    }
  };

  const handleCopyAll = async () => {
    if (readyRows.length === 0) return;
    const text = formatBlocksForClipboard(
      readyRows,
      selectedBlockDefs.map((b) => b.label)
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2500);
    } catch {
      setBanner({ type: 'error', message: 'No s’ha pogut copiar al porta-retalls.' });
    }
  };

  const handleCopyOne = async (sid: string, text: string) => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text.replace(/\[(.*?)\]\(evolution-highlight\)/g, '$1').trim());
      setCopiedId(sid);
      setTimeout(() => setCopiedId((prev) => (prev === sid ? null : prev)), 2000);
    } catch {
      setBanner({ type: 'error', message: 'No s’ha pogut copiar el comentari.' });
    }
  };

  const blockLabels = selectedBlockDefs.map((b) => b.label);

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center bg-primary-950/70 backdrop-blur-md p-3 md:p-6 animate-fade-in">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="partial-export-title"
        className="bg-white rounded-[2rem] shadow-2xl border border-warm-200 w-full max-w-7xl h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Capçalera */}
        <div className="px-6 py-4 border-b border-warm-200 bg-warm-50/70 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-primary-900 text-white flex items-center justify-center shadow-md shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="partial-export-title" className="text-base md:text-lg font-black text-primary-900 uppercase tracking-tight truncate">
                Anàlisi i Exportació per Blocs
              </h2>
              <p className="text-[11px] font-semibold text-slate-500 truncate">
                {className} · Trimestre {trimester} · Enfoca’t en una sola part o exporta-ho tot menys una matèria
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isBulkGenerating}
            className="p-2 rounded-xl text-slate-400 hover:text-primary-900 hover:bg-warm-100 transition-colors disabled:opacity-40"
            title="Tancar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cos principal en 2 columnes */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          {/* Columna esquerra: selecció de blocs i mode */}
          <aside className="w-full lg:w-[340px] border-b lg:border-b-0 lg:border-r border-warm-200 bg-warm-50/40 flex flex-col shrink-0 overflow-y-auto custom-scrollbar p-5 space-y-5">
            {/* Dreceres ràpides */}
            <div className="space-y-2">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Selecció ràpida
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedBlocks(['intro_personality'])}
                  className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all ${
                    selectedBlocks.length === 1 && selectedBlocks[0] === 'intro_personality'
                      ? 'bg-primary-900 text-white border-primary-900 shadow-sm'
                      : 'bg-white text-slate-600 border-warm-200 hover:border-primary-400'
                  }`}
                >
                  Només personalitat
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedBlocks(['intro_personality', 'habits'])}
                  className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all ${
                    selectedBlocks.length === 2 &&
                    selectedBlocks.includes('intro_personality') &&
                    selectedBlocks.includes('habits')
                      ? 'bg-primary-900 text-white border-primary-900 shadow-sm'
                      : 'bg-white text-slate-600 border-warm-200 hover:border-primary-400'
                  }`}
                >
                  Personal + Hàbits
                </button>
                <button
                  type="button"
                  onClick={selectAllBlocksWithData}
                  className="px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border bg-white text-slate-600 border-warm-200 hover:border-primary-400 transition-all"
                  title="Marca tots els blocs que tenen dades (ideal per desmarcar després només la matèria que falta)"
                >
                  Tot amb dades
                </button>
                <button
                  type="button"
                  onClick={selectAllBlocks}
                  className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border bg-white text-slate-500 border-warm-200 hover:border-primary-400 transition-all"
                >
                  Tot
                </button>
              </div>
            </div>

            {/* Llista de blocs */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Blocs a incloure ({selectedBlocks.length}/{blocks.length})
                </p>
                {selectedBlocks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedBlocks([])}
                    className="text-[10px] font-bold text-slate-400 hover:text-rose-600"
                  >
                    Cap
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500 leading-snug">
                Marca només el que has acabat, o selecciona-ho tot i desmarca la matèria que et queda pendent.
              </p>

              <div className="space-y-1.5 pt-1">
                {blocks.map((block) => {
                  const checked = selectedBlocks.includes(block.id);
                  const stats = coverage[block.id] || { withData: 0, total: students.length };
                  const isEmpty = stats.withData === 0;
                  return (
                    <div
                      key={block.id}
                      className={`group flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-all ${
                        checked
                          ? 'bg-white border-primary-900 shadow-sm'
                          : 'bg-white/60 border-warm-200 hover:border-warm-300'
                      }`}
                    >
                      <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleBlock(block.id)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-900 focus:ring-primary-500 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`text-xs font-bold truncate ${checked ? 'text-primary-950' : 'text-slate-700'}`}>
                              {block.label}
                            </span>
                          </div>
                          <span className={`text-[10px] font-semibold ${isEmpty ? 'text-slate-400' : 'text-emerald-700'}`}>
                            {stats.withData}/{stats.total} alumnes amb dades
                          </span>
                        </div>
                      </label>

                      <button
                        type="button"
                        onClick={() => selectOnlyBlock(block.id)}
                        className="shrink-0 px-2 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider text-slate-400 hover:text-primary-900 hover:bg-warm-100 transition-colors"
                        title={`Seleccionar només ${block.label}`}
                      >
                        Només
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Opcions d'origen */}
            <div className="space-y-2 pt-2 border-t border-warm-200">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Com obtenir els comentaris
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSourceMode('ai_partial')}
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-left transition-all ${
                    sourceMode === 'ai_partial'
                      ? 'bg-primary-900 text-white border-primary-900 shadow-md'
                      : 'bg-white text-slate-700 border-warm-200 hover:border-primary-300'
                  }`}
                >
                  <Sparkles className={`w-4 h-4 mt-0.5 shrink-0 ${sourceMode === 'ai_partial' ? 'text-amber-300' : 'text-primary-600'}`} />
                  <div>
                    <p className="text-xs font-black">Redacció parcial amb IA</p>
                    <p className={`text-[10px] leading-tight mt-0.5 ${sourceMode === 'ai_partial' ? 'text-white/80' : 'text-slate-500'}`}>
                      Redacta només els blocs marcats per revisar-los i desar-los sense tocar l’informe complet.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSourceMode('existing_report')}
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-left transition-all ${
                    sourceMode === 'existing_report'
                      ? 'bg-primary-900 text-white border-primary-900 shadow-md'
                      : 'bg-white text-slate-700 border-warm-200 hover:border-primary-300'
                  }`}
                >
                  <FileText className={`w-4 h-4 mt-0.5 shrink-0 ${sourceMode === 'existing_report' ? 'text-primary-200' : 'text-slate-500'}`} />
                  <div>
                    <p className="text-xs font-black">
                      Extreure d’informes ja fets {!hasExistingFullReports && '(0)'}
                    </p>
                    <p className={`text-[10px] leading-tight mt-0.5 ${sourceMode === 'existing_report' ? 'text-white/80' : 'text-slate-500'}`}>
                      Filtra directament els paràgrafs dels informes generats (sense crides a la IA).
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSourceMode('raw_evidence')}
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-left transition-all ${
                    sourceMode === 'raw_evidence'
                      ? 'bg-primary-900 text-white border-primary-900 shadow-md'
                      : 'bg-white text-slate-700 border-warm-200 hover:border-primary-300'
                  }`}
                >
                  <ListChecks className={`w-4 h-4 mt-0.5 shrink-0 ${sourceMode === 'raw_evidence' ? 'text-emerald-300' : 'text-emerald-600'}`} />
                  <div>
                    <p className="text-xs font-black">Rúbriques i notes en brut</p>
                    <p className={`text-[10px] leading-tight mt-0.5 ${sourceMode === 'raw_evidence' ? 'text-white/80' : 'text-slate-500'}`}>
                      Exportació immediata dels trets, descriptors, matisos i observacions marcades.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Filtres i format */}
            <div className="space-y-2.5 pt-2 border-t border-warm-200 text-xs text-slate-700">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyWithData}
                  onChange={(e) => setOnlyWithData(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-primary-900"
                />
                <span className="font-semibold">Només alumnes amb dades en aquests blocs</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pageBreakPerStudent}
                  onChange={(e) => setPageBreakPerStudent(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-primary-900"
                />
                <span className="font-semibold">Word: un alumne per pàgina (desmarca per vista compacta contínua)</span>
              </label>
            </div>
          </aside>

          {/* Columna dreta: anàlisi, edició inline i botons d'exportació */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-white">
            {/* Barra d'accions */}
            <div className="px-6 py-3.5 border-b border-warm-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                <div className="relative flex-1 max-w-xs">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filtrar alumne..."
                    className="w-full pl-9 pr-3 py-2 text-xs font-semibold bg-warm-50 border border-warm-200 rounded-xl outline-none focus:border-primary-500"
                  />
                </div>
                <span className="text-xs font-bold text-slate-500 shrink-0">
                  {readyRows.length}/{studentItems.length} preparats
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {sourceMode === 'ai_partial' && (
                  isBulkGenerating ? (
                    <button
                      type="button"
                      disabled={isStopping}
                      onClick={() => {
                        cancelBulkRef.current = true;
                        setIsStopping(true);
                      }}
                      className="flex items-center gap-2 px-4 py-2 bg-rose-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-rose-700 transition-all shadow-sm disabled:opacity-60"
                    >
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      {isStopping
                        ? 'Aturant...'
                        : `Aturar (${bulkProgress.done}/${bulkProgress.total})`}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={selectedBlocks.length === 0 || pendingAiItems.length === 0}
                        onClick={() => void handleBulkGenerate(false)}
                        className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-emerald-700 transition-all shadow-sm disabled:opacity-35"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-200" />
                        Redactar pendents ({pendingAiItems.length})
                      </button>
                      {readyRows.length > 0 && (
                        <button
                          type="button"
                          disabled={selectedBlocks.length === 0}
                          onClick={() => void handleBulkGenerate(true)}
                          className="flex items-center gap-1.5 px-3 py-2 bg-warm-100 text-slate-700 rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-warm-200 transition-all disabled:opacity-40"
                          title="Tornar a redactar tots els alumnes d'aquesta selecció"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Regenerar tots
                        </button>
                      )}
                    </>
                  )
                )}

                <button
                  type="button"
                  disabled={readyRows.length === 0}
                  onClick={() => void handleCopyAll()}
                  className="flex items-center gap-1.5 px-3 py-2 bg-warm-50 border border-warm-200 text-slate-700 rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-warm-100 transition-all disabled:opacity-40"
                >
                  {copiedAll ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedAll ? 'Copiat!' : 'Copiar tot'}
                </button>

                <button
                  type="button"
                  disabled={readyRows.length === 0}
                  onClick={() =>
                    exportBlocksToCSV({
                      rows: readyRows,
                      className,
                      trimester,
                      blockLabels,
                    })
                  }
                  className="flex items-center gap-1.5 px-3 py-2 bg-warm-50 border border-warm-200 text-slate-700 rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-warm-100 transition-all disabled:opacity-40"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  CSV / Excel
                </button>

                <button
                  type="button"
                  disabled={readyRows.length === 0}
                  onClick={() =>
                    exportBlocksToWord({
                      rows: readyRows,
                      className,
                      trimester,
                      blockLabels,
                      pageBreakPerStudent,
                    })
                  }
                  className="flex items-center gap-1.5 px-4 py-2 bg-primary-900 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-black transition-all shadow-md disabled:opacity-35"
                >
                  <FileDown className="w-3.5 h-3.5 text-primary-200" />
                  Exportar Word ({readyRows.length})
                </button>
              </div>
            </div>

            {/* Banner informatiu */}
            {banner && (
              <div
                className={`mx-6 mt-4 px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-between gap-3 border ${
                  banner.type === 'error'
                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                    : banner.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {banner.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{banner.message}</span>
                </div>
                <button type="button" onClick={() => setBanner(null)} className="opacity-60 hover:opacity-100">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Llista d'anàlisi i revisió per alumne */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-4">
              {selectedBlocks.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-16 text-slate-400 space-y-2">
                  <Layers className="w-10 h-10 opacity-40" />
                  <p className="text-sm font-bold text-slate-600">Selecciona com a mínim un bloc a l’esquerra</p>
                  <p className="text-xs max-w-md">
                    Pots marcar només «Personalitat i caràcter inicial», una sola matèria, o seleccionar-ho tot i desmarcar la part que et falta.
                  </p>
                </div>
              ) : studentItems.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-16 text-slate-400 space-y-2">
                  <AlertCircle className="w-10 h-10 opacity-40" />
                  <p className="text-sm font-bold text-slate-600">Cap alumne amb dades per a aquesta selecció</p>
                  <p className="text-xs max-w-md">
                    {sourceMode === 'existing_report'
                      ? 'Encara no hi ha informes complets generats en aquest grup. Prova el mode «Redacció parcial amb IA» o «Rúbriques i notes en brut».'
                      : 'Prova de seleccionar un altre bloc amb dades o desactiva el filtre «Només alumnes amb dades».'}
                  </p>
                </div>
              ) : (
                studentItems.map((item, idx) => {
                  const isGeneratingThis = generatingStudentId === item.sid;
                  const isEvidenceVisible = Boolean(showEvidenceFor[item.sid]);
                  return (
                    <div
                      key={item.sid}
                      className="rounded-2xl border border-warm-200 bg-warm-50/40 p-4 space-y-3 hover:border-warm-300 transition-all"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-[10px] font-black text-slate-400 w-5 text-right">{idx + 1}.</span>
                          {item.photoUrl ? (
                            <StudentPortrait src={item.photoUrl} name={item.name} crop={item.photoCrop} size="h-8 w-8" thumbnail />
                          ) : (
                            <UserCircle className="w-7 h-7 text-slate-300 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <h3 className="text-xs font-black text-slate-900 uppercase tracking-tight truncate">
                              {item.name}
                            </h3>
                            <p className="text-[10px] font-semibold text-slate-500">
                              {item.evidenceCount} evidències en els blocs triats
                              {item.course ? ` · ${item.course}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {item.rawText && sourceMode !== 'raw_evidence' && (
                            <button
                              type="button"
                              onClick={() =>
                                setShowEvidenceFor((prev) => ({ ...prev, [item.sid]: !prev[item.sid] }))
                              }
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold text-slate-600 bg-white border border-warm-200 hover:bg-warm-100 transition-colors"
                            >
                              {isEvidenceVisible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                              {isEvidenceVisible ? 'Ocultar notes' : 'Veure evidències'}
                            </button>
                          )}

                          {sourceMode === 'ai_partial' && (
                            <button
                              type="button"
                              disabled={isGeneratingThis || isBulkGenerating || !item.hasInputData}
                              onClick={() => void handleGenerateOne(item.student)}
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-white border border-warm-200 text-primary-900 hover:bg-primary-900 hover:text-white transition-all disabled:opacity-40"
                            >
                              {isGeneratingThis ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <RefreshCw className="w-3 h-3" />
                              )}
                              {item.text.trim() ? 'Regenerar' : 'Redactar'}
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={!item.text.trim()}
                            onClick={() => void handleCopyOne(item.sid, item.text)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-white border border-warm-200 text-slate-600 hover:text-primary-900 transition-colors disabled:opacity-40"
                          >
                            {copiedId === item.sid ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            {copiedId === item.sid ? 'Copiat' : 'Copiar'}
                          </button>
                        </div>
                      </div>

                      {isEvidenceVisible && item.rawText && (
                        <div className="bg-white/90 border border-warm-200 rounded-xl p-3 text-[11px] text-slate-600 whitespace-pre-wrap leading-relaxed">
                          <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-1.5">
                            Dades marcades per a aquests blocs
                          </p>
                          {item.rawText}
                        </div>
                      )}

                      {isGeneratingThis ? (
                        <div className="bg-white border border-warm-200 rounded-xl p-5 flex items-center gap-3 text-xs font-semibold text-primary-900">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Redactant comentari per a {item.name}...</span>
                        </div>
                      ) : item.text.trim() || sourceMode !== 'ai_partial' ? (
                        <textarea
                          value={item.text}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLocalEdits((prev) => ({ ...prev, [item.sid]: val }));
                          }}
                          onBlur={() => {
                            if (sourceMode === 'ai_partial' && item.sid in localEdits) {
                              void persistPartialDraft(item.student, localEdits[item.sid]);
                            }
                          }}
                          rows={Math.max(3, Math.min(10, Math.ceil((item.text.length || 120) / 105) + 1))}
                          placeholder={
                            sourceMode === 'existing_report'
                              ? "No s'han detectat paràgrafs d'aquests blocs dins l'informe complet. Pots escriure o enganxar aquí el text."
                              : 'Sense contingut...'
                          }
                          className="w-full rounded-xl border border-warm-200 bg-white px-4 py-3 text-xs leading-relaxed text-slate-800 outline-none focus:border-primary-500 transition-colors resize-y"
                        />
                      ) : (
                        <div className="bg-white border border-dashed border-warm-300 rounded-xl px-4 py-3.5 flex items-center justify-between gap-3">
                          <span className="text-xs text-slate-500">
                            {item.hasInputData
                              ? 'Pendent de redactar aquest bloc. Prem «Redactar» o «Redactar pendents» a dalt.'
                              : 'Aquest alumne no té evidències marcades en els blocs seleccionats.'}
                          </span>
                          {item.hasInputData && (
                            <button
                              type="button"
                              disabled={isBulkGenerating}
                              onClick={() => void handleGenerateOne(item.student)}
                              className="shrink-0 px-3 py-1.5 rounded-lg bg-primary-900 text-white text-[10px] font-black uppercase tracking-wider hover:bg-black transition-all disabled:opacity-40"
                            >
                              Redactar ara
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
