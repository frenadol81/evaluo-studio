import { RUBRIC_PLANETA_BLAU } from '../../core/config/rubrics/08_planeta_blau.js';
import { PLANETA_BLAU_FAMILY_PHRASES } from '../../core/config/planetaBlauFamilyWriting.js';
import { normalizeReportVocabulary } from '../../core/utils/reportVocabulary.js';

/**
 * Neteja el curs afegit com a segon cognom si s'ha importat des d'Espais
 * (ex: "Lucía Pérez 4º A" -> "Lucía Pérez", "Marc Garcia 5º B" -> "Marc Garcia")
 */
export const cleanCourseFromName = (name) => {
  if (!name) return "";
  return name.replace(/\s*[\(\[]?[1-6](?:º|t|rt|è|r|n)?\s*[A-Za-z]?[\)\]]?$/i, '').trim();
};

/**
 * Extreu ÚNICAMENT el nom de pila net (sense cognoms, sense curs i sense article personal).
 * Exemples:
 * - "Lucía Pérez 4º A" -> "Lucía"
 * - "Marc Garcia 5º B" -> "Marc"
 * - "Na Clara Soler" -> "Clara"
 * - "En Josep Maria Puig 4º A" -> "Josep Maria"
 * - "García Pérez, Lucía 4º A" -> "Lucía"
 */
