import { getRubricsForTrimester } from '../../core/config/rubrics/index.js';
import { isOptionSelected } from '../../core/utils/rubricMatcher.js';
import { getQualitativeReadingDescription } from '../../core/logic/decatypeCalc.js';
import { normalizeReportVocabulary } from '../../core/utils/reportVocabulary.js';

export type ReportBlockId =
  | 'intro_personality'
  | 'habits'
  | 'ambit_linguistic'
  | 'ambit_matematic'
  | 'ambit_medi'
  | 'ambit_fisica'
  | 'ambit_valors'
  | 'ambit_maker'
  | 'ambit_planeta_blau'
  | 'closing';

export interface ReportBlockDefinition {
  id: ReportBlockId;
  label: string;
  shortLabel: string;
  description: string;
  category: 'personal' | 'academic' | 'espai' | 'closing';
}

export interface StudentBlockEvidence {
  blockId: ReportBlockId;
  hasData: boolean;
  itemCount: number;
  lines: string[];
}

export interface PartialExportRow {
  studentId: string;
  studentName: string;
  course?: string;
  text: string;
  byBlock?: Record<string, string>;
}

export const ALL_REPORT_BLOCK_DEFINITIONS: ReportBlockDefinition[] = [
  {
    id: 'intro_personality',
    label: 'Personalitat i caràcter inicial',
    shortLabel: 'Personalitat',
    description: 'Frase pont, trets de personalitat, anècdota i autoavaluació',
    category: 'personal',
  },
  {
    id: 'habits',
    label: "Hàbits i dinàmica d'aula",
    shortLabel: 'Hàbits',
    description: "Rúbrica d'hàbits, convivència i observacions manuals",
    category: 'personal',
  },
  {
    id: 'ambit_linguistic',
    label: 'Llengua i Expressió Oral',
    shortLabel: 'Llengua',
    description: 'Rúbrica lingüística, lectura en veu alta i conferència oral',
    category: 'academic',
  },
  {
    id: 'ambit_matematic',
    label: 'Matemàtiques',
    shortLabel: 'Matemàtiques',
    description: 'Rúbrica matemàtica i registre acumulat',
    category: 'academic',
  },
  {
    id: 'ambit_medi',
    label: 'Coneixement del Medi',
    shortLabel: 'Medi',
    description: 'Rúbrica de medi natural, social i cultural',
    category: 'academic',
  },
  {
    id: 'ambit_fisica',
    label: 'Educació Física',
    shortLabel: 'Ed. Física',
    description: 'Rúbrica motriu, joc i hàbits',
    category: 'academic',
  },
  {
    id: 'ambit_valors',
    label: 'Valors',
    shortLabel: 'Valors',
    description: 'Rúbrica de valors cívics i ètics',
    category: 'academic',
  },
  {
    id: 'ambit_maker',
    label: 'Espai Maker',
    shortLabel: 'Maker',
    description: 'Rúbrica tècnica i humana STEAM + narrativa',
    category: 'espai',
  },
  {
    id: 'ambit_planeta_blau',
    label: 'Planeta Blau',
    shortLabel: 'Planeta Blau',
    description: 'Rúbrica científica i cooperativa + narrativa',
    category: 'espai',
  },
  {
    id: 'closing',
    label: "Recomanacions i missatge alumne",
    shortLabel: 'Cloenda / Alumne',
    description: "Recomanacions finals i secció personalitzada per a l'alumne/a",
    category: 'closing',
  },
];

export function getReportBlocksForTrimester(trimester: number): ReportBlockDefinition[] {
  const rubrics = getRubricsForTrimester(trimester) || [];
  const rubricIds = new Set(rubrics.map((r: any) => r.id));
  return ALL_REPORT_BLOCK_DEFINITIONS.filter((block) => {
    if (block.id === 'intro_personality' || block.id === 'habits' || block.id === 'closing') return true;
    return rubricIds.has(block.id);
  });
}

