# Instruccions permanents de manteniment — Evaluo Studio

## Contracte de qualitat de la redacció (acordat el 4 de desembre de 2026)

Abans de modificar qualsevol generador d'informes, llegeix `core/config/reportWritingRules.js` i, per a Planeta Blau, `core/config/planetaBlauFamilyWriting.js`. Les normes són acumulatives: no eliminis les anteriors en actualitzar l'aplicació.

- Tres revisions obligatòries: pedagògica (fidelitat a evidències, nivells, matisos, suport i adaptacions), narrativa (estructura, coherència, cohesió, redundància, repeticions de mots i famílies lèxiques, connectors), lingüística i afectiva (ortografia catalana, sintaxi, concordança, paral·lelisme, pronoms, puntuació, naturalitat i calidesa).
- Redacta per a famílies amb veu de mestre: accions observables, valoracions afectuoses mesurades, millores plantejades com a treball compartit. No inventis situacions ni modifiquis nivells per millorar l'estil. Evita calcs, cadenes de substantius, fórmules repetitives i sinònims forçats. No prohibeixis mecànicament una paraula necessària.
- En Planeta Blau: idees científiques, no idees de ciències; «dona» sense accent; «fent servir» o «utilitzant»; comiat personalitzat segons evidències, mai «Ha estat un plaer compartir aquest espai amb tu». Distingeix investigació, comprensió, aplicació, comunicació, organització, implicació i autoavaluació. Mantén els matisos docents i les etiquetes històriques.
- Aplica les regles a informes complets i parcials, a tots els àmbits, inclòs Maker. Planeta Blau té un generador local determinista; les seves frases i transicions s'han de revisar també explícitament.
- No sobreescriguis informes revisats o dades d'avaluació existents. Actualitza la versió de les normes per detectar informes anteriors que es poden regenerar voluntàriament.
- Abans d'integrar canvis: doble comprovació independent de fidelitat pedagògica/dades i de qualitat lingüística/funcionament; executa `node --test tests/planetaBlauFamilyWriting.test.js`, comprova els fluxos complet/parcial, i quan sigui possible `npm run lint` i `npm run build`. Si alguna comprovació no es pot executar, indica-ho explícitament. No publiquis dades identificatives d'alumnes ni informes reals al repositori.
