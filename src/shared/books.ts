/** Catálogo canónico de los 66 libros de la Biblia protestante. */
export interface BookDef {
  n: number
  es: string
  en: string
  osis: string
  usfm: string
  /** Abreviaturas comunes (sin normalizar). */
  aliases: string[]
}

export const BOOKS: BookDef[] = [
  { n: 1, es: 'Génesis', en: 'Genesis', osis: 'Gen', usfm: 'GEN', aliases: ['gn', 'gen', 'ge'] },
  { n: 2, es: 'Éxodo', en: 'Exodus', osis: 'Exod', usfm: 'EXO', aliases: ['ex', 'exo', 'exod'] },
  { n: 3, es: 'Levítico', en: 'Leviticus', osis: 'Lev', usfm: 'LEV', aliases: ['lv', 'lev', 'le'] },
  { n: 4, es: 'Números', en: 'Numbers', osis: 'Num', usfm: 'NUM', aliases: ['nm', 'num', 'nu'] },
  { n: 5, es: 'Deuteronomio', en: 'Deuteronomy', osis: 'Deut', usfm: 'DEU', aliases: ['dt', 'deut', 'deu'] },
  { n: 6, es: 'Josué', en: 'Joshua', osis: 'Josh', usfm: 'JOS', aliases: ['jos', 'josh'] },
  { n: 7, es: 'Jueces', en: 'Judges', osis: 'Judg', usfm: 'JDG', aliases: ['jue', 'jdg', 'judg'] },
  { n: 8, es: 'Rut', en: 'Ruth', osis: 'Ruth', usfm: 'RUT', aliases: ['rt', 'rut'] },
  { n: 9, es: '1 Samuel', en: '1 Samuel', osis: '1Sam', usfm: '1SA', aliases: ['1sa', '1sam', '1s'] },
  { n: 10, es: '2 Samuel', en: '2 Samuel', osis: '2Sam', usfm: '2SA', aliases: ['2sa', '2sam', '2s'] },
  { n: 11, es: '1 Reyes', en: '1 Kings', osis: '1Kgs', usfm: '1KI', aliases: ['1re', '1ki', '1r', '1reyes'] },
  { n: 12, es: '2 Reyes', en: '2 Kings', osis: '2Kgs', usfm: '2KI', aliases: ['2re', '2ki', '2r', '2reyes'] },
  { n: 13, es: '1 Crónicas', en: '1 Chronicles', osis: '1Chr', usfm: '1CH', aliases: ['1cr', '1ch', '1cron'] },
  { n: 14, es: '2 Crónicas', en: '2 Chronicles', osis: '2Chr', usfm: '2CH', aliases: ['2cr', '2ch', '2cron'] },
  { n: 15, es: 'Esdras', en: 'Ezra', osis: 'Ezra', usfm: 'EZR', aliases: ['esd', 'ezr'] },
  { n: 16, es: 'Nehemías', en: 'Nehemiah', osis: 'Neh', usfm: 'NEH', aliases: ['neh', 'ne'] },
  { n: 17, es: 'Ester', en: 'Esther', osis: 'Esth', usfm: 'EST', aliases: ['est', 'esth'] },
  { n: 18, es: 'Job', en: 'Job', osis: 'Job', usfm: 'JOB', aliases: ['jb'] },
  { n: 19, es: 'Salmos', en: 'Psalms', osis: 'Ps', usfm: 'PSA', aliases: ['sal', 'salmo', 'psalm', 'ps', 'psa'] },
  { n: 20, es: 'Proverbios', en: 'Proverbs', osis: 'Prov', usfm: 'PRO', aliases: ['pr', 'prov', 'pro'] },
  { n: 21, es: 'Eclesiastés', en: 'Ecclesiastes', osis: 'Eccl', usfm: 'ECC', aliases: ['ec', 'ecl', 'ecc', 'eclesiastes'] },
  { n: 22, es: 'Cantares', en: 'Song of Solomon', osis: 'Song', usfm: 'SNG', aliases: ['cnt', 'cant', 'cantares', 'cantardeloscantares', 'song', 'sng', 'ct'] },
  { n: 23, es: 'Isaías', en: 'Isaiah', osis: 'Isa', usfm: 'ISA', aliases: ['is', 'isa'] },
  { n: 24, es: 'Jeremías', en: 'Jeremiah', osis: 'Jer', usfm: 'JER', aliases: ['jer', 'je'] },
  { n: 25, es: 'Lamentaciones', en: 'Lamentations', osis: 'Lam', usfm: 'LAM', aliases: ['lm', 'lam'] },
  { n: 26, es: 'Ezequiel', en: 'Ezekiel', osis: 'Ezek', usfm: 'EZK', aliases: ['ez', 'eze', 'ezk', 'ezek'] },
  { n: 27, es: 'Daniel', en: 'Daniel', osis: 'Dan', usfm: 'DAN', aliases: ['dn', 'dan', 'da'] },
  { n: 28, es: 'Oseas', en: 'Hosea', osis: 'Hos', usfm: 'HOS', aliases: ['os', 'hos', 'ose'] },
  { n: 29, es: 'Joel', en: 'Joel', osis: 'Joel', usfm: 'JOL', aliases: ['jl', 'joe', 'jol'] },
  { n: 30, es: 'Amós', en: 'Amos', osis: 'Amos', usfm: 'AMO', aliases: ['am', 'amo'] },
  { n: 31, es: 'Abdías', en: 'Obadiah', osis: 'Obad', usfm: 'OBA', aliases: ['abd', 'oba', 'obad'] },
  { n: 32, es: 'Jonás', en: 'Jonah', osis: 'Jonah', usfm: 'JON', aliases: ['jon', 'jonah'] },
  { n: 33, es: 'Miqueas', en: 'Micah', osis: 'Mic', usfm: 'MIC', aliases: ['miq', 'mic'] },
  { n: 34, es: 'Nahúm', en: 'Nahum', osis: 'Nah', usfm: 'NAM', aliases: ['nah', 'nam'] },
  { n: 35, es: 'Habacuc', en: 'Habakkuk', osis: 'Hab', usfm: 'HAB', aliases: ['hab'] },
  { n: 36, es: 'Sofonías', en: 'Zephaniah', osis: 'Zeph', usfm: 'ZEP', aliases: ['sof', 'zep', 'zeph'] },
  { n: 37, es: 'Hageo', en: 'Haggai', osis: 'Hag', usfm: 'HAG', aliases: ['hag', 'hageo'] },
  { n: 38, es: 'Zacarías', en: 'Zechariah', osis: 'Zech', usfm: 'ZEC', aliases: ['zac', 'zec', 'zech'] },
  { n: 39, es: 'Malaquías', en: 'Malachi', osis: 'Mal', usfm: 'MAL', aliases: ['mal'] },
  { n: 40, es: 'Mateo', en: 'Matthew', osis: 'Matt', usfm: 'MAT', aliases: ['mt', 'mat', 'matt'] },
  { n: 41, es: 'Marcos', en: 'Mark', osis: 'Mark', usfm: 'MRK', aliases: ['mr', 'mc', 'mar', 'mrk', 'mk'] },
  { n: 42, es: 'Lucas', en: 'Luke', osis: 'Luke', usfm: 'LUK', aliases: ['lc', 'luc', 'luk', 'lk'] },
  { n: 43, es: 'Juan', en: 'John', osis: 'John', usfm: 'JHN', aliases: ['jn', 'jhn', 'joh'] },
  { n: 44, es: 'Hechos', en: 'Acts', osis: 'Acts', usfm: 'ACT', aliases: ['hch', 'hec', 'act', 'hechosdelosapostoles'] },
  { n: 45, es: 'Romanos', en: 'Romans', osis: 'Rom', usfm: 'ROM', aliases: ['ro', 'rom', 'rm'] },
  { n: 46, es: '1 Corintios', en: '1 Corinthians', osis: '1Cor', usfm: '1CO', aliases: ['1co', '1cor'] },
  { n: 47, es: '2 Corintios', en: '2 Corinthians', osis: '2Cor', usfm: '2CO', aliases: ['2co', '2cor'] },
  { n: 48, es: 'Gálatas', en: 'Galatians', osis: 'Gal', usfm: 'GAL', aliases: ['gal', 'ga'] },
  { n: 49, es: 'Efesios', en: 'Ephesians', osis: 'Eph', usfm: 'EPH', aliases: ['ef', 'efe', 'eph'] },
  { n: 50, es: 'Filipenses', en: 'Philippians', osis: 'Phil', usfm: 'PHP', aliases: ['fil', 'flp', 'php', 'phil'] },
  { n: 51, es: 'Colosenses', en: 'Colossians', osis: 'Col', usfm: 'COL', aliases: ['col'] },
  { n: 52, es: '1 Tesalonicenses', en: '1 Thessalonians', osis: '1Thess', usfm: '1TH', aliases: ['1ts', '1te', '1th', '1tes', '1thess'] },
  { n: 53, es: '2 Tesalonicenses', en: '2 Thessalonians', osis: '2Thess', usfm: '2TH', aliases: ['2ts', '2te', '2th', '2tes', '2thess'] },
  { n: 54, es: '1 Timoteo', en: '1 Timothy', osis: '1Tim', usfm: '1TI', aliases: ['1ti', '1tim'] },
  { n: 55, es: '2 Timoteo', en: '2 Timothy', osis: '2Tim', usfm: '2TI', aliases: ['2ti', '2tim'] },
  { n: 56, es: 'Tito', en: 'Titus', osis: 'Titus', usfm: 'TIT', aliases: ['tit'] },
  { n: 57, es: 'Filemón', en: 'Philemon', osis: 'Phlm', usfm: 'PHM', aliases: ['flm', 'filem', 'phm', 'phlm'] },
  { n: 58, es: 'Hebreos', en: 'Hebrews', osis: 'Heb', usfm: 'HEB', aliases: ['heb'] },
  { n: 59, es: 'Santiago', en: 'James', osis: 'Jas', usfm: 'JAS', aliases: ['stg', 'sant', 'jas', 'james'] },
  { n: 60, es: '1 Pedro', en: '1 Peter', osis: '1Pet', usfm: '1PE', aliases: ['1pe', '1pt', '1ped', '1pet'] },
  { n: 61, es: '2 Pedro', en: '2 Peter', osis: '2Pet', usfm: '2PE', aliases: ['2pe', '2pt', '2ped', '2pet'] },
  { n: 62, es: '1 Juan', en: '1 John', osis: '1John', usfm: '1JN', aliases: ['1jn', '1jo', '1jhn', '1john'] },
  { n: 63, es: '2 Juan', en: '2 John', osis: '2John', usfm: '2JN', aliases: ['2jn', '2jo', '2jhn', '2john'] },
  { n: 64, es: '3 Juan', en: '3 John', osis: '3John', usfm: '3JN', aliases: ['3jn', '3jo', '3jhn', '3john'] },
  { n: 65, es: 'Judas', en: 'Jude', osis: 'Jude', usfm: 'JUD', aliases: ['jud', 'jude'] },
  { n: 66, es: 'Apocalipsis', en: 'Revelation', osis: 'Rev', usfm: 'REV', aliases: ['ap', 'apoc', 'rev', 'revelacion'] }
]

