import { REPORT_FLUENCY_RULES } from '../../core/config/reportWritingRules.js';
import { reportFingerprint } from './reportFingerprint.js';

import { calculatePromptConfig } from '../../core/logic/toneMatrix.js';
import { buildReportPrompt } from '../../infrastructure/api/promptBuilder.js';
import { callGeminiAPI } from '../../infrastructure/api/geminiClient.js';
import { MAKER_SYSTEM_INSTRUCTION, SYSTEM_INSTRUCTION, PLANETA_BLAU_SYSTEM_INSTRUCTION } from '../../constants';
import { getRubricsForTrimester } from '../../core/config/rubrics/index.js';
import { buildPlanetaBlauReport } from './buildPlanetaBlauReport.js';
import { normalizeReportVocabulary } from '../../core/utils/reportVocabulary.js';

/**
 * Cas d'ús: Generar Informe d'Alumne
 * Coordina el flux des de la configuració de la UI fins a la recepció del text de l'IA.
 */
export const executeGenerateReport = async (student, configUI, trimester = 2) => {
  try {
    const rubrics = getRubricsForTrimester(trimester);

    // 1. Calcular la configuració de prompt (paràmetres tècnics)
    const { systemInstruction: toneInstruction, temperature, topP } = calculatePromptConfig(
      configUI.styleLevel, 
      configUI.intensityLevel
    );

    // --- SISTEMA DE HUELLA / CACHÉ ---
    // Historial trimestral que influeix directament en la redacció de l'informe
    const currentFingerprint = reportFingerprint(student, configUI, trimester);

    // Si ja existeix un informe i la huella coincideix, retornem el que ja tenim (tret que es forci la regeneració)
    if (!configUI?.forceRegenerate && student.state?.generatedReport && student.state?.reportFingerprint === currentFingerprint) {
      console.log("♻️ Reutilitzant informe existent per huella idèntica.");
      return { text: normalizeReportVocabulary(student.state.generatedReport), fingerprint: currentFingerprint, reused: true };
    }
    // ---------------------------------

    // 2. Construir el prompt de contingut
    const promptText = buildReportPrompt(student, toneInstruction, rubrics, trimester, configUI?.includedSections || null);

    // 3. Triar la System Instruction base segons el mode
    const isPureMaker = promptText.includes("### ROL: FACILITADOR/A DE L'ESPAI MAKER (STEAM) - ESPECIALISTA");
    const isPurePlanetaBlau = promptText.includes("### ROL: FACILITADOR/A DE L'ESPAI PLANETA BLAU - ESPECIALISTA");
    
    // Planeta Blau genera el relat per a les famílies localment.
    let generatedText = "";
    if (isPurePlanetaBlau) {
      generatedText = buildPlanetaBlauReport(student);
    } else {
      const finalSystemInstruction = isPureMaker 
        ? MAKER_SYSTEM_INSTRUCTION 
        : SYSTEM_INSTRUCTION;

      generatedText = await callGeminiAPI(promptText, {
        systemInstruction: finalSystemInstruction + '\n\n' + REPORT_FLUENCY_RULES,
        temperature,
        topP
      });
    }

    // 4b. Determinisme PI: Si l'alumne té marcat Pla Individual (PI), incorporem
    // la clàusula legal obligatòria de forma determinista en codi local, sense dependre
    // de l'al·lucinació de la IA ni enviar dades sensibles de salut/necessitats especials al model.
    const piClause = "Aquesta avaluació s'ha realitzat d'acord amb els criteris i les adaptacions recollides al seu Pla Individual (PI).";
    if (student.info?.isPI && !generatedText.includes(piClause)) {
      generatedText = `${generatedText.trim()}\n\n${piClause}`;
    }

    return { text: normalizeReportVocabulary(generatedText), fingerprint: currentFingerprint, reused: false };

  } catch (error) {
    console.error("Error en el cas d'ús GenerateStudentReport:", error);
    throw error;
  }
};

/**
 * Cas d'ús: Generar només els blocs seleccionats d'un alumne (sense sobreescriure l'informe complet).
 */
export const executeGeneratePartialReport = async (
  student,
  includedSections,
  configUI = { styleLevel: 0.5, intensityLevel: 0 },
  trimester = 2
) => {
  try {
    const sections = Array.isArray(includedSections) ? [...new Set(includedSections)].sort() : [];
    if (sections.length === 0) {
      throw new Error("Cal seleccionar com a mínim un bloc per redactar.");
    }

    const rubrics = getRubricsForTrimester(trimester);
    const { systemInstruction: toneInstruction, temperature, topP } = calculatePromptConfig(
      configUI?.styleLevel ?? 0.5,
      configUI?.intensityLevel ?? 0
    );

    const partialFingerprint = reportFingerprint(student, { ...configUI, includedSections: sections }, trimester);

    // Si només es demana Planeta Blau, reutilitzem el generador determinista local
    if (sections.length === 1 && sections[0] === 'ambit_planeta_blau') {
      const text = normalizeReportVocabulary(buildPlanetaBlauReport(student));
      return { text, fingerprint: partialFingerprint };
    }

    const promptText = buildReportPrompt(student, toneInstruction, rubrics, trimester, sections);
    const isPureMaker = promptText.includes("### ROL: FACILITADOR/A DE L'ESPAI MAKER (STEAM) - ESPECIALISTA");

    const partialOverride = `\n\n### SOBRESCRIPCIÓ DE MODE PARCIAL (PRIORITAT MÀXIMA):\nEstàs redactant EXCLUSIVAMENT els blocs sol·licitats al prompt. NO afegeixis introduccions, ni paràgrafs de personalitat, ni altres àrees, ni la clàusula PI, ni "--- SECCIÓ ALUMNE ---" si no s'han inclòs explícitament en aquest prompt.`;
    const finalSystemInstruction = (isPureMaker ? MAKER_SYSTEM_INSTRUCTION : SYSTEM_INSTRUCTION) + partialOverride;

    let generatedText = await callGeminiAPI(promptText, {
      systemInstruction: finalSystemInstruction + '\n\n' + REPORT_FLUENCY_RULES,
      temperature,
      topP
    });

    // Neteja de seguretat si el model ha afegit "--- SECCIÓ ALUMNE ---" quan no tocava
    if (!sections.includes('closing') && generatedText.includes('--- SECCIÓ ALUMNE ---')) {
      generatedText = generatedText.split('--- SECCIÓ ALUMNE ---')[0].trim();
    }

    return { text: normalizeReportVocabulary(generatedText.trim()), fingerprint: partialFingerprint };
  } catch (error) {
    console.error("Error en el cas d'ús GeneratePartialReport:", error);
    throw error;
  }
};