export function buildPartialSectionKey(selectedBlockIds: ReportBlockId[]): string {
  return [...new Set(selectedBlockIds)].sort().join('+');
}

function collectRubricLines(student: any, rubric: any): string[] {
  if (!rubric) return [];
  const tags: string[] = Array.isArray(student?.content?.tags) ? student.content.tags : [];
  const nuances: Record<string, string | string[]> = student?.content?.nuances || {};
  const studentName = student?.info?.name || '';
  const lines: string[] = [];

  if (rubric.id === 'personality_block') {
    const traitEntries = (rubric.data || []).flatMap((axis: any) =>
      (axis.dimensions || []).flatMap((dim: any) => [
        ...(dim.balance || []),
        ...(dim.excess || []),
        ...(dim.defect || []),
      ])
    );

    const matched = new Set<string>();
    for (const rawTag of tags) {
      const lower = String(rawTag || '').toLowerCase().trim();
      const found = traitEntries.find((opt: any) => {
        const defLower = String(opt.definition || '').toLowerCase().trim();
        const labelLower = String(opt.label || '').toLowerCase().trim();
        return (
          (defLower && (lower === defLower || lower.includes(defLower))) ||
          (labelLower && (lower === labelLower || lower.startsWith(`${labelLower} (`)))
        );
      });
      if (found) {
        const cleanLine = `${found.label}: ${String(found.definition || '').replace(/\{nom\}/g, studentName || "l'alumne/a")}`;
        if (!matched.has(found.id || found.label)) {
          matched.add(found.id || found.label);
          lines.push(cleanLine);
        }
      }
    }
    return lines;
  }

  for (const item of rubric.data || []) {
    const itemOptions: string[] = item.options || [];
    const matchedOptions = itemOptions.filter((opt) =>
      tags.some((t) => t === opt || isOptionSelected([t], opt, studentName))
    );
    for (const opt of matchedOptions) {
      const cleaned = opt.replace(/\[Nom\]/g, studentName || "l'alumne/a");
      lines.push(item.label ? `${item.label}: ${cleaned}` : cleaned);
    }
    const nuanceVal = nuances[item.id];
    if (nuanceVal) {
      const nuanceText = Array.isArray(nuanceVal) ? nuanceVal.filter(Boolean).join('. ') : String(nuanceVal).trim();
      if (nuanceText) {
        lines.push(`Matís (${item.label || item.id}): ${nuanceText}`);
      }
    }
  }

  return lines;
}

