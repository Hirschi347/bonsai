import { DAYS_PER_SEASON, DAYS_PER_YEAR, TICKS_PER_DAY, type Season } from '../config/balance';
export const SEASONS: Season[] = ['fruehling', 'sommer', 'herbst', 'winter'];
export const SEASON_NAMES: Record<Season, string> = { fruehling: 'Frühling', sommer: 'Sommer', herbst: 'Herbst', winter: 'Winter' };
/** Position im Spieljahr, 0 bis 1. Das Spiel beginnt im frühen Frühling. */
export const yearPos = (tick: number) => ((tick / TICKS_PER_DAY) % DAYS_PER_YEAR) / DAYS_PER_YEAR;
export const seasonOf = (tick: number): Season => SEASONS[Math.floor(yearPos(tick) * 4) % 4]!;
/** Fortschritt innerhalb der Jahreszeit, 0 bis 1. */
export const seasonPos = (tick: number) => (yearPos(tick) * 4) % 1;
export const days = (ticks: number) => ticks / TICKS_PER_DAY;
export const ticks = (d: number) => Math.round(d * TICKS_PER_DAY);
export const gameYears = (t: number) => days(t) / DAYS_PER_YEAR;
export const isLateWinter = (tick: number) => seasonOf(tick) === 'winter' && seasonPos(tick) >= 0.5;
export const isEarlySpring = (tick: number) => seasonOf(tick) === 'fruehling' && seasonPos(tick) < 0.6;
export function untilSeason(tick: number, s: Season): number {
  const target = SEASONS.indexOf(s) * DAYS_PER_SEASON;
  const now = (tick / TICKS_PER_DAY) % DAYS_PER_YEAR;
  return ((target - now + DAYS_PER_YEAR) % DAYS_PER_YEAR) * TICKS_PER_DAY;
}
/** Die Jahreszeit, die als Nächstes kommt. */
export const nextSeason = (tick: number): Season => SEASONS[(SEASONS.indexOf(seasonOf(tick)) + 1) % 4]!;
/** Wie lange diese Jahreszeit noch dauert, in Ticks. */
export const seasonLeft = (tick: number) => untilSeason(tick, nextSeason(tick));
/** Dauer für „noch …“ und „für …“: 2 Tage 3 Stunden. fmtSpan passt nach „in“ und „seit“. */
export const fmtDur = (t: number) => fmtSpan(t).replace('Tagen', 'Tage');
export function fmtSpan(t: number): string {
  const h = Math.max(0, Math.round((t / TICKS_PER_DAY) * 24));
  if (h < 1) return 'weniger als 1 Stunde';
  const d = Math.floor(h / 24), r = h % 24;
  const ds = d === 1 ? '1 Tag' : `${d} Tagen`, hs = r === 1 ? '1 Stunde' : `${r} Stunden`;
  return d === 0 ? hs : r === 0 || d >= 4 ? ds : `${ds} ${hs}`;
}
