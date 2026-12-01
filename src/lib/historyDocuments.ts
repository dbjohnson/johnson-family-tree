export interface HistoryDocumentItem {
  /** Media path relative to ./media/ (served via formatMediaUrl in dev, static R2, and Worker modes) */
  file: string;
  /** Underlying archive mediaId for click-to-inspect in the interactive reader */
  mediaId: string;
  /** Short sub-label shown above or below the image when paired/stacked */
  label: string;
  /** Descriptive alt text for screen readers */
  alt: string;
  /** Preferred print/reader display width hint */
  layout?: 'wide' | 'medium' | 'portrait';
}

export interface HistoryDocumentPlateSpec {
  id: string;
  /** Top archival header tag */
  tag: string;
  /** Plate title shown in caption */
  title: string;
  /** Historical context caption */
  caption: string;
  /** Ancestor person IDs used to compute live grandparental line chips */
  subjectPersonIds: string[];
  /** At least one of these person or media IDs must appear in the history text for this plate to show */
  requiredAnyIds: string[];
  /** One or two document scans in this plate */
  items: HistoryDocumentItem[];
  /** Multi-image arrangement */
  multiLayout?: 'stack' | 'pair';
}

export const HISTORY_DOCUMENT_PLATES: Record<string, HistoryDocumentPlateSpec> = {
  brashear_bible: {
    id: 'brashear_bible',
    tag: 'FAMILY HEIRLOOM · HANDWRITTEN RECORD',
    title: 'The Brashear Family Bible',
    caption:
      'Handwritten Brashear family record preserving eighteenth- and early nineteenth-century births across Maryland, North Carolina, and Tennessee.',
    subjectPersonIds: ['I436', 'I118'],
    requiredAnyIds: ['I436', 'I118', 'M96'],
    items: [
      {
        file: './media/history-docs/brashear_bible.jpg',
        mediaId: 'M96',
        label: 'Brashear Family Bible birth register',
        alt: 'Handwritten page from the Brashear Family Bible recording births from 1762 to 1807',
        layout: 'portrait',
      },
    ],
  },

  rev_pension_1831: {
    id: 'rev_pension_1831',
    tag: 'PRIMARY SOURCE · 1831 NORTH CAROLINA PENSION ROLL',
    title: 'Edmond Hays and Anthony Rains (Randolph County, Page 453)',
    caption:
      'Listed six lines apart on the 1831 North Carolina Revolutionary Pension Roll: Edmond Hays (South Carolina Militia, $75.00) and Anthony Rains (North Carolina Continental Line, $79.98).',
    subjectPersonIds: ['I195', 'I197'],
    requiredAnyIds: ['I195', 'I197', 'M129'],
    items: [
      {
        file: './media/history-docs/rev_pension_1831.jpg',
        mediaId: 'M129',
        label: '1831 North Carolina Revolutionary Pension Roll',
        alt: '1831 North Carolina Revolutionary Pension Roll highlighting Edmond Hays and Anthony Rains under Randolph County',
        layout: 'wide',
      },
    ],
  },

  widow_pension_jackson: {
    id: 'widow_pension_jackson',
    tag: 'PRIMARY SOURCE · FEDERAL PENSION AGENCY LEDGER',
    title: 'Nancy Graham Rains · Jackson, Tennessee',
    caption:
      "Federal pension agency ledger at Jackson, Tennessee logging Nancy Rains's $19.33 half-yearly Revolutionary War widow's pension through September 1848.",
    subjectPersonIds: ['I196', 'I195'],
    requiredAnyIds: ['I196', 'M127'],
    items: [
      {
        file: './media/history-docs/widow_pension_jackson.jpg',
        mediaId: 'M127',
        label: 'Jackson, Tennessee Pension Agency Ledger',
        alt: 'Federal pension agency ledger at Jackson, Tennessee highlighting Nancy Rains, widow of Anthony Rains',
        layout: 'wide',
      },
    ],
  },

  roane_brashear_graves: {
    id: 'roane_brashear_graves',
    tag: 'EAST TENNESSEE · AUGUST 11, 1794',
    title: 'Brashear Cemetery and Robert Samuel Brashear Headstone (Roane County)',
    caption:
      'Sugar Grove Valley cemetery along Poplar Creek and the Clinch River, where Robert Samuel Brashear (born May 20, 1731) and his family became the first documented white settlers of Roane County.',
    subjectPersonIds: ['I118'],
    requiredAnyIds: ['I118', 'M219', 'M221'],
    multiLayout: 'pair',
    items: [
      {
        file: './media/history-docs/roane_cemetery.jpg',
        mediaId: 'M219',
        label: 'Brashear Cemetery, Roane County',
        alt: 'Brashear family cemetery in Sugar Grove Valley, Roane County, Tennessee',
      },
      {
        file: './media/history-docs/roane_headstone.jpg',
        mediaId: 'M221',
        label: 'Robert S. Brashears Headstone (Born May 20, 1731)',
        alt: 'Hand-carved headstone of Robert S. Brashears in Roane County, Tennessee reading Born May 20, 1731',
      },
    ],
  },

  wilson_tax_1807: {
    id: 'wilson_tax_1807',
    tag: 'PRIMARY SOURCE · 1807 WILSON COUNTY TAX LIST',
    title: 'Jesse Hodges Sr. (160 Acres) and Josiah Hodges (120 Acres)',
    caption:
      "Capt. John Moore's Militia District tax roll on Smith's Fork in Middle Tennessee, recording Jesse Hodges Sr. and son Josiah en route from Virginia to McNairy County.",
    subjectPersonIds: ['I244', 'I243'],
    requiredAnyIds: ['I244', 'I243', 'M151'],
    items: [
      {
        file: './media/history-docs/wilson_tax_1807.jpg',
        mediaId: 'M151',
        label: '1807 Wilson County Tax List',
        alt: "1807 Wilson County, Tennessee tax list highlighting Jesse Hodges Sr. with 160 acres and Josiah Hodges with 120 acres on Smith's Fork",
        layout: 'portrait',
      },
    ],
  },

  slavery_schedules: {
    id: 'slavery_schedules',
    tag: 'PRIMARY SOURCES · 1850 & 1860 U.S. FEDERAL SLAVE SCHEDULES',
    title: 'Samuel Brasher Household · Decatur County, Tennessee',
    caption:
      'Original handwritten NARA microfilm schedules (M432 Roll 902, p. 2 and M653 Roll 1281, pp. 141 to 142) documenting 5 enslaved people in 1850 and 8 enslaved people in 1 slave house in 1860, establishing contemporary primary counts alongside later family lore.',
    subjectPersonIds: ['I110'],
    requiredAnyIds: ['I110', 'M91', 'M92'],
    multiLayout: 'stack',
    items: [
      {
        file: './media/history-docs/slave_schedule_1850.jpg',
        mediaId: 'M91',
        label: '1850 Federal Slave Schedule (2nd District, Decatur County, p. 2: 5 enslaved people)',
        alt: 'Original 1850 U.S. Federal Slave Schedule manuscript listing 5 enslaved people under Samuel Brashears in Decatur County, Tennessee',
      },
      {
        file: './media/history-docs/slave_schedule_1860.jpg',
        mediaId: 'M92',
        label: '1860 Federal Slave Schedule (Decatur County, pp. 141 to 142: 8 enslaved people, 1 slave house)',
        alt: 'Original 1860 U.S. Federal Slave Schedule manuscript listing 8 enslaved people and 1 slave house under Saml Brashears in Decatur County, Tennessee',
      },
    ],
  },

  pittsylvania_1782: {
    id: 'pittsylvania_1782',
    tag: 'PRIMARY SOURCE · 1782 PITTSYLVANIA COUNTY, VIRGINIA',
    title: 'Jesse Hodges Household: 5 White, 0 Enslaved',
    caption:
      '1782 Virginia state enumeration recording Jesse Hodges with 5 white residents and 0 enslaved residents directly beside neighbors holding up to 37 enslaved people.',
    subjectPersonIds: ['I244'],
    requiredAnyIds: ['I244', 'M157'],
    items: [
      {
        file: './media/history-docs/pittsylvania_1782.jpg',
        mediaId: 'M157',
        label: '1782 Pittsylvania County Enumeration',
        alt: '1782 Pittsylvania County, Virginia enumeration highlighting Jesse Hodges with 5 white and 0 enslaved residents',
        layout: 'wide',
      },
    ],
  },

  wiley_portrait_headstone: {
    id: 'wiley_portrait_headstone',
    tag: 'PORTRAIT & ANDERSONVILLE NATIONAL CEMETERY · GRAVE 848',
    title: 'Sergeant Wiley Evans (c. 1830 to May 3, 1864)',
    caption:
      'Antique c. 1860s cased portrait of Sergeant Wiley Evans (Company C, 7th Tennessee Volunteer Cavalry, USA) beside his marble headstone at Andersonville National Cemetery, Sumter County, Georgia.',
    subjectPersonIds: ['I87'],
    requiredAnyIds: ['I87', 'M312', 'M313'],
    multiLayout: 'pair',
    items: [
      {
        file: './media/history-docs/wiley_portrait.jpg',
        mediaId: 'M312',
        label: 'Wiley Evans (Antique Portrait, c. 1860-1864)',
        alt: 'Antique cased portrait photograph of Sergeant Wiley Evans, Company C, 7th Tennessee Cavalry',
      },
      {
        file: './media/history-docs/wiley_headstone.jpg',
        mediaId: 'M313',
        label: 'Andersonville National Cemetery Headstone (Grave 848)',
        alt: 'Marble headstone at Andersonville National Cemetery inscribed 848, Wiley Evans, Sgt., Tenn.',
      },
    ],
  },

  wiley_pow_record: {
    id: 'wiley_pow_record',
    tag: 'PRIMARY SOURCE · NARA M395 WAR DEPARTMENT & POW CARDS',
    title: 'Wiley Evans · Co. C, 7th Tennessee Volunteer Cavalry (USA)',
    caption:
      'Original handwritten War Department cards (NARA M395, Roll 65, images 290, 291, and 294) documenting Wiley Evans captured at Union City on March 24, 1864, admitted to Andersonville Hospital and dead of pneumonia on May 3, 1864, buried in Grave 848.',
    subjectPersonIds: ['I87'],
    requiredAnyIds: ['I87', 'M218'],
    items: [
      {
        file: './media/history-docs/wiley_pow_record.jpg',
        mediaId: 'M218',
        label: 'NARA M395 War Department Notations & Andersonville POW Memorandum',
        alt: 'Original handwritten War Department notations and Andersonville Prisoner of War Memorandum for Wiley Evans, Company C, 7th Tennessee Cavalry, Grave 848',
        layout: 'medium',
      },
    ],
  },

  andersonville_register: {
    id: 'andersonville_register',
    tag: 'NATIONAL PARK SERVICE ARCHIVE · CAMP SUMTER, GEORGIA',
    title: 'Andersonville National Cemetery Register (Tennessee Roll, Page 62)',
    caption:
      'Published cemetery register highlighting Grave 848: "848, Evans, W, 7, Co C, died May 3, pneumonia" among Tennessee Union prisoners who died in spring 1864.',
    subjectPersonIds: ['I87'],
    requiredAnyIds: ['I87', 'M208', 'M218'],
    items: [
      {
        file: './media/history-docs/andersonville_register.jpg',
        mediaId: 'M208',
        label: 'Andersonville National Cemetery Register',
        alt: 'Andersonville National Cemetery Register Tennessee list highlighting Grave 848 for W. Evans, 7th Cavalry Company C',
        layout: 'wide',
      },
    ],
  },

  direct_tax_1862: {
    id: 'direct_tax_1862',
    tag: 'PRIMARY SOURCE · 1862 U.S. DIRECT TAX COMMISSION',
    title: 'District 1, Decatur County, Tennessee Wartime Assessment',
    caption:
      'Federal wartime assessment highlighting Absalom Adkisson (200 acres, $500 valuation) and Samuel Brasher Sr. (555 acres, $1,200 valuation, $4.20 tax plus $2.10 penalty).',
    subjectPersonIds: ['I110'],
    requiredAnyIds: ['I110', 'M90'],
    items: [
      {
        file: './media/history-docs/direct_tax_1862.jpg',
        mediaId: 'M90',
        label: '1862 U.S. Direct Tax Assessment List',
        alt: '1862 U.S. Direct Tax Assessment List for District 1, Decatur County, Tennessee highlighting Absalom Adkisson and Samuel Brasher Sr.',
        layout: 'medium',
      },
    ],
  },

  bailey_obits: {
    id: 'bailey_obits',
    tag: 'HENDERSON COUNTY, TENNESSEE · 1918 & 1928',
    title: 'Parthenia Dorothea Stewart and Robert Tillman Bailey Obituaries',
    caption:
      'The Lexington Progress obituaries recording their 62-year marriage near Reagan, their 70 years in the same home, and their non-sectarian "universal faith."',
    subjectPersonIds: ['I130', 'I131'],
    requiredAnyIds: ['I130', 'I131', 'M216'],
    items: [
      {
        file: './media/history-docs/bailey_obits.jpg',
        mediaId: 'M216',
        label: 'The Lexington Progress Obituaries (1918 and 1928)',
        alt: 'The Lexington Progress newspaper obituaries of Parthenia Dorothea Stewart Bailey and Robert Tillman Bailey',
        layout: 'medium',
      },
    ],
  },

  goodwin_census_1920: {
    id: 'goodwin_census_1920',
    tag: 'PRIMARY SOURCE · 1920 U.S. FEDERAL CENSUS',
    title: 'Chester County, Tennessee · Robert T. and Zada Goodwin',
    caption:
      'Civil District 11, Chester County enumeration highlighting Robert T. and Zada Goodwin (with sons Malcolm and Robert L.) just above parents Marcus L. and Mary Goodwin.',
    subjectPersonIds: ['I11', 'I40'],
    requiredAnyIds: ['I11', 'I40', 'M19'],
    items: [
      {
        file: './media/history-docs/goodwin_census_1920.jpg',
        mediaId: 'M19',
        label: '1920 U.S. Census, Chester County, Tennessee',
        alt: '1920 U.S. Federal Census for Civil District 11, Chester County, Tennessee highlighting Robert T., Zada, Malcolm, and Robert L. Goodwin',
        layout: 'wide',
      },
    ],
  },

  decatur_album: {
    id: 'decatur_album',
    tag: 'DECATUR COUNTY, TENNESSEE · FAMILY ARCHIVE',
    title: 'Creasy, Johnson, and Evans Album and Postcard Birth Record',
    caption:
      'Preserved West Tennessee photographs of O.C. Johnson and Lucille Evans (1939 to 1940) alongside the handwritten birth and marriage record of Floyd Johnson and Maynard Creasy.',
    subjectPersonIds: ['I4', 'I5', 'I6'],
    requiredAnyIds: ['I4', 'I5', 'I6', 'M213'],
    items: [
      {
        file: './media/history-docs/decatur_album.jpg',
        mediaId: 'M213',
        label: 'Decatur County Family Album and Postcard Record',
        alt: 'Decatur County family album page with photographs of O.C. Johnson and Lucille Evans and handwritten family birth dates on the back of a postcard',
        layout: 'medium',
      },
    ],
  },
};

