import { writeFileSync } from 'node:fs';
import { buildCatalog, DOJO_LEVELS, STRUCTURE_LEVELS, ADULT_EXTRA_CHARS, CATALOG_VERSION } from '../src/structure-island/catalog.ts';

const catalog = buildCatalog();
const seams: Record<string, unknown> = {};
for (const [ch, g] of Object.entries(catalog)) {
  seams[ch] = {
    char: g.char,
    structure: g.structure,
    structureNameZh: g.structureNameZh,
    tasks: g.tasks.map((t) => ({
      id: t.id,
      line: t.line,
      groups: t.groups,
      forbidden: t.forbidden,
      allowedBridges: t.allowedBridges,
      halfWidth: t.halfWidth,
      endpointRadius: t.endpointRadius,
      coverage: t.coverage,
      maxDeviation: t.maxDeviation,
      inRatio: t.inRatio,
      detour: t.detour,
    })),
    parts: g.parts.map((p) => ({
      id: p.id,
      polygon: p.polygon,
      hole: p.hole ?? null,
      shift: p.shift,
    })),
    review: g.review,
  };
}
const payload = {
  version: CATALOG_VERSION,
  review: 'UNREVIEWED_PROTOTYPE_ONLY',
  note: 't401u candidate seams; not clinically reviewed. Hint after 2 consecutive misses.',
  levels: STRUCTURE_LEVELS,
  dojoLevels: DOJO_LEVELS,
  adultExtraChars: [...ADULT_EXTRA_CHARS],
  characters: seams,
};
writeFileSync(new URL('../src/structure-island/seams.json', import.meta.url), JSON.stringify(payload, null, 2));
writeFileSync(new URL('../public/structure-island/seams.json', import.meta.url), JSON.stringify(payload, null, 2));
console.log('seams chars', Object.keys(seams).length);
