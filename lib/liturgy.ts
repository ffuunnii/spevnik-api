/**
 * Liturgical day from the Slovak liturgical calendar at lc.kbs.sk (Konferencia biskupov Slovenska).
 * The site has no API, so the day page is parsed. Only the first celebration of the day is used
 * (the one listed first, e.g. the Sunday, not an optional memorial after "alebo").
 */

export type SeasonKey = 'advent' | 'christmas' | 'lent' | 'easter' | 'ordinary';
export type ColorKey = 'violet' | 'green' | 'white' | 'red' | 'rose' | 'black';

export interface Liturgy {
  /** YYYY-MM-DD of the readings (a Saturday evening mass gets Sunday's). */
  date: string;
  /** "4. adventná nedeľa", "Narodenie Pána"… */
  dayName: string;
  /** "slávnosť", "sviatok", "spomienka"… when the site says so. */
  rank: string | null;
  /** "Adventné obdobie"… */
  season: string;
  seasonKey: SeasonKey;
  color: ColorKey;
  /** "Fialová"… */
  colorName: string;
  psalm: { ref: string; number: number | null; refrain: string } | null;
  /** The verse before the gospel: intro "Aleluja, aleluja, aleluja." or the Lent acclamation. */
  acclamation: { intro: string; verse: string } | null;
  /** "Lk 1, 26-38" */
  gospel: string | null;
  /** The day on lc.kbs.sk, for people who want to read everything. */
  url: string;
}

const COLORS: Record<string, ColorKey> = {
  fialová: 'violet',
  zelená: 'green',
  biela: 'white',
  červená: 'red',
  ružová: 'rose',
  čierna: 'black',
};

const SEASONS: [RegExp, SeasonKey][] = [
  [/advent/i, 'advent'],
  [/viano/i, 'christmas'],
  [/pôst/i, 'lent'],
  [/veľkono/i, 'easter'],
  [/cezro/i, 'ordinary'],
];

const ENTITIES: Record<string, string> = { nbsp: ' ', thinsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', ndash: '–' };

function text(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|\w+);/g, (m, e: string) =>
      e.startsWith('#') ? String.fromCodePoint(Number(e.slice(1))) : (ENTITIES[e] ?? m),
    )
    .replace(/\s+/g, ' ')
    .trim();
}

/** The YYYYMMDD of `date` (YYYY-MM-DD). */
export const compactDate = (date: string) => date.slice(0, 10).replaceAll('-', '');

export const lcUrl = (date: string) => `https://lc.kbs.sk/?den=${compactDate(date)}`;

/**
 * The day whose readings a mass at `dateTime` uses: from Saturday 16:00 on it is the Sunday vigil.
 * `dateTime` is wall-clock "YYYY-MM-DDTHH:MM[:SS]" or just "YYYY-MM-DD".
 */
export function readingsDate(dateTime: string): string {
  const day = dateTime.slice(0, 10);
  const hour = Number(dateTime.slice(11, 13) || '0');
  const d = new Date(`${day}T12:00:00Z`);
  if (d.getUTCDay() === 6 && hour >= 16) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Parses a day page of lc.kbs.sk. Returns null when the page doesn't look like one. */
export function parseLiturgy(html: string, date: string): Liturgy | null {
  // First celebration only: from the first lcDENalt up to the next one.
  const start = html.indexOf("class='lcDENalt");
  if (start === -1) return null;
  const next = html.indexOf("class='lcDENalt", start + 1);
  const block = html.slice(start, next === -1 ? undefined : next);

  const h2 = /<h2(?: title='([^']*)')?>([\s\S]*?)<\/h2>/.exec(block);
  if (!h2) return null;
  // Only the first celebration: another one follows "alebo" in a span of its own. An "alebo"
  // followed by plain text is just a second name ("2. Veľkonočná nedeľa alebo Nedeľa Božieho milosrdenstva").
  const heading = h2[2].split(/<br\s*\/?>\s*<span class="lcMOD">alebo<\/span>\s*(?=<span)/)[0];

  const colorTitle = /lcFARBA[^']*' title='Liturgická farba: ([^']+)'/.exec(heading)?.[1] ?? '';
  const color = COLORS[colorTitle.toLowerCase()];
  const dayName = text(heading.replace(/<span class='lcFARBA[\s\S]*?<\/span>/g, '').replace(/<i class='lcTYP'>[\s\S]*?<\/i>/, ''))
    .replace(/^[A-ZÁČĎÉÍĹĽŇÓÔŔŠŤÚÝŽ ]+:\s*/, '');
  const rankMatch = /<i class='lcTYP'>\(([\s\S]*?)\)<\/i>/.exec(heading);
  if (!dayName || !color) return null;

  let season = (h2[1] ?? '').split(';')[0].trim();
  let seasonKey = SEASONS.find(([re]) => re.test(season))?.[1] ?? 'ordinary';
  // The site labels Christmas Day with the Advent cycle; from 25 December it is Christmas time.
  if (seasonKey === 'advent' && date.slice(5, 7) === '12' && Number(date.slice(8, 10)) >= 25) {
    season = 'Vianočné obdobie';
    seasonKey = 'christmas';
  }
  if (!season) season = 'Cezročné obdobie';

  // The summary at the top of the day lists the readings; the full texts follow in lcBODY.
  const info = block.split("class='lcBODY'")[0];

  let psalm: Liturgy['psalm'] = null;
  const psalmBlock = /class="lcCITANIE lcZALM">([\s\S]*?)<\/div>/.exec(info)?.[1];
  if (psalmBlock) {
    const ref = text(/<label>([\s\S]*?)<\/label>/.exec(psalmBlock)?.[1] ?? '');
    const refrain = text(/class="lcRESPblock">[\s\S]*?class="lcVERS">([\s\S]*?)<\/span>/.exec(psalmBlock)?.[1] ?? '');
    const number = /^Ž\s*(\d+)/.exec(ref)?.[1];
    if (ref) psalm = { ref, number: number ? Number(number) : null, refrain };
  }

  let acclamation: Liturgy['acclamation'] = null;
  const vpe = /class="lcVPEblock"><span class="lcVPE">([\s\S]*?)<\/span>\s*<span class="lcVERS">([\s\S]*?)<\/span>/.exec(info);
  if (vpe) acclamation = { intro: text(vpe[1]), verse: text(vpe[2]) };

  const gospelMatch = /class="lcSUR" title="[^"]*Evanjeli[^"]*"><label>([\s\S]*?)<\/label>/.exec(info);

  return {
    date,
    dayName,
    rank: rankMatch ? text(rankMatch[1]) : null,
    season,
    seasonKey,
    color,
    colorName: colorTitle,
    psalm,
    acclamation,
    gospel: gospelMatch ? text(gospelMatch[1]) : null,
    url: lcUrl(date),
  };
}

/** Downloads and parses the day. `date` is YYYY-MM-DD. */
export async function fetchLiturgy(date: string): Promise<Liturgy | null> {
  const res = await fetch(lcUrl(date), { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  return parseLiturgy(await res.text(), date);
}