export const getCleanFirstNameOnly = (rawName) => {
  if (!rawName) return "";
  let clean = cleanCourseFromName(rawName);

  // Format "Cognoms, Nom"
  if (clean.includes(',')) {
    const parts = clean.split(',');
    if (parts[1] && parts[1].trim()) {
      clean = parts[1].trim();
    }
  }

  // Elimina articles personals catalans (En, Na, El, La, L', L')
  clean = clean.replace(/^(?:(?:en|na|el|la)\s+|l['’]\s*)/i, '');

  // Gestió de noms compostos habituals
  const compoundNames = [
    'josep maria', 'maria del mar', 'joan pau', 'maria rosa', 'ana maria', 
    'juan carlos', 'jose antonio', 'maria teresa', 'maria carmen', 'maria jesus',
    'maría del mar', 'josé maría', 'josé antonio', 'josé manuel', 'miguel ángel',
    'victor manuel', 'francisco javier'
  ];
  const lower = clean.toLowerCase();
  for (const compound of compoundNames) {
    if (lower === compound || lower.startsWith(compound + ' ')) {
      return clean.slice(0, compound.length).trim();
    }
  }

  return clean.split(/\s+/)[0] || clean;
};

/**
 * Neteja l'article personal (En, Na, El, La, L') per obtenir el vocatiu {nom_final}
 */
const getNomFinal = (rawName) => {
  return getCleanFirstNameOnly(rawName);
};

/**
 * Elimina etiquetes diagnòstiques o metacognitives entre parèntesis que no han d'aparèixer
 * a l'informe final destinat a les famílies (ex: "(realisme i metacognitiu)", "(Realisme Metacognitiu):")
 */
export const cleanDiagnosticTags = (text) => {
  if (!text) return "";
  return text
    .replace(/^\s*\([^\)]+\)\s*:?\s*/gi, '')
    .replace(/\s*\((?:realisme|metacognitiu|sobreestimaci[oó]|infravaloraci[oó]|desconnexi[oó]|irrealisme)[^\)]*\)\s*:?\s*/gi, ' ')
    // Elimina la menció als següents passos / propers reptes a l'autoavaluació per evitar duplicitats amb el paràgraf 2/3
    .replace(/,\s*reconeix què li ha costat\s*(?:,\s*)?(?:i\s*)?identifica(?:nt)? amb realisme els seus propers reptes/gi, ' i reconeix què li ha costat')
    .replace(/(?:,\s*)?(?:i\s*)?identifica(?:nt)? amb realisme els seus propers reptes/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
};

/**
 * Genera el relat per a les famílies a partir dels nivells i matisos del docent.
 */
export const buildPlanetaBlauReport = (student) => {
  if (!student) return "";

  const info = student.info || {};
  const content = student.content || {};
  const tags = content.tags || [];
  const nuances = content.nuances || {};
  const customPhrases = content.customPhrases || {};
  const pbLevels = content.planetaBlauLevels || {};
  const singleLevels = {};

  // El nom a utilitzar a tot l'informe ha de ser ÚNICAMENT el nom de pila, sense cognoms
  const rawFullName = (info.name || "").trim() || "l'alumne/a";
  const firstName = getCleanFirstNameOnly(rawFullName) || "l'alumne/a";
  const fullName = firstName;
  const finalName = firstName;

  // Resolució del text de cada criteri en ordre
  const getCriterionText = (criterion) => {
    const cid = criterion.id;

    // 1. Frase personalitzada té prioritat màxima si s'ha definit
    if (customPhrases[cid] && typeof customPhrases[cid] === 'string' && customPhrases[cid].trim()) {
      let phrase = customPhrases[cid].trim();
      phrase = phrase.replace(/\{nom\}/g, fullName).replace(/\{nom_final\}/g, finalName);
      phrase = cleanDiagnosticTags(phrase);
      return appendObservation(phrase, cid);
    }

    // 2. Comprovar si s'ha marcat explícitament 'sense_evidencies'
    const isExplicitSenseEvidencies = 
      pbLevels[cid] === 'sense_evidencies' || 
      tags.includes(`pb_${cid}_sense_evidencies`) ||
      tags.includes(`sense_evidencies_${cid}`);

    if (isExplicitSenseEvidencies) {
      const senseText = criterion.senseEvidencies || `Encara no es disposa de prou evidències per valorar aquest àmbit.`;
      return appendObservation(senseText, cid);
    }

    // 3. Cercar les opcions seleccionades dins dels tags de l'estudiant
    const rowOptions = [...(criterion.options || []), ...Object.values(criterion.optionsByLevel || {})];
    let matchingOptions = rowOptions.filter(opt => {
      const cleanOpt = cleanDiagnosticTags(opt);
      if (tags.includes(opt) || tags.includes(cleanOpt)) return true;
      const substituted = opt.replace(/\{nom\}/g, fullName);
      if (tags.includes(substituted) || tags.includes(cleanDiagnosticTags(substituted))) return true;
      const substitutedFinal = opt.replace(/\{nom\}/g, finalName);
      if (tags.includes(substitutedFinal) || tags.includes(cleanDiagnosticTags(substitutedFinal))) return true;
      return false;
    });

    // Compatibilitat amb etiquetes històriques o diagnòstiques de l'autoavaluació
    if (cid === 'autoavaluacio' && matchingOptions.length === 0 && !Object.values(criterion.displayOptionsByLevel || {}).some(option => tags.includes(option)) && !criterion.optionsByLevel?.[pbLevels[cid]]) {
      if (tags.some(t => /\brealisme\b/i.test(t)) || pbLevels['autoavaluacio'] === '4') {
        matchingOptions = [criterion.optionsByLevel['4']];
      } else if (tags.some(t => /infravaloraci[oó]/i.test(t)) || pbLevels['autoavaluacio'] === '3') {
        matchingOptions = [criterion.optionsByLevel['3']];
      } else if (tags.some(t => /sobreestimaci[oó]/i.test(t)) || pbLevels['autoavaluacio'] === '2') {
        matchingOptions = [criterion.optionsByLevel['2']];
      } else if (tags.some(t => /desconnexi[oó]|irrealisme/i.test(t)) || pbLevels['autoavaluacio'] === '1') {
        matchingOptions = [criterion.optionsByLevel['1']];
      }
    }

    const levels = Object.entries(criterion.optionsByLevel || {})
      .filter(([level, option]) => matchingOptions.includes(option) || matchingOptions.includes((criterion.options || [])[Number(level) - 1]) || (criterion.displayOptionsByLevel?.[level] && tags.includes(criterion.displayOptionsByLevel[level])))
      .map(([level]) => level);
    if (levels.length === 0 && criterion.optionsByLevel?.[pbLevels[cid]]) {
      levels.push(pbLevels[cid]);
    }
    if (levels.length === 1) singleLevels[cid] = Number(levels[0]);
    const phrases = levels.map(level => PLANETA_BLAU_FAMILY_PHRASES[cid][Number(level) - 1]);
    if (phrases.length > 1) {
      return appendObservation(`El que hem observat varia segons l’activitat. ${phrases.join(' ')}`, cid);
    }
    return appendObservation(phrases[0] || '', cid);
  };

  const canonical = value => String(value || '').trim().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').replace(/[.!?]+$/, '').toLowerCase();
  const sentence = value => !value || /[.!?]$/.test(value) ? value : value + '.';
  const appendObservation = (text, id) => {
    const raw = nuances[id];
    let notes = [...new Map((Array.isArray(raw) ? raw : raw == null ? [] : [raw]).map(n => String(n).trim()).filter(Boolean).map(n => [canonical(n), n])).values()];
    if (id === 'implico' && singleLevels.implico === 2 && text === PLANETA_BLAU_FAMILY_PHRASES.implico[1]) {
      const passive = canonical("Durant les sessions de Planeta Blau ha mantingut una actitud sovint passiva, participant de manera molt discreta i requerint estímuls continus per involucrar-se en les propostes de l'equip.");
      const effort = canonical("En l'apartat d'esforç i dedicació, ha mostrat una implicació bastant justa i irregular, costant-li mantenir la constància necessària davant de les dificultats que han sorgit durant els experiments.");
      const hasPassive = notes.some(n => canonical(n) === passive);
      const hasEffort = notes.some(n => canonical(n) === effort);
      if (hasPassive || hasEffort) {
        text = hasPassive ? 'Al llarg de les sessions, la seva participació ha estat sovint molt discreta i ha necessitat estímuls continuats per involucrar-se en les propostes de l’equip. Tot i que hi ha hagut moments en què s’ha esforçat i ha contribuït a la feina compartida, en moltes activitats li ha costat mantenir aquesta implicació, especialment davant les dificultats.' : 'La seva implicació ha estat força limitada i poc constant. En algunes sessions ha contribuït a fer avançar l’equip, mentre que en moltes altres li ha costat participar prou i mantenir l’esforç davant les dificultats dels experiments.';
        if (hasPassive && hasEffort) text += ' L’esforç i la dedicació durant els experiments també han estat força limitats i poc constants.';
        text += ' L’acompanyarem perquè pugui assumir un paper més actiu i constant, col·laborar amb els companys i mantenir les seves responsabilitats fins que el grup hagi acabat la feina i recollit el material.';
        notes = notes.filter(n => ![passive, effort].includes(canonical(n)));
      }
    }
    return [text, ...notes.filter(n => !canonical(text).includes(canonical(n)))].filter(Boolean).map(sentence).join(' ');
  };

  // Criteris de la rúbrica
  const criteria = RUBRIC_PLANETA_BLAU.data || [];
  const findCriterion = (id) => criteria.find(c => c.id === id) || { id, options: [] };

  const comprencText = getCriterionText(findCriterion('comprenc'));
  const investigoText = getCriterionText(findCriterion('investigo'));
  const aplicoText = getCriterionText(findCriterion('aplico'));
  const comunicoText = getCriterionText(findCriterion('comunico'));
  const organitzoText = getCriterionText(findCriterion('organitzo'));
  const implicoText = getCriterionText(findCriterion('implico'));
  const autoavaluacioText = getCriterionText(findCriterion('autoavaluacio'));


  const variant = Array.from(firstName).reduce((sum, char) => sum + char.codePointAt(0), 0);
  const pick = options => options[variant % options.length];
  const level = id => singleLevels[id];
  const opening = pick([
    'Al llarg d’aquest trimestre, a Planeta Blau hem investigat sobre la flotació i la densitat, l’electricitat i el canvi climàtic.',
    'Durant les sessions de Planeta Blau hem treballat els reptes de la flotació i la densitat, l’electricitat i el canvi climàtic.',
    'Els reptes de la flotació i la densitat, l’electricitat i el canvi climàtic han centrat les sessions de Planeta Blau d’aquest trimestre.'
  ]);
  let investigation = investigoText;
  if (level('investigo') >= 2 && firstName !== "l'alumne/a") {
    const followUp = {
      2: 'Amb orientació, els compara amb les seves idees inicials i n’extreu conclusions senzilles.',
      3: 'Els contrasta amb les seves prediccions de manera autònoma i justifica les conclusions a partir de les proves.',
      4: 'Els interpreta amb autonomia, els contrasta amb les prediccions i justifica les conclusions amb les proves. Distingeix què permeten afirmar els resultats i què encara cal comprovar.'
    };
    investigation = appendObservation(firstName + ' ha recollit les observacions i els resultats dels experiments. ' + followUp[level('investigo')], 'investigo');
  }
  let understanding = comprencText;
  if (level('investigo') === 2 && level('comprenc') === 2)
    understanding = appendObservation('Aquest acompanyament també l’ajuda a avançar en la comprensió de les idees científiques treballades i a explicar què ha passat als experiments i per què.', 'comprenc');
  else if (level('investigo') >= 3 && level('comprenc') === 2)
    understanding = appendObservation('En la comprensió de les idees científiques, en canvi, va avançant i encara necessita suport per explicar què ha passat als experiments i per què.', 'comprenc');
  else if (level('investigo') >= 3 && level('comprenc') === 1)
    understanding = appendObservation('En canvi, necessita acompanyament freqüent per entendre les idees científiques i relacionar-les amb els fenòmens observats.', 'comprenc');
  else if (level('investigo') === 1 && level('comprenc') === 1)
    understanding = appendObservation('També necessita aquest acompanyament freqüent per comprendre les idees científiques treballades i relacionar-les amb allò que observa.', 'comprenc');
  let application = aplicoText;
  if (level('aplico') === 3 && level('comprenc') >= 3)
    application = appendObservation('També aplica aquests coneixements amb autonomia per proposar solucions als reptes, posar-les a prova i introduir-hi millores a partir dels resultats.', 'aplico');
  else if (level('aplico') === 3 && level('comprenc') >= 1 && level('comprenc') <= 2)
    application = appendObservation('En la resolució dels reptes, en canvi, aplica els aprenentatges amb autonomia per proposar solucions, posar-les a prova i introduir-hi millores a partir dels resultats.', 'aplico');
  else if (level('aplico') === 1 && level('investigo') === 1)
    application = appendObservation('Aquest suport freqüent també és necessari per aplicar els aprenentatges als reptes i participar quan es proposen, es proven o es milloren solucions.', 'aplico');
  const communication = level('comunico') === 1 && level('investigo') === 1 && level('aplico') === 1
    ? appendObservation('Acompanyem igualment aquest procés de manera freqüent quan ha d’explicar què ha fet, què ha passat i què n’ha après.', 'comunico')
    : comunicoText;
  // Group adjacent independent actions without repeating the same marker.
  if (level('investigo') >= 3 && level('comprenc') >= 3 && !nuances.comprenc) understanding = understanding.replace(' amb autonomia.', ' sense necessitat de suport.');
  if (level('investigo') >= 3 && level('aplico') >= 3 && !nuances.aplico) application = application.replace(' amb autonomia', ' de manera independent');
  let communicationText = level('investigo') >= 3 && level('comunico') === 3 && !nuances.comunico ? communication.replace('explica amb autonomia, ordre i claredat', 'explica sense ajuda, amb ordre i claredat,') : communication;
  // Clarify the scope of independence for all explicitly independent scientific actions.
  const independent = ['investigo','comprenc','aplico','comunico'].filter(id => level(id) >= 3);
  const scope = independent.length === 4 && !['investigo','comprenc','aplico','comunico'].some(id => nuances[id]) ? 'En el treball científic es desenvolupa amb autonomia.' : '';
  if (scope) {
    investigation = investigation.replace(' de manera autònoma', '').replace(' amb autonomia', '');
    understanding = understanding.replace(' sense necessitat de suport.', '.');
    application = application.replace(' de manera independent', '');
    communicationText = communicationText.replace('sense ajuda, amb ordre i claredat,', 'amb ordre i claredat');
  }
  // Combine related support needs instead of repeating the same introductory phrase.
  if (level('investigo') === 2 && level('aplico') === 2 && !nuances.aplico)
    application = application.replace(/^Amb orientació, aplica/, 'També l’acompanyem a aplicar').replace('i pensar com millorar-les', 'i a pensar com millorar-les');
  let science = [scope, investigation, understanding, application, communicationText].filter(Boolean).join(' ');
  if (['investigo','comprenc','aplico','comunico'].every(id => level(id) === 1 && !nuances[id])) {
    science = 'En aquest procés, necessita que l’acompanyem amb freqüència per recollir les observacions, contrastar els resultats amb les prediccions i arribar a conclusions a partir de les proves. Amb aquest suport, treballa la comprensió de les idees científiques, la relació amb els fenòmens observats i l’aplicació dels aprenentatges quan participa a l’hora de proposar, provar o millorar solucions. L’ajuda continua sent necessària quan ha d’explicar què ha fet, què ha passat i què n’ha après.';
  }
  let involvement = implicoText;
  if (level('organitzo') >= 3 && level('implico') >= 1 && level('implico') <= 2)
    involvement = 'Tot i aquesta autonomia, ' + involvement.charAt(0).toLowerCase() + involvement.slice(1);
  else if (level('organitzo') >= 3 && level('implico') === 3)
    involvement = involvement.replace(/^En general, /, 'En el treball compartit, ');
  else if (level('organitzo') >= 1 && level('organitzo') <= 2 && level('implico') >= 3) {
    if (level('implico') === 3) involvement = involvement.replace(/^En general, /, 'Malgrat que encara necessita suport per organitzar-se, ');
    else involvement = 'Això no impedeix que tingui un paper molt positiu en la feina compartida. ' + involvement.replace(/^Ens agrada veure com contribueix al bon funcionament de l’equip\. /, '');
  }
  let organisation = organitzoText;
  if (level('organitzo') === 3 && level('investigo') >= 3 && !nuances.organitzo)
    organisation = organisation.replace('s’organitza amb autonomia:', 's’organitza sense necessitat d’ajuda:');
  if (level('organitzo') >= 3 && level('implico') >= 1 && level('implico') <= 2)
    involvement = involvement.replace(/^Tot i aquesta autonomia, /, 'Tot i aquesta capacitat d’organització, ');
  const teamwork = [organisation, involvement].filter(Boolean).join(' ');
  let endings;
  if (level('implico') === 1 || level('implico') === 2) endings = [
    'T’animem a compartir les teves idees i a mantenir l’esforç, també quan les coses no surten a la primera!',
    'Anima’t a prendre un paper més actiu en els reptes i a mantenir la constància fins al final!'
  ];
  else if (level('organitzo') === 1 || level('organitzo') === 2) endings = [
    'Continua avançant pas a pas i confiant en les teves possibilitats per organitzar-te amb més autonomia!',
    'T’animem a seguir les fases de cada repte amb confiança i a guanyar autonomia!'
  ];
  else if (['comprenc','investigo','aplico'].some(id => level(id) === 1 || level(id) === 2)) endings = [
    'Continua fent-te preguntes, experimentant i buscant respostes a allò que observes!',
    'Anima’t a posar a prova les teves idees i a buscar el perquè de les coses!'
  ];
  else if (level('comunico') === 1 || level('comunico') === 2) endings = [
    'T’animem a continuar investigant i a compartir els teus descobriments amb cada vegada més claredat!',
    'Continua fent-te preguntes i explicant què descobreixes i com hi has arribat!'
  ];
  else if (level('autoavaluacio') === 3) endings = ['Continua fent-te preguntes i confiant també en tot allò que aconsegueixes!'];
  else if (level('implico') === 4) endings = ['Continua compartint els teus descobriments i ajudant l’equip a avançar!', 'Segueix investigant i compartint les teves idees amb l’equip!'];
  else endings = ['Continua posant a prova les teves idees i buscant el perquè de les coses!', 'Segueix fent-te preguntes i anant una mica més enllà en els teus descobriments!'];
  const ending = pick(endings);
  const closing = firstName === "l'alumne/a" ? ending : finalName + ', ' + ending.charAt(0).toLowerCase() + ending.slice(1);
  return normalizeReportVocabulary([[opening, science].filter(Boolean).join(' '), teamwork, autoavaluacioText, closing].filter(Boolean).join('\n\n'));
};