export function getStudentBlockEvidence(
  student: any,
  blockId: ReportBlockId,
  trimester: number
): StudentBlockEvidence {
  const rubrics = getRubricsForTrimester(trimester) || [];
  const findRubric = (id: string) => rubrics.find((r: any) => r.id === id);
  const content = student?.content || {};
  const lines: string[] = [];

  if (blockId === 'intro_personality') {
    lines.push(...collectRubricLines(student, findRubric('introduccio_informe')));
    lines.push(...collectRubricLines(student, findRubric('personality_block')));
    if (content.anecdote?.trim()) {
      lines.push(`Anècdota: ${content.anecdote.trim()}`);
    }
    if (content.selfAssessment?.trim()) {
      lines.push(`Autoavaluació: ${content.selfAssessment.trim()}`);
    }
  } else if (blockId === 'habits') {
    lines.push(...collectRubricLines(student, findRubric('habits_treball')));
    if (Array.isArray(content.manualObservations)) {
      content.manualObservations
        .map((o: string) => String(o || '').trim())
        .filter(Boolean)
        .forEach((obs: string) => lines.push(`Observació docent: ${obs}`));
    }
  } else if (blockId === 'ambit_linguistic') {
    lines.push(...collectRubricLines(student, findRubric('ambit_linguistic')));
    const reading = content.reading || {};
    const cat = reading.cat || (reading.wpm ? reading : null) || (student?.metrics?.readingSpeed ? {
      wpm: student.metrics.readingSpeed,
      errors: student.metrics.readingErrors,
      comp: student.metrics.readingCompText,
    } : null);
    if (cat?.wpm) {
      const qual = getQualitativeReadingDescription(cat.wpm);
      lines.push(`Lectura en veu alta (Català): ${qual}${cat.errors ? ` · Mecànica: ${cat.errors}` : ''}${cat.comp ? ` · Comprensió: ${cat.comp}` : ''}`);
    }
    if (reading.cast?.wpm) {
      const qual = getQualitativeReadingDescription(reading.cast.wpm);
      lines.push(`Lectura en veu alta (Castellà): ${qual}${reading.cast.errors ? ` · Mecànica: ${reading.cast.errors}` : ''}`);
    }
    const conf = content.conference || student?.trimesters?.[trimester]?.content?.conference;
    const confTrimester = conf?.trimester || 1;
    if (conf && (conf.status === 'Complet' || conf.topic) && confTrimester === trimester) {
      lines.push(`Conferència oral: «${conf.topic || 'Tema escollit'}»`);
      if (conf.aspectes_destacar || conf.observacions_docent) {
        lines.push(`A destacar: ${conf.aspectes_destacar || conf.observacions_docent}`);
      }
      if (conf.aspectes_millorar) {
        lines.push(`A millorar: ${conf.aspectes_millorar}`);
      }
    }
  } else if (blockId === 'ambit_matematic') {
    const mathReg = content.mathRegister || student?.trimesters?.[trimester]?.content?.mathRegister;
    if (mathReg?.evidence?.trim()) {
      lines.push(`Registre acumulat: ${mathReg.evidence.trim()}`);
    }
    lines.push(...collectRubricLines(student, findRubric('ambit_matematic')));
  } else if (blockId === 'ambit_maker') {
    lines.push(...collectRubricLines(student, findRubric('ambit_maker')));
    if (content.maker?.narrative?.trim()) {
      lines.push(`Notes Maker: ${content.maker.narrative.trim()}`);
    }
  } else if (blockId === 'ambit_planeta_blau') {
    lines.push(...collectRubricLines(student, findRubric('ambit_planeta_blau')));
    if (content.planetaBlau?.narrative?.trim()) {
      lines.push(`Notes Planeta Blau: ${content.planetaBlau.narrative.trim()}`);
    }
  } else if (blockId === 'closing') {
    if (Array.isArray(content.recommendations)) {
      content.recommendations
        .map((r: string) => String(r || '').trim())
        .filter(Boolean)
        .forEach((rec: string) => lines.push(`Recomanació: ${rec}`));
    }
    if (student?.state?.generatedReport?.includes('--- SECCIÓ ALUMNE ---')) {
      const studentMsg = student.state.generatedReport.split('--- SECCIÓ ALUMNE ---')[1]?.trim();
      if (studentMsg) lines.push(`Missatge alumne: ${studentMsg}`);
    }
  } else {
    lines.push(...collectRubricLines(student, findRubric(blockId)));
  }

  return {
    blockId,
    hasData: lines.length > 0,
    itemCount: lines.length,
    lines,
  };
}

export function getBlockCoverage(
  students: any[],
  trimester: number
): Record<ReportBlockId, { withData: number; total: number }> {
  const blocks = getReportBlocksForTrimester(trimester);
  const result = {} as Record<ReportBlockId, { withData: number; total: number }>;

  for (const block of blocks) {
    let withData = 0;
    for (const student of students) {
      if (getStudentBlockEvidence(student, block.id, trimester).hasData) {
        withData++;
      }
    }
    result[block.id] = { withData, total: students.length };
  }
  return result;
}

