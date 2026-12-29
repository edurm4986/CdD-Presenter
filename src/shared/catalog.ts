import type { CatalogEntry } from './types'

const BASE = 'https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json'

const entry = (
  id: string,
  file: string,
  name: string,
  abbreviation: string,
  language: string,
  license = 'Dominio público'
): CatalogEntry => ({
  id,
  name,
  abbreviation,
  language,
  license,
  url: `${BASE}/${file}.json`
})

/**
 * Catálogo de Biblias libres descargables desde la app.
 * Solo incluye traducciones de dominio público o licencia abierta.
 */
export const CATALOG: CatalogEntry[] = [
  entry('spa-rv1909', 'SpaRV', 'Reina-Valera 1909', 'RV1909', 'es'),
  entry('spa-rv1865', 'SpaRV1865', 'Reina-Valera 1865', 'RV1865', 'es'),
  entry('spa-platense', 'SpaPlatense', 'Biblia Platense (Straubinger)', 'PLATENSE', 'es', 'Dominio público'),
  entry('por-blivre', 'PorBLivre', 'Bíblia Livre', 'BLIVRE', 'pt', 'Licencia libre (CC BY)'),
  entry('eng-kjv', 'KJV', 'King James Version', 'KJV', 'en'),
  entry('eng-bsb', 'BSB', 'Berean Standard Bible', 'BSB', 'en'),
  entry('eng-asv', 'ASV', 'American Standard Version (1901)', 'ASV', 'en'),
  entry('eng-ylt', 'YLT', "Young's Literal Translation", 'YLT', 'en'),
  entry('eng-darby', 'Darby', 'Darby Bible', 'DARBY', 'en')
]