export const BOOK_BY_N = new Map<number, BookDef>(BOOKS.map((b) => [b.n, b]))

/** Quita acentos, mayúsculas y todo lo que no sea letra o número. */
export function normalizeKey(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

/** Convierte prefijos ordinales ("I Juan", "Primera de Juan", "1ra Juan") a dígito. */
function normalizeOrdinals(raw: string): string {
  let s = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
  s = s.replace(/^(primera|primer|1ra|1era|1a)\s*(de\s+)?(?=[a-z])/, '1 ')
  s = s.replace(/^(segunda|segundo|2da|2a)\s*(de\s+)?(?=[a-z])/, '2 ')
  s = s.replace(/^(tercera|tercer|3ra|3era|3a)\s*(de\s+)?(?=[a-z])/, '3 ')
  s = s.replace(/^iii\s+(?=[a-z])/, '3 ').replace(/^ii\s+(?=[a-z])/, '2 ').replace(/^i\s+(?=[a-z])/, '1 ')
  return s
}

let aliasMap: Map<string, number> | null = null
function getAliasMap(): Map<string, number> {
  if (aliasMap) return aliasMap
  const m = new Map<string, number>()
  const add = (key: string, n: number): void => {
    if (key && !m.has(key)) m.set(key, n)
  }
  for (const b of BOOKS) {
    add(normalizeKey(b.es), b.n)
    add(normalizeKey(b.en), b.n)
    add(normalizeKey(b.osis), b.n)
    add(normalizeKey(b.usfm), b.n)
    for (const a of b.aliases) add(normalizeKey(a), b.n)
  }
  aliasMap = m
  return m
}

/** Resuelve un nombre/abreviatura de libro al número canónico (1-66) o null. */
export function findBook(raw: string): number | null {
  const key = normalizeKey(normalizeOrdinals(raw))
  if (!key) return null
  const map = getAliasMap()
  const exact = map.get(key)
  if (exact) return exact
  if (key.length < 2) return null
  const found = new Set<number>()
  for (const [alias, n] of map) if (alias.startsWith(key)) found.add(n)
  return found.size === 1 ? [...found][0] : null
}

export function bookNameEs(n: number): string {
  return BOOK_BY_N.get(n)?.es ?? `Libro ${n}`
}

export interface BookDivision {
  id: string
  name: string
  testament: 'AT' | 'NT'
  color: string
  from: number
  to: number
}

/** Clasificación tradicional por colores (estilo Holyrics). */
export const BOOK_DIVISIONS: BookDivision[] = [
  { id: 'pentateuco', name: 'Pentateuco', testament: 'AT', color: '#d97706', from: 1, to: 5 },
  { id: 'historicos', name: 'Históricos', testament: 'AT', color: '#ea580c', from: 6, to: 17 },
  { id: 'poeticos', name: 'Poéticos', testament: 'AT', color: '#0d9488', from: 18, to: 22 },
  { id: 'profetas-may', name: 'Profetas Mayores', testament: 'AT', color: '#7c3aed', from: 23, to: 27 },
  { id: 'profetas-men', name: 'Profetas Menores', testament: 'AT', color: '#4f46e5', from: 28, to: 39 },
  { id: 'evangelios', name: 'Evangelios', testament: 'NT', color: '#2563eb', from: 40, to: 43 },
  { id: 'hechos', name: 'Hechos', testament: 'NT', color: '#0891b2', from: 44, to: 44 },
  { id: 'paulinas', name: 'Epístolas Paulinas', testament: 'NT', color: '#e11d48', from: 45, to: 57 },
  { id: 'generales', name: 'Epístolas Generales', testament: 'NT', color: '#db2777', from: 58, to: 65 },
  { id: 'apocalipsis', name: 'Profético', testament: 'NT', color: '#dc2626', from: 66, to: 66 }
]

export function bookDivision(n: number): BookDivision {
  return BOOK_DIVISIONS.find((d) => n >= d.from && n <= d.to) ?? BOOK_DIVISIONS[0]
}