const HEADING_DOC_RULES: Array<[RegExp, string[]]> = [
  [/french huguenot immigration/i, ['brashear_bible']],
  [/anthony rains and edmond hays|american revolution/i, ['rev_pension_1831', 'widow_pension_jackson']],
  [/first documented white settlers of roane county/i, ['roane_brashear_graves']],
  [/chickasaw cession/i, ['wilson_tax_1807']],
  [/westward migration/i, ['roane_brashear_graves', 'wilson_tax_1807']],
  [/documented slaveholders/i, ['slavery_schedules']],
  [/documented non-slaveholding/i, ['pittsylvania_1782']],
  [/\bslavery:/i, ['slavery_schedules', 'pittsylvania_1782']],
  [/union service and andersonville/i, ['wiley_portrait_headstone', 'wiley_pow_record', 'andersonville_register']],
  [/home front.*direct taxes/i, ['direct_tax_1862']],
  [/the american civil war/i, ['wiley_portrait_headstone', 'wiley_pow_record', 'andersonville_register', 'direct_tax_1862']],
  [/religious traditions/i, ['bailey_obits']],
  [/reconstruction to the modern era|recent generations/i, ['goodwin_census_1920', 'decatur_album']],
];

export function matchHistoryDocumentPlateIds(headingText: string): string[] {
  const clean = headingText.trim();
  const matched: string[] = [];
  for (const [re, ids] of HEADING_DOC_RULES) {
    if (re.test(clean)) {
      for (const id of ids) {
        if (!matched.includes(id)) matched.push(id);
      }
    }
  }
  return matched;
}

export function extractReferencedEntityIds(markdown: string): Set<string> {
  const ids = new Set<string>();
  const re = /\]\((?:person|media):([A-Za-z0-9_-]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(markdown)) !== null) {
    ids.add(match[1]);
  }
  return ids;
}