export function compileRawEvidenceForBlocks(
  student: any,
  selectedBlockIds: ReportBlockId[],
  trimester: number
): { text: string; byBlock: Record<string, string>; hasAnyData: boolean } {
  const blocks = getReportBlocksForTrimester(trimester).filter((b) => selectedBlockIds.includes(b.id));
  const byBlock: Record<string, string> = {};
  const sections: string[] = [];

  for (const block of blocks) {
    const ev = getStudentBlockEvidence(student, block.id, trimester);
    if (ev.hasData) {
      const blockText = ev.lines.map((l) => `• ${l}`).join('\n');
      byBlock[block.id] = blockText;
      sections.push(blocks.length > 1 ? `[${block.label.toUpperCase()}]\n${blockText}` : blockText);
    } else {
      byBlock[block.id] = '';
    }
  }

  return {
    text: sections.join('\n\n'),
    byBlock,
    hasAnyData: sections.length > 0,
  };
}

/**
 * Classifica els paràgrafs d'un informe complet ja redactat per àmbits pedagògics,
 * permetent extreure només un bloc (ex: Personalitat o Matemàtiques) o excloure'n un altre.
 */
function classifyParagraphBlock(paragraph: string, index: number, prevBlock: ReportBlockId | null): ReportBlockId {
  const lower = paragraph.toLowerCase();

  // Planeta Blau
  if (
    lower.includes('planeta blau') ||
    lower.includes('continua fent-te preguntes') ||
    lower.includes("espai d'aprenentatge planeta blau")
  ) {
    return 'ambit_planeta_blau';
  }

  // Espai Maker
  if (
    lower.includes('espai maker') ||
    lower.includes('projectes maker') ||
    lower.includes('prototip') ||
    lower.includes('disseny tecnològic')
  ) {
    return 'ambit_maker';
  }

  // Educació Física
  if (
    lower.includes("educació física") ||
    lower.includes('esports de raqueta') ||
    lower.includes('habilitats motrius') ||
    lower.includes('coordinació ull-mà') ||
    lower.includes('control corporal')
  ) {
    return 'ambit_fisica';
  }

  // Matemàtiques
  if (
    lower.includes('matemàtiques') ||
    lower.includes('matemàtic') ||
    lower.includes('càlcul') ||
    lower.includes('resolució de problemes') ||
    lower.includes('numeració') ||
    lower.includes('geometria') ||
    lower.includes('operacions') ||
    lower.includes('estratègies matemàtiques')
  ) {
    return 'ambit_matematic';
  }

  // Llengua i Expressió Oral / Conferència
  if (
    lower.includes('àrea de llengua') ||
    lower.includes('llengua i literatura') ||
    lower.includes('expressió oral') ||
    lower.includes('expressió escrita') ||
    lower.includes('comprensió lectora') ||
    lower.includes('conferència') ||
    lower.includes('lectura en veu alta') ||
    lower.includes('suport digital') ||
    lower.includes('properes exposicions') ||
    (prevBlock === 'ambit_linguistic' &&
      (lower.includes("durant l'exposició") ||
        lower.includes('durant l’exposició') ||
        lower.includes('procés de treball') ||
        lower.includes('diapositives')))
  ) {
    return 'ambit_linguistic';
  }

  // Coneixement del Medi
  if (
    lower.includes('àrea de medi') ||
    lower.includes('coneixement del medi') ||
    lower.includes('cos humà') ||
    lower.includes('aparells circulatori') ||
    lower.includes('experimentació i treball cooperatiu') ||
    lower.includes('medi natural') ||
    lower.includes('medi social')
  ) {
    return 'ambit_medi';
  }

  // Valors
  if (
    lower.includes('àrea de valors') ||
    lower.includes('valors cívics') ||
    lower.includes('dilemes ètics') ||
    lower.includes('educació en valors')
  ) {
    return 'ambit_valors';
  }

  // Clàusula PI / Recomanacions finals
  if (
    lower.includes('pla individual (pi)') ||
    lower.includes('de cara al proper trimestre') ||
    lower.includes('com a recomanació') ||
    lower.includes('recomanem')
  ) {
    return 'closing';
  }

  // Primer paràgraf o obertura de trimestre -> Personalitat i caràcter inicial
  if (
    index === 0 ||
    lower.startsWith('en aquest primer trimestre') ||
    lower.startsWith('en aquest segon trimestre') ||
    lower.startsWith('en aquest tercer trimestre') ||
    lower.startsWith('al llarg d’aquest curs') ||
    lower.startsWith("al llarg d'aquest curs") ||
    lower.startsWith('hem compartit històries') ||
    lower.startsWith('ara que tanquem el curs')
  ) {
    return 'intro_personality';
  }

  // Hàbits i dinàmica d'aula (habitualment el paràgraf 2)
  if (
    index === 1 ||
    lower.includes("dinàmica de l'aula") ||
    lower.includes('dinàmica d’aula') ||
    lower.includes('hàbits de treball') ||
    lower.includes('cura del material') ||
    lower.includes('organització') ||
    lower.includes('autonomia') ||
    lower.includes('convivència') ||
    lower.includes('ritme de treball')
  ) {
    return 'habits';
  }

  // Continuació del bloc anterior si no hi ha canvi explícit d'àrea
  return prevBlock || 'intro_personality';
}

