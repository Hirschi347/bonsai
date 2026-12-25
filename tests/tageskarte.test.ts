import { expect, test } from 'vitest';
import { makeTree, newGame } from '../src/sim/game';
import { dayGaps } from '../src/sim/care';
import { dayText } from '../src/ui/panels';

test('Die Tageskarte nennt immer alle fünf Bedingungen', () => {
  const g = newGame(0, 1), t = makeTree(g, 'ulme', 'anzucht'); g.trees.push(t); t.phase = 2; t.water = 70; t.stress = 0; t.health = 100; t.loc = 'halbschatten';
  t.today = { ...t.today, low: 70, wet: 0, stress: 0, health: 100, fit: 1, ticks: 0 };
  const good = dayText(g, t); expect(good.rules).toHaveLength(5); expect(good.rules.filter((r) => !r.ok)).toEqual([]); expect(good.ok).toBe(true);
  t.today.low = 5; const bad = dayText(g, t); expect(bad.ok).toBe(false); expect(bad.rules.filter((r) => !r.ok).map((r) => r.rule)).toEqual(['Wasser nie unter 20']); expect(dayGaps(t.today)).toEqual(['Die Erde war zu trocken.']);
  t.phase = 0; const seed = dayText(g, t); expect(seed.ok).toBeNull(); expect(seed.rules).toHaveLength(5); expect(seed.rules.every((r) => r.ok === null)).toBe(true);
});
