import { writeFileSync } from 'node:fs';
import { ADULT_EXTRA_CHARS, STRUCTURE_LEVELS, buildCatalog } from '../src/structure-island/catalog.ts';
import { enclosureCutEdges, labelEnclosureEdges } from '../src/structure-island/cutEngine.ts';
import type { GlyphDef, Pt, StructureKind } from '../src/structure-island/catalog.ts';

const tolerance = 0.09;
const AUDITED = new Set(['星', '森', '晶', '品']);

const structureType: Record<StructureKind, string> = {
  LR: 'left-right',
  TB: 'top-bottom',
  LMR: 'left-center-right',
  TMB: 'top-center-bottom',
  SEMI: 'semi-enclosing',
  ENCLOSED: 'full-enclosing',
  PIN: 'pinzi',
};

const round = (n: number) => Math.round(n * 10000) / 10000;

function zoneFromLine(id: string, line: Pt[]) {
  const a = line[0]!;
  const b = line[line.length - 1]!;
  const horizontal = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
  if (horizontal) {
    const y = line.reduce((s, p) => s + p.y, 0) / line.length;
    const xs = line.map((p) => p.x);
    return {
      id,
      axis: 'horizontal' as const,
      position: round(y / 1000),
      start: round(Math.min(...xs) / 1000),
      end: round(Math.max(...xs) / 1000),
      tolerance,
    };
  }
  const x = line.reduce((s, p) => s + p.x, 0) / line.length;
  const ys = line.map((p) => p.y);
  return {
    id,
    axis: 'vertical' as const,
    position: round(x / 1000),
    start: round(Math.min(...ys) / 1000),
    end: round(Math.max(...ys) / 1000),
    tolerance,
  };
}

function innerBox(glyph: GlyphDef) {
  const inner = glyph.parts.find((part) => part.id === 'I');
  const poly = inner?.polygon ?? [];
  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    r: Math.max(...xs),
    b: Math.max(...ys),
  };
}

function zonesFor(glyph: GlyphDef) {
  if (glyph.structure === 'SEMI' || glyph.structure === 'ENCLOSED') {
    const edges = labelEnclosureEdges(enclosureCutEdges(glyph.structure, glyph.char, innerBox(glyph)));
    return edges.map((edge) => zoneFromLine(edge.id, edge.line));
  }
  return glyph.tasks.map((task) => zoneFromLine(task.id, task.line));
}

const catalog = buildCatalog();
const levelOf = new Map<string, number[]>();
for (const [key, level] of Object.entries(STRUCTURE_LEVELS)) {
  for (const word of level.words) {
    const ids = levelOf.get(word.char) ?? [];
    ids.push(Number(key));
    levelOf.set(word.char, ids);
  }
}

const words = new Map<string, { parts: string[] }>();
for (const level of Object.values(STRUCTURE_LEVELS)) {
  for (const word of level.words) words.set(word.char, { parts: word.parts });
}
for (const ch of ADULT_EXTRA_CHARS) {
  if (!words.has(ch) && catalog[ch]) words.set(ch, { parts: catalog[ch]!.parts.map((p) => p.id) });
}

const characters = [...words.keys()].map((char) => {
  const glyph = catalog[char];
  if (!glyph) throw new Error(`missing ${char}`);
  const cutZones = zonesFor(glyph);
  return {
    char,
    structureType: structureType[glyph.structure],
    cutCount: cutZones.length,
    parts: words.get(char)!.parts,
    levelIds: levelOf.get(char) ?? [],
    seamSource: AUDITED.has(char) ? 'audited' : 'catalog',
    requiresAllZones: true,
    cutZones,
  };
});

writeFileSync(
  'src/data/characterBank.json',
  `${JSON.stringify({ version: 1, coordinateSpace: '0-1', characters }, null, 2)}\n`,
  'utf8',
);
console.log(`wrote ${characters.length} characters`);