export function extractBlocksFromFullReport(
  fullReport: string | null | undefined,
  selectedBlockIds: ReportBlockId[]
): { text: string; byBlock: Record<string, string>; hasAnyData: boolean } {
  const byBlock: Record<string, string> = {};
  if (!fullReport?.trim()) {
    return { text: '', byBlock, hasAnyData: false };
  }

  const normalized = normalizeReportVocabulary(fullReport).trim();
  const separator = '--- SECCIÓ ALUMNE ---';
  const [rawFamily, rawStudentMsg] = normalized.split(separator);
  const selectedSet = new Set(selectedBlockIds);

  const paragraphs = (rawFamily || '')
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const selectedParagraphs: string[] = [];
  let prevBlock: ReportBlockId | null = null;

  paragraphs.forEach((p, idx) => {
    const blockId = classifyParagraphBlock(p, idx, prevBlock);
    prevBlock = blockId;
    if (selectedSet.has(blockId)) {
      selectedParagraphs.push(p);
      byBlock[blockId] = byBlock[blockId] ? `${byBlock[blockId]}\n\n${p}` : p;
    }
  });

  let combined = selectedParagraphs.join('\n\n').trim();
  const studentMsg = rawStudentMsg?.trim() || '';
  if (selectedSet.has('closing') && studentMsg) {
    byBlock['closing'] = byBlock['closing']
      ? `${byBlock['closing']}\n\n--- SECCIÓ ALUMNE ---\n${studentMsg}`
      : `--- SECCIÓ ALUMNE ---\n${studentMsg}`;
    combined = combined ? `${combined}\n\n--- SECCIÓ ALUMNE ---\n\n${studentMsg}` : `--- SECCIÓ ALUMNE ---\n\n${studentMsg}`;
  }

  return {
    text: combined,
    byBlock,
    hasAnyData: Boolean(combined),
  };
}

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function exportBlocksToWord({
  rows,
  className,
  trimester,
  blockLabels,
  pageBreakPerStudent = false,
}: {
  rows: PartialExportRow[];
  className: string;
  trimester: number;
  blockLabels: string[];
  pageBreakPerStudent?: boolean;
}) {
  if (rows.length === 0) return;

  const scopeLabel = blockLabels.join(' · ');
  const dateStr = new Date().toLocaleDateString('ca-ES');

  let htmlContent = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
    <head>
      <meta charset="utf-8">
      <title>Exportació per blocs - ${escapeHtml(className)}</title>
      <style>
        @page { size: A4; margin: 20mm 18mm 20mm 18mm; }
        body { font-family: 'Calibri', 'Arial', sans-serif; font-size: 11pt; line-height: 1.55; color: #1e293b; }
        .doc-header { border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 22px; }
        .doc-title { font-size: 17pt; font-weight: 800; color: #0f172a; text-transform: uppercase; margin: 0 0 4px 0; }
        .doc-meta { font-size: 9.5pt; color: #475569; margin: 0; }
        .student-block { margin-bottom: 22px; padding-bottom: 14px; border-bottom: 1px solid #e2e8f0; }
        .student-block.paged { page-break-after: always; break-after: page; border-bottom: none; }
        .student-name { font-size: 13pt; font-weight: bold; color: #0f172a; text-transform: uppercase; margin: 0 0 6px 0; }
        .student-content { font-size: 11pt; text-align: justify; color: #1e293b; margin: 0 0 7pt; }
        .footer { font-size: 8.5pt; color: #94a3b8; margin-top: 28px; text-align: center; }
      </style>
    </head>
    <body>
      <div class="doc-header">
        <div class="doc-title">${escapeHtml(scopeLabel)}</div>
        <p class="doc-meta">${escapeHtml(className)} · Trimestre ${trimester} · ${rows.length} alumnes · ${dateStr}</p>
      </div>
  `;

  rows.forEach((row, idx) => {
    const paragraphs = row.text.replace(/\[(.*?)\]\(evolution-highlight\)/g, '$1')
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => `<p class="student-content">${escapeHtml(line)}</p>`)
      .join('');
    htmlContent += `
      ${pageBreakPerStudent && idx > 0 ? `<br clear="all" style="page-break-before:always; mso-break-type:section-break;" />` : ''}
      <div class="student-block ${pageBreakPerStudent ? 'paged' : ''}">
        <h2 class="student-name">${idx + 1}. ${escapeHtml(row.studentName)}${row.course ? ` (${escapeHtml(row.course)})` : ''}</h2>
        ${paragraphs}
      </div>
    `;
  });

  htmlContent += `
      <div class="footer">Generat amb Evaluo Studio · Exportació selectiva per blocs</div>
    </body>
    </html>
  `;

  const slug = blockLabels
    .slice(0, 2)
    .join('_')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

  const blob = new Blob(['\ufeff', htmlContent], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Blocs_${slug || 'seleccio'}_${className.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function csvCell(value: string): string {
  const text = String(value || '').replace(/\[(.*?)\]\(evolution-highlight\)/g, '$1');
  const clean = /^\s*[=+@-]/.test(text) ? "'" + text : text;
  if (/[",\r\n;]/.test(clean)) {
    return `"${clean.replace(/"/g, '""')}"`;
  }
  return clean;
}

export function exportBlocksToCSV({
  rows,
  className,
  trimester,
  blockLabels,
}: {
  rows: PartialExportRow[];
  className: string;
  trimester: number;
  blockLabels: string[];
}) {
  if (rows.length === 0) return;

  const header = ['Alumne/a', 'Grup', 'Trimestre', 'Blocs inclosos', 'Comentari'];
  const scopeLabel = blockLabels.join(' + ');
  const lines = [
    header.map(csvCell).join(','),
    ...rows.map((r) =>
      [r.studentName, r.course || className, `T${trimester}`, scopeLabel, r.text].map(csvCell).join(',')
    ),
  ];

  const blob = new Blob(['\ufeff', lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Comentaris_${className.replace(/\s+/g, '_')}_T${trimester}_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function formatBlocksForClipboard(rows: PartialExportRow[], blockLabels: string[]): string {
  const header = `=== ${blockLabels.join(' · ').toUpperCase()} (${rows.length} alumnes) ===\n`;
  const body = rows
    .map((r) => {
      const clean = r.text.replace(/\[(.*?)\]\(evolution-highlight\)/g, '$1').trim();
      return `${r.studentName.toUpperCase()}\n${clean}`;
    })
    .join('\n\n----------------------------------------\n\n');
  return `${header}\n${body}`;
}
