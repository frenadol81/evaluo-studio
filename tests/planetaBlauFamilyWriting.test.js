import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlanetaBlauReport } from '../application/useCases/buildPlanetaBlauReport.js';
import { normalizeReportVocabulary } from '../core/utils/reportVocabulary.js';
import { RUBRIC_PLANETA_BLAU } from '../core/config/rubrics/08_planeta_blau.js';
import { reportFingerprint } from '../application/useCases/reportFingerprint.js';
import { REPORT_WRITING_RULES_VERSION } from '../core/config/reportWritingRules.js';
const ids=['comprenc','investigo','aplico','comunico','organitzo','implico','autoavaluacio'];
const fixture=(levels,extra={})=>({info:{name:'Alumne Prova 4º A'},content:{planetaBlauLevels:Object.fromEntries(ids.map((id,i)=>[id,String(levels[i])])),...extra}});
test('automatic reports: all 16,384 single-level profiles',()=>{
 for(let n=0;n<4**7;n++){
  const t=buildPlanetaBlauReport(fixture(ids.map((_,i)=>Math.floor(n/4**i)%4+1)));
  assert.equal(t.split('\n\n').length,4);
  assert.doesNotMatch(t,/\bsap\b|ha estat un plaer|idees de ciències|undefined|\{nom\}|,\s*,/i);
 }
});
test('historical tags and explicit levels agree',()=>{
 for(const criterion of RUBRIC_PLANETA_BLAU.data)for(const [lev,tag] of Object.entries(criterion.optionsByLevel)){
  assert.equal(buildPlanetaBlauReport({info:{name:'Alumne Prova'},content:{tags:[tag]}}),buildPlanetaBlauReport({info:{name:'Alumne Prova'},content:{planetaBlauLevels:{[criterion.id]:lev}}}));
 }
});
test('preserves custom wording, explicit missing evidence and teacher observations',()=>{
 const t=buildPlanetaBlauReport({info:{name:'Alumne'},content:{planetaBlauLevels:{comprenc:'sense_evidencies'},customPhrases:{aplico:'{nom} té una frase docent.'}}});
 assert.match(t,/no es disposa de prou evidències/);
 assert.match(t,/Alumne té una frase docent/);
 const note="Durant les sessions de Planeta Blau ha mantingut una actitud sovint passiva, participant de manera molt discreta i requerint estímuls continus per involucrar-se en les propostes de l'equip.";
 const notes=buildPlanetaBlauReport(fixture([1,1,1,1,2,2,4],{nuances:{implico:[note,'Nota específica.','Nota específica.']}}));
 assert.match(notes,/animar contínuament/);
 assert.equal(notes.split('Nota específica.').length,2);
});
test('old greeting and cached reports',()=>{
 assert.equal(normalizeReportVocabulary('Text.\n\nHa estat un plaer compartir aquest espai amb tu, Alumne. Continua!'),'Text.\n\nContinua!');
 assert.equal(JSON.parse(reportFingerprint(fixture([2,2,2,2,3,2,4]),{},1)).rulesVersion, REPORT_WRITING_RULES_VERSION);
});

test('warmth and syntax in mixed and strong profiles',()=>{
 const strong=buildPlanetaBlauReport(fixture([3,3,3,3,3,4,4]));
 assert.match(strong,/Treballa amb autonomia al llarg del procés científic/);
 assert.match(strong,/els dona espai/);
 assert.doesNotMatch(strong,/autonomia.*autonomia|observacions.*observa\b|bon funcionament de l’equip/);
 const mixed=buildPlanetaBlauReport(fixture([2,3,3,3,3,3,4]));
 assert.match(mixed,/encara necessita suport/);
 assert.match(mixed,/de manera independent/);
 assert.match(mixed,/explica sense ajuda/);
 assert.doesNotMatch(mixed,/proposa solucions als reptes, posar-les/);
});

test('human voice retains frequency of support without abstract phrases',()=>{
 const frequent=buildPlanetaBlauReport(fixture([2,2,2,2,2,2,4]));
 assert.match(frequent,/sovint li hem de recordar/);
 assert.doesNotMatch(frequent,/Els recordatoris freqüents/);
 const continuous=buildPlanetaBlauReport(fixture([2,2,2,2,1,2,4]));
 assert.match(continuous,/acompanyar de manera continuada/);
});
