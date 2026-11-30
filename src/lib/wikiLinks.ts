export type WikiTopicKind = 'event' | 'location' | 'figure';

export interface WikiTopicFallback {
  slug: string;
  title: string;
  kind: WikiTopicKind;
  subtitle: string;
  summary: string;
}

export interface WikiSummaryData {
  slug: string;
  title: string;
  kind?: WikiTopicKind;
  description?: string;
  extract: string;
  thumbnailUrl?: string;
  pageUrl: string;
}

export function wikiUrl(slug: string): string {
  return `https://en.wikipedia.org/wiki/${slug}`;
}

export function wikiLink(label: string, slug: string): string {
  return `[${label}](${wikiUrl(slug)})`;
}

export function parseWikipediaSlug(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (!/^(?:[a-z]{2,3}\.)?wikipedia\.org$/i.test(parsed.hostname)) return null;
    if (!parsed.pathname.startsWith('/wiki/')) return null;
    const slug = parsed.pathname.slice('/wiki/'.length).replace(/#.*$/, '');
    return slug || null;
  } catch {
    return null;
  }
}

/**
 * Verified Wikipedia topics for historical events, locations, and historical figures
 * across the family tree. Provides instant 0ms hover summaries before live Wikipedia
 * REST API enrichment adds thumbnails and extended extracts.
 */
export const WIKI_TOPICS: Record<string, WikiTopicFallback> = {
  // Historical events, movements, and institutions
  Pedigree_collapse: {
    slug: 'Pedigree_collapse',
    title: 'Pedigree collapse',
    kind: 'event',
    subtitle: 'Genealogical concept',
    summary:
      'Occurs when reproduction between two individuals who share an ancestor reduces the number of unique ancestors in a family tree compared to the theoretical binary tree.',
  },
  Huguenots: {
    slug: 'Huguenots',
    title: 'Huguenots',
    kind: 'event',
    subtitle: 'French Reformed Protestants',
    summary:
      'French Protestants of the 16th and 17th centuries who faced royal persecution and fled France for England, the Dutch Republic, and North American colonies.',
  },
  Siege_of_La_Rochelle: {
    slug: 'Siege_of_La_Rochelle',
    title: 'Siege of La Rochelle',
    kind: 'event',
    subtitle: '1627 to 1628 · French Wars of Religion',
    summary:
      'A decisive royal siege led by Louis XIII and Cardinal Richelieu against the main Huguenot stronghold on France\'s Atlantic coast, accelerating Protestant emigration.',
  },
  Edict_of_Nantes: {
    slug: 'Edict_of_Nantes',
    title: 'Edict of Nantes',
    kind: 'event',
    subtitle: '1598 (revoked 1685)',
    summary:
      'Royal decree by Henry IV granting French Huguenots civil and religious rights; its erosion and 1685 revocation drove hundreds of thousands of Protestants into exile.',
  },
  Maryland_Toleration_Act: {
    slug: 'Maryland_Toleration_Act',
    title: 'Maryland Toleration Act',
    kind: 'event',
    subtitle: '1649 · Province of Maryland',
    summary:
      'Colonial law guaranteeing religious freedom to Trinitarian Christians in Maryland, attracting Puritans, Quakers, and Reformed dissenters migrating north from Anglican Virginia.',
  },
  Puritans: {
    slug: 'Puritans',
    title: 'Puritans',
    kind: 'event',
    subtitle: '16th to 17th-century English Protestants',
    summary:
      'Reformed English Protestants who sought to purify the Church of England; many settled in Tidewater Virginia before migrating north to Maryland in the 1640s and 1650s.',
  },
  Quakers: {
    slug: 'Quakers',
    title: 'Quakers (Religious Society of Friends)',
    kind: 'event',
    subtitle: 'Protestant dissenting movement',
    summary:
      'Christian dissenting movement founded in 17th-century England emphasizing plain living, pacifism, and religious liberty; early Quaker communities flourished in Maryland, Virginia, and Piedmont North Carolina.',
  },
  Church_of_England: {
    slug: 'Church_of_England',
    title: 'Church of England (Anglican)',
    kind: 'event',
    subtitle: 'Established colonial church of Virginia and Maryland',
    summary:
      'The established church in colonial Virginia and (after 1692) Maryland, whose parishes such as Queen Anne\'s and St. James kept vital birth, marriage, and vestry records.',
  },
  Presbyterianism: {
    slug: 'Presbyterianism',
    title: 'Presbyterianism',
    kind: 'event',
    subtitle: 'Reformed Protestant tradition',
    summary:
      'Reformed Christian tradition rooted in Scotland and Ulster that expanded rapidly along the Great Wagon Road into the Virginia and North Carolina backcountry.',
  },
  Methodism: {
    slug: 'Methodism',
    title: 'Methodism',
    kind: 'event',
    subtitle: 'Evangelical Protestant movement',
    summary:
      'Revival movement founded by John Wesley that spread rapidly across the American frontier through itinerant circuit riders and rural camp-meeting congregations.',
  },
  Great_Wagon_Road: {
    slug: 'Great_Wagon_Road',
    title: 'Great Wagon Road',
    kind: 'event',
    subtitle: '18th-century migration corridor',
    summary:
      'The primary colonial overland route carrying settlers southwest from Pennsylvania and Maryland through Virginia\'s Piedmont and Shenandoah Valley into the Carolina backcountry.',
  },
  Regulator_Movement_in_North_Carolina: {
    slug: 'Regulator_Movement_in_North_Carolina',
    title: 'War of the Regulation',
    kind: 'event',
    subtitle: '1765 to 1771 · North Carolina Piedmont',
    summary:
      'An uprising of backcountry North Carolina farmers in Orange, Guilford, and Rowan counties protesting corrupt royal fees and taxes imposed by eastern colonial officials.',
  },
  Battle_of_Alamance: {
    slug: 'Battle_of_Alamance',
    title: 'Battle of Alamance',
    kind: 'event',
    subtitle: 'May 16, 1771 · North Carolina',
    summary:
      'The final battle of the War of the Regulation, in which Royal Governor William Tryon\'s militia defeated backcountry Regulators miles from Buffalo Creek.',
  },
  American_Revolutionary_War: {
    slug: 'American_Revolutionary_War',
    title: 'American Revolutionary War',
    kind: 'event',
    subtitle: '1775 to 1783',
    summary:
      'War of independence fought between Great Britain and the thirteen American colonies, culminating in the Southern Campaign across the Carolinas and Virginia.',
  },
  Southern_theater_of_the_American_Revolutionary_War: {
    slug: 'Southern_theater_of_the_American_Revolutionary_War',
    title: 'Southern Campaign of the American Revolution',
    kind: 'event',
    subtitle: '1778 to 1782 · Carolinas and Virginia',
    summary:
      'Decisive theater of the Revolutionary War where Nathanael Greene\'s Continental and militia forces wore down Lord Cornwallis\'s army across the Carolinas.',
  },
  North_Carolina_Line: {
    slug: 'North_Carolina_Line',
    title: 'North Carolina Continental Line',
    kind: 'event',
    subtitle: 'Continental Army regiments (1775 to 1783)',
    summary:
      'Regular Continental Army infantry regiments raised by North Carolina for national service during the American Revolutionary War.',
  },
  "Battle_of_Ramsour's_Mill": {
    slug: "Battle_of_Ramsour's_Mill",
    title: "Battle of Ramsour's Mill",
    kind: 'event',
    subtitle: 'June 20, 1780 · North Carolina',
    summary:
      'Revolutionary War clash between Patriot and Loyalist militias in the North Carolina backcountry that disrupted British recruitment ahead of the 1781 campaign.',
  },
  Battle_of_Guilford_Court_House: {
    slug: 'Battle_of_Guilford_Court_House',
    title: 'Battle of Guilford Court House',
    kind: 'event',
    subtitle: 'March 15, 1781 · Greensboro, North Carolina',
    summary:
      'Pivotal Southern Campaign battle where Maj. Gen. Nathanael Greene\'s American force inflicted heavy casualties on Lord Cornwallis\'s British army, setting up the road to Yorktown.',
  },
  Siege_of_Yorktown: {
    slug: 'Siege_of_Yorktown',
    title: 'Siege of Yorktown',
    kind: 'event',
    subtitle: 'September to October 1781 · Virginia',
    summary:
      'Decisive Franco-American siege forcing Lord Cornwallis\'s surrender in Virginia and effectively ending major land operations of the American Revolutionary War.',
  },
  Fort_Southwest_Point: {
    slug: 'Fort_Southwest_Point',
    title: 'Fort Southwest Point',
    kind: 'location',
    subtitle: '1792 to 1807 · Kingston, Tennessee',
    summary:
      'Federal frontier garrison at the confluence of the Clinch and Tennessee Rivers guarding the boundary between American settlements and the Cherokee Nation.',
  },
  'Treaty_of_Tellico_(1805)': {
    slug: 'Treaty_of_Tellico_(1805)',
    title: 'Treaties of Tellico (1805 to 1806)',
    kind: 'event',
    subtitle: 'U.S. and Cherokee Nation treaties',
    summary:
      'Treaties signed at Tellico Blockhouse extinguishing Cherokee land claims across central East Tennessee and the Cumberland Plateau.',
  },
  Cherokee: {
    slug: 'Cherokee',
    title: 'Cherokee Nation',
    kind: 'location',
    subtitle: 'Indigenous people of the Southeastern Woodlands',
    summary:
      'Iroquoian-speaking nation whose ancestral homeland spanned East Tennessee, western North Carolina, northern Georgia, and upstate South Carolina.',
  },
  War_of_1812: {
    slug: 'War_of_1812',
    title: 'War of 1812',
    kind: 'event',
    subtitle: '1812 to 1815',
    summary:
      'Conflict between the United States and Britain alongside allied Native nations; massive volunteer enlistments earned Tennessee its nickname "The Volunteer State."',
  },
  Creek_War: {
    slug: 'Creek_War',
    title: 'Creek War',
    kind: 'event',
    subtitle: '1813 to 1814 · Southeast U.S.',
    summary:
      'Regional conflict embedded within the War of 1812 between U.S. forces (chiefly Tennessee militia under Andrew Jackson) and the Red Stick faction of the Creek Nation.',
  },
  'Battle_of_Horseshoe_Bend_(1814)': {
    slug: 'Battle_of_Horseshoe_Bend_(1814)',
    title: 'Battle of Horseshoe Bend',
    kind: 'event',
    subtitle: 'March 27, 1814 · Tallapoosa River, Alabama',
    summary:
      'Decisive victory by Maj. Gen. Andrew Jackson\'s Tennessee Volunteers and allied Cherokee and Lower Creek forces over the Red Stick Creeks.',
  },
  Jackson_Purchase: {
    slug: 'Jackson_Purchase',
    title: 'Chickasaw Cession (Jackson Purchase)',
    kind: 'event',
    subtitle: 'Treaty of Tuscaloosa · October 19, 1818',
    summary:
      'Treaty negotiated by Andrew Jackson and Isaac Shelby transferring all Chickasaw lands between the Tennessee and Mississippi Rivers, opening West Tennessee to American settlement.',
  },
  Chickasaw: {
    slug: 'Chickasaw',
    title: 'Chickasaw Nation',
    kind: 'location',
    subtitle: 'Indigenous people of the Southeastern Woodlands',
    summary:
      'Sovereign Muskogean-speaking nation whose ancestral homeland encompassed northern Mississippi, northwestern Alabama, and West Tennessee until the 1818 cession and 1830s removal.',
  },
  American_Civil_War: {
    slug: 'American_Civil_War',
    title: 'American Civil War',
    kind: 'event',
    subtitle: '1861 to 1865',
    summary:
      'Civil war between the Union and the Confederate States of America; Tennessee was the last state to secede and furnished tens of thousands of soldiers to both sides.',
  },
  Tennessee_in_the_American_Civil_War: {
    slug: 'Tennessee_in_the_American_Civil_War',
    title: 'Tennessee in the American Civil War',
    kind: 'event',
    subtitle: '1861 to 1865 · Divided borderland',
    summary:
      'Tennessee saw more battles than any state except Virginia and held deep Unionist enclaves in East Tennessee and along the Tennessee River in West Tennessee.',
  },
  Southern_Unionist: {
    slug: 'Southern_Unionist',
    title: 'Southern Unionists',
    kind: 'event',
    subtitle: '1861 to 1865 · Pro-Union Southerners',
    summary:
      'Residents of the Confederate states who opposed secession and remained loyal to the United States, with roughly 100,000 white Southerners enlisting in Union regiments.',
  },
  '6th_Tennessee_Cavalry_Regiment_(Union)': {
    slug: '6th_Tennessee_Cavalry_Regiment_(Union)',
    title: '6th Tennessee Cavalry Regiment (Union)',
    kind: 'event',
    subtitle: '1862 to 1865 · U.S. Army',
    summary:
      'Union cavalry regiment recruited from West Tennessee Unionists (including Company C, in which Thomas R. Holley served from 1862 until his death in 1864).',
  },
  '7th_Tennessee_Cavalry_Regiment_(Union)': {
    slug: '7th_Tennessee_Cavalry_Regiment_(Union)',
    title: '7th Tennessee Cavalry Regiment (Union)',
    kind: 'event',
    subtitle: '1862 to 1865 · U.S. Army',
    summary:
      'Union cavalry regiment recruited from West Tennessee Unionists under Col. Isaac R. Hawkins; captured at Union City on March 24, 1864 and sent to Andersonville Prison.',
  },
  Andersonville_Prison: {
    slug: 'Andersonville_Prison',
    title: 'Andersonville Prison (Camp Sumter)',
    kind: 'event',
    subtitle: '1864 to 1865 · Sumter County, Georgia',
    summary:
      'The deadliest Confederate prisoner-of-war camp of the Civil War; nearly 13,000 of the 45,000 Union prisoners confined there died of disease, exposure, and malnutrition.',
  },
  Andersonville_National_Historic_Site: {
    slug: 'Andersonville_National_Historic_Site',
    title: 'Andersonville National Cemetery',
    kind: 'location',
    subtitle: 'Andersonville, Georgia',
    summary:
      'National cemetery established at the site of Camp Sumter Prison containing the graves of nearly 13,000 Union prisoners of war.',
  },
  Quaker_gun: {
    slug: 'Quaker_gun',
    title: 'Quaker gun',
    kind: 'event',
    subtitle: 'Military deception tactic',
    summary:
      'A wooden log painted or mounted on wagon wheels to imitate artillery; Confederate Col. William L. Duckworth used one to bluff the Union surrender at Union City in March 1864.',
  },
  Battle_of_Shiloh: {
    slug: 'Battle_of_Shiloh',
    title: 'Battle of Shiloh',
    kind: 'event',
    subtitle: 'April 6 to 7, 1862 · Hardin County, Tennessee',
    summary:
      'Major Western Theater Civil War battle fought along the Tennessee River just south of McNairy and Decatur Counties, leaving more than 23,000 combined casualties.',
  },
  "Battle_of_Parker's_Cross_Roads": {
    slug: "Battle_of_Parker's_Cross_Roads",
    title: "Battle of Parker's Cross Roads",
    kind: 'event',
    subtitle: 'December 31, 1862 · Henderson County, Tennessee',
    summary:
      'Cavalry engagement fought inside Henderson County where Confederate Brig. Gen. Nathan Bedford Forrest ordered "Charge \'em both ways" to escape between two Union brigades.',
  },
  Reconstruction_era: {
    slug: 'Reconstruction_era',
    title: 'Reconstruction era',
    kind: 'event',
    subtitle: '1865 to 1877 · Post-Civil War U.S.',
    summary:
      'Period following the American Civil War focused on reintegrating former Confederate states and establishing civil rights and citizenship for formerly enslaved Americans.',
  },
  Buffalo_Presbyterian_Church_and_Cemetery: {
    slug: 'Buffalo_Presbyterian_Church_and_Cemetery',
    title: 'Buffalo Presbyterian Church',
    kind: 'location',
    subtitle: 'Founded 1756 · Greensboro, North Carolina',
    summary:
      'Historic Piedmont congregation founded by Nottingham Colony settlers along Buffalo Creek; central church community for the colonial Brashears and Nicks families.',
  },
  Primitive_Baptists: {
    slug: 'Primitive_Baptists',
    title: 'Primitive Baptists',
    kind: 'event',
    subtitle: '19th-century Baptist movement',
    summary:
      'Conservative Baptist congregations that separated from missionary boards and Sunday schools in the 1830s and 1840s, emphasizing strict local church autonomy.',
  },
  World_War_I: {
    slug: 'World_War_I',
    title: 'World War I',
    kind: 'event',
    subtitle: '1914 to 1918 (U.S. entry April 1917)',
    summary:
      'Global conflict during which the United States enacted the Selective Service Act of 1917, registering roughly 24 million American men for the draft.',
  },
  Selective_Service_Act_of_1917: {
    slug: 'Selective_Service_Act_of_1917',
    title: 'Selective Service Act of 1917',
    kind: 'event',
    subtitle: 'May 18, 1917 · World War I draft',
    summary:
      'Federal law authorizing national conscription during World War I, producing three nationwide draft registrations across 1917 and 1918.',
  },
  '7th_Tennessee_Cavalry_Regiment_(Confederate)': {
    slug: '7th_Tennessee_Cavalry_Regiment_(Confederate)',
    title: '7th Tennessee Cavalry Regiment (Confederate)',
    kind: 'event',
    subtitle: '1862 to 1865 · Confederate States Army',
    summary:
      'Confederate cavalry regiment under Col. William L. Duckworth that served in Nathan Bedford Forrest\'s corps and forced the March 24, 1864 surrender at Union City.',
  },
  Army_of_Mississippi: {
    slug: 'Army_of_Mississippi',
    title: 'Army of the Mississippi',
    kind: 'event',
    subtitle: '1862 · Confederate Western Theater army',
    summary:
      'Principal Confederate field army organized at Corinth, Mississippi, under Gen. Albert Sidney Johnston before the Battle of Shiloh.',
  },
  Province_of_Maryland: {
    slug: 'Province_of_Maryland',
    title: 'Province of Maryland',
    kind: 'location',
    subtitle: '1632 to 1776 · English proprietary colony',
    summary:
      'English colony founded by the Calvert family (Lords Baltimore) along the Chesapeake Bay as a refuge for Catholics and dissenting Protestants.',
  },
  Maryland_State_Archives: {
    slug: 'Maryland_State_Archives',
    title: 'Maryland State Archives',
    kind: 'location',
    subtitle: 'Annapolis, Maryland',
    summary:
      'Central historical repository preserving the *Archives of Maryland* (including the 1662 denization of Benois Brasseuir), Prerogative Court wills, and colonial parish registers.',
  },
  National_Park_Service: {
    slug: 'National_Park_Service',
    title: 'National Park Service',
    kind: 'location',
    subtitle: 'U.S. Department of the Interior',
    summary:
      'Federal agency administering historic battlefields and national cemeteries including Andersonville National Historic Site, Shiloh, and Guilford Courthouse.',
  },
  National_Archives_and_Records_Administration: {
    slug: 'National_Archives_and_Records_Administration',
    title: 'National Archives (NARA)',
    kind: 'location',
    subtitle: 'Washington, D.C.',
    summary:
      'Independent federal agency holding U.S. census schedules, Revolutionary War pension files, War of 1812 bounty land records, and Civil War military service records.',
  },
  Daughters_of_the_American_Revolution: {
    slug: 'Daughters_of_the_American_Revolution',
    title: 'Daughters of the American Revolution (DAR)',
    kind: 'event',
    subtitle: 'Founded 1890 · Genealogical & historical society',
    summary:
      'Lineage society maintaining the DAR Patriot Index verifying Revolutionary War service such as Jesse Hodges (Ancestor #A056171).',
  },
  Jacksonian_democracy: {
    slug: 'Jacksonian_democracy',
    title: 'Jacksonian democracy',
    kind: 'event',
    subtitle: '1828 to 1854 · American political movement',
    summary:
      'Populist political movement led by Andrew Jackson and Martin Van Buren championing white manhood suffrage, frontier expansion, and opposition to the national bank.',
  },
  'Whig_Party_(United_States)': {
    slug: 'Whig_Party_(United_States)',
    title: 'Whig Party (United States)',
    kind: 'event',
    subtitle: '1833 to 1854 · Major U.S. political party',
    summary:
      'Opposition party to Jacksonian Democrats that enjoyed strong support across East and West Tennessee, nominating Tennessee Senator Hugh Lawson White in 1836.',
  },
  'Republican_Party_(United_States)': {
    slug: 'Republican_Party_(United_States)',
    title: 'Republican Party (United States)',
    kind: 'event',
    subtitle: 'Founded 1854',
    summary:
      'Party of Abraham Lincoln and Ulysses S. Grant that won enduring loyalty in Tennessee\'s 1861 Unionist counties well into the 20th century.',
  },
  Bushwhacker: {
    slug: 'Bushwhacker',
    title: 'Bushwhackers',
    kind: 'event',
    subtitle: 'Civil War irregular guerrilla warfare',
    summary:
      'Irregular partisan bands and deserters who raided farms, ambushed civilians, and carried out retaliatory violence across divided borderland counties during the Civil War.',
  },
  'Bounty-land_warrant': {
    slug: 'Bounty-land_warrant',
    title: 'Bounty-land warrant',
    kind: 'event',
    subtitle: '1776 to 1855 · U.S. military land grants',
    summary:
      'Federal land grants awarded to veterans and widows of the Revolutionary War and War of 1812 under congressional acts including the Act of September 28, 1850.',
  },
  Reformed_Christianity: {
    slug: 'Reformed_Christianity',
    title: 'Reformed Protestantism',
    kind: 'event',
    subtitle: 'Calvinist Protestant tradition',
    summary:
      'Major branch of Protestantism encompassing French Huguenots, Dutch Reformed churches, and Scottish/American Presbyterians.',
  },
  'Edward_Stevens_(general)': {
    slug: 'Edward_Stevens_(general)',
    title: 'Brig. Gen. Edward Stevens',
    kind: 'figure',
    subtitle: 'Virginia Militia general (1745 to 1820)',
    summary:
      'Virginia commander whose militia brigade fought at Camden and held the second American line at the Battle of Guilford Court House under Nathanael Greene.',
  },
  John_Coffee: {
    slug: 'John_Coffee',
    title: 'Brig. Gen. John Coffee',
    kind: 'figure',
    subtitle: 'Tennessee militia general (1772 to 1836)',
    summary:
      'Cavalry and mounted-gunmen commander under Andrew Jackson during the Creek War (Battle of Horseshoe Bend) and the Battle of New Orleans.',
  },
  Isaac_Roberts_Hawkins: {
    slug: 'Isaac_Roberts_Hawkins',
    title: 'Col. Isaac Roberts Hawkins',
    kind: 'figure',
    subtitle: 'Union cavalry colonel & U.S. Congressman (1818 to 1880)',
    summary:
      'West Tennessee Unionist lawyer who raised and commanded the 7th Tennessee Cavalry (USA), surrendered at Union City in March 1864, and later served three terms in Congress.',
  },
  'St._Barnabas_Church_(Upper_Marlboro,_Maryland)': {
    slug: 'St._Barnabas_Church_(Upper_Marlboro,_Maryland)',
    title: "St. Barnabas' Church (Queen Anne's Parish)",
    kind: 'location',
    subtitle: 'Leeland, Prince George\'s County, Maryland',
    summary:
      'Historic Anglican parish church established in 1704 in Prince George\'s County where Samuel Brashear Sr. and Ann Jones recorded their children\'s births.',
  },
  "St._James'_Parish_(Lothian,_Maryland)": {
    slug: "St._James'_Parish_(Lothian,_Maryland)",
    title: "St. James' Parish (Old Herring Creek)",
    kind: 'location',
    subtitle: 'Lothian, Anne Arundel County, Maryland',
    summary:
      'One of Maryland\'s original 1692 Anglican parishes, where Philip Dowell and Mary Tydings married on June 11, 1702.',
  },
  Troublesome_Creek_Ironworks: {
    slug: 'Troublesome_Creek_Ironworks',
    title: 'Troublesome Creek Ironworks',
    kind: 'location',
    subtitle: 'Rockingham County, North Carolina',
    summary:
      'Colonial ironworks (Speedwell Furnace) along Troublesome Creek that served as Gen. Nathanael Greene\'s staging camp and rally point after the Battle of Guilford Court House.',
  },
  'Goose_Creek_(Roanoke_River_tributary)': {
    slug: 'Goose_Creek_(Roanoke_River_tributary)',
    title: 'Goose Creek (Bedford County, Virginia)',
    kind: 'location',
    subtitle: 'Bedford County, Virginia',
    summary:
      'Tributary of the Roanoke River in Bedford County where the Creasy and Dowdy families lived before migrating by covered wagon to Decatur County around 1830.',
  },
  'Halifax,_Virginia': {
    slug: 'Halifax,_Virginia',
    title: 'Halifax Court House, Virginia',
    kind: 'location',
    subtitle: 'County seat of Halifax County, Virginia',
    summary:
      'Historic courthouse village along the Banister River where Virginia militia units including Jesse Hodges\'s company assembled in 1780 to join Nathanael Greene.',
  },
  'Bath_Springs,_Tennessee': {
    slug: 'Bath_Springs,_Tennessee',
    title: 'Bath Springs, Tennessee',
    kind: 'location',
    subtitle: 'Decatur County, Tennessee',
    summary:
      'Rural community southwest of Decaturville along the Tennessee River where Isaac Brashear and Samuel Brasher took up land after the 1818 Chickasaw Cession.',
  },
  'Reagan,_Henderson_County,_Tennessee': {
    slug: 'Reagan,_Henderson_County,_Tennessee',
    title: 'Reagan, Henderson County, Tennessee',
    kind: 'location',
    subtitle: 'Henderson County, Tennessee',
    summary:
      'Rural Henderson County community near where 15-year-old John Bailey lived among the Chickasaws in 1817 before returning to settle permanently.',
  },
  'Decaturville,_Tennessee': {
    slug: 'Decaturville,_Tennessee',
    title: 'Decaturville, Tennessee',
    kind: 'location',
    subtitle: 'County seat of Decatur County',
    summary:
      'Established as the seat of Decatur County in 1846 with Judge Samuel Brasher among the founding commissioners.',
  },
  'Sweet_Lips,_Tennessee': {
    slug: 'Sweet_Lips,_Tennessee',
    title: 'Sweet Lips, Tennessee',
    kind: 'location',
    subtitle: 'Chester County, Tennessee',
    summary:
      'Rural Chester County community and cemetery where generations of the Smith, Bishop, Young, Moss, and Bailey families are buried.',
  },
  'Enville,_Tennessee': {
    slug: 'Enville,_Tennessee',
    title: 'Enville, Tennessee',
    kind: 'location',
    subtitle: 'Chester and McNairy Counties, Tennessee',
    summary:
      'Small town straddling the Chester and McNairy County line, longtime home of the Goodwin and Smith families.',
  },
  'Madison_County,_Tennessee': {
    slug: 'Madison_County,_Tennessee',
    title: 'Madison County, Tennessee',
    kind: 'location',
    subtitle: 'West Tennessee · Established 1821',
    summary:
      'West Tennessee county centered on Jackson; parts of southeastern Madison County were transferred into Chester County in 1879 to 1882.',
  },
  'Hardeman_County,_Tennessee': {
    slug: 'Hardeman_County,_Tennessee',
    title: 'Hardeman County, Tennessee',
    kind: 'location',
    subtitle: 'West Tennessee · Established 1823',
    summary:
      'Southwestern Tennessee county bordering Mississippi; its northeastern edge contributed territory to Chester County in 1879 to 1882.',
  },
  Tidewater_region_of_Virginia: {
    slug: 'Tidewater_region_of_Virginia',
    title: 'Tidewater Virginia',
    kind: 'location',
    subtitle: 'Coastal plain of eastern Virginia',
    summary:
      'Lowland tobacco-planting region of colonial Virginia east of the Fall Line encompassing Nansemond and Caroline Counties.',
  },
  France: {
    slug: 'France',
    title: 'France',
    kind: 'location',
    subtitle: 'Western Europe',
    summary:
      'Homeland of French Huguenot immigrant Benois Brasseuir (born about 1620) before his migration to Virginia and Maryland.',
  },
  England: {
    slug: 'England',
    title: 'England',
    kind: 'location',
    subtitle: 'Great Britain',
    summary:
      'Waystation for Huguenot refugees and origin of many colonial settlers of Maryland, Virginia, and the Carolinas.',
  },
  Maryland: {
    slug: 'Maryland',
    title: 'Maryland',
    kind: 'location',
    subtitle: 'Mid-Atlantic U.S. state (founded 1634)',
    summary:
      'Chesapeake colony settled by the Brashear, Jones, Dowell, and Tydings ancestors from the 1650s through the 1740s.',
  },
  Virginia: {
    slug: 'Virginia',
    title: 'Virginia',
    kind: 'location',
    subtitle: 'Southern U.S. state (founded 1607)',
    summary:
      'Colonial Tidewater and Piedmont home of the Brashear, Creasy, Dowdy, Hodges, Collins, Moss, Puckett, Rains, Adkisson, and Bishop lines.',
  },
  North_Carolina: {
    slug: 'North_Carolina',
    title: 'North Carolina',
    kind: 'location',
    subtitle: 'Southeastern U.S. state',
    summary:
      'Piedmont and Coastal Plain home of the Brashears, Nicks, Hays, Rains, Graham, Evans, Austin, Stewart, and Sewell families prior to West Tennessee settlement.',
  },
  South_Carolina: {
    slug: 'South_Carolina',
    title: 'South Carolina',
    kind: 'location',
    subtitle: 'Southeastern U.S. state',
    summary:
      'Home of the Old Ninety-Six District where Edmond Hays served in the Revolutionary militia, Robert Samuel Brashear patented land, and John Bailey was born in 1800.',
  },
  Tennessee: {
    slug: 'Tennessee',
    title: 'Tennessee',
    kind: 'location',
    subtitle: 'Admitted to the Union June 1, 1796',
    summary:
      'Known as the Volunteer State; home to generations of the family from Roane County (1794) and Wilson County (1797) to West Tennessee after 1818.',
  },
  Kentucky: {
    slug: 'Kentucky',
    title: 'Kentucky',
    kind: 'location',
    subtitle: 'Admitted to the Union June 1, 1792',
    summary:
      'Birthplace of Jemima W. Burns (1799) and Belinda Ivy (about 1812), and staging region along the frontier migration routes into West Tennessee.',
  },
  Alabama: {
    slug: 'Alabama',
    title: 'Alabama',
    kind: 'location',
    subtitle: 'Southeastern U.S. state',
    summary:
      'Birthplace of Matilda J. Dancer (1829) and theater of the 1813 to 1814 Creek War campaign culminating at Horseshoe Bend.',
  },
  'Georgia_(U.S._state)': {
    slug: 'Georgia_(U.S._state)',
    title: 'Georgia',
    kind: 'location',
    subtitle: 'Southeastern U.S. state',
    summary:
      'Site of Andersonville Prison (Camp Sumter) in Sumter County, where Union cavalryman Wiley Evans died on May 3, 1864.',
  },
  Mississippi: {
    slug: 'Mississippi',
    title: 'Mississippi',
    kind: 'location',
    subtitle: 'Southern U.S. state',
    summary:
      'Border state directly south of McNairy County, Tennessee; home to Corinth, where Joseph G. Moss died in March 1862 before Shiloh.',
  },
  Illinois: {
    slug: 'Illinois',
    title: 'Illinois',
    kind: 'location',
    subtitle: 'Midwestern U.S. state',
    summary:
      'Home to Champaign County, where David Bryan Johnson was born on March 15, 1974.',
  },

  // Historical figures
  Louis_XIII: {
    slug: 'Louis_XIII',
    title: 'Louis XIII of France',
    kind: 'figure',
    subtitle: 'King of France (1610 to 1643)',
    summary:
      'Monarch of France who, with his chief minister Cardinal Richelieu, crushed the political and military independence of French Huguenots at La Rochelle in 1628.',
  },
  Cardinal_Richelieu: {
    slug: 'Cardinal_Richelieu',
    title: 'Cardinal Richelieu',
    kind: 'figure',
    subtitle: 'Chief Minister of France (1624 to 1642)',
    summary:
      'French statesman and architect of royal absolutism who directed the 1627 to 1628 Siege of La Rochelle to break Huguenot political power.',
  },
  'William_Berkeley_(governor)': {
    slug: 'William_Berkeley_(governor)',
    title: 'Sir William Berkeley',
    kind: 'figure',
    subtitle: 'Colonial Governor of Virginia (1642 to 1652, 1660 to 1677)',
    summary:
      'Royalist governor of Virginia who enforced Anglican conformity, prompting many Virginia Puritans, Quakers, and Reformed dissenters to relocate to Maryland.',
  },
  'Cecil_Calvert,_2nd_Baron_Baltimore': {
    slug: 'Cecil_Calvert,_2nd_Baron_Baltimore',
    title: 'Cecil Calvert, 2nd Baron Baltimore',
    kind: 'figure',
    subtitle: 'Proprietor of the Province of Maryland (1632 to 1675)',
    summary:
      'Founder and Lord Proprietor of Maryland who promoted the 1649 Toleration Act to attract settlers of differing Christian faiths.',
  },
  'Charles_Calvert,_3rd_Baron_Baltimore': {
    slug: 'Charles_Calvert,_3rd_Baron_Baltimore',
    title: 'Charles Calvert, 3rd Baron Baltimore',
    kind: 'figure',
    subtitle: 'Governor of Maryland (1661 to 1676)',
    summary:
      'Colonial governor and later Proprietor of Maryland who issued the December 4, 1662 proclamation of denization naturalizing Benois Brasseuir and his family.',
  },
  William_Tryon: {
    slug: 'William_Tryon',
    title: 'William Tryon',
    kind: 'figure',
    subtitle: 'Royal Governor of North Carolina (1765 to 1771)',
    summary:
      'British colonial governor whose taxes and courthouse fees provoked the backcountry Regulator uprising, which he suppressed at the Battle of Alamance in 1771.',
  },
  'Charles_Cornwallis,_1st_Marquess_Cornwallis': {
    slug: 'Charles_Cornwallis,_1st_Marquess_Cornwallis',
    title: 'Lord Charles Cornwallis',
    kind: 'figure',
    subtitle: 'British Army general (1738 to 1805)',
    summary:
      'Commander of British forces in the Southern Campaign whose Pyrrhic victory at Guilford Court House left his army fatally depleted before Yorktown.',
  },
  Nathanael_Greene: {
    slug: 'Nathanael_Greene',
    title: 'Maj. Gen. Nathanael Greene',
    kind: 'figure',
    subtitle: 'Continental Army commander (1742 to 1786)',
    summary:
      'Commander of the Southern Department of the Continental Army whose 1781 Guilford Court House campaign drove British forces out of the Carolina interior.',
  },
  Andrew_Jackson: {
    slug: 'Andrew_Jackson',
    title: 'Andrew Jackson',
    kind: 'figure',
    subtitle: 'General & 7th U.S. President (1767 to 1845)',
    summary:
      'Commander of Tennessee Volunteers during the Creek War and Battle of Horseshoe Bend (1814), co-negotiator of the 1818 Chickasaw Cession, and later U.S. President.',
  },
  Isaac_Shelby: {
    slug: 'Isaac_Shelby',
    title: 'Isaac Shelby',
    kind: 'figure',
    subtitle: 'First Governor of Kentucky (1750 to 1826)',
    summary:
      'Revolutionary War hero and two-term Kentucky governor who co-negotiated the October 1818 Treaty of Tuscaloosa with Andrew Jackson.',
  },
  'William_Carroll_(Tennessee_politician)': {
    slug: 'William_Carroll_(Tennessee_politician)',
    title: 'Governor William Carroll',
    kind: 'figure',
    subtitle: 'Governor of Tennessee (1821 to 1827, 1829 to 1835)',
    summary:
      'War of 1812 veteran and longest-serving Tennessee governor, who signed early West Tennessee land grants including Joseph Adkisson\'s 1825 Perry County grant.',
  },
  Nathan_Bedford_Forrest: {
    slug: 'Nathan_Bedford_Forrest',
    title: 'Nathan Bedford Forrest',
    kind: 'figure',
    subtitle: 'Confederate cavalry general (1821 to 1877)',
    summary:
      'Confederate cavalry commander whose raids across West Tennessee produced the 1862 Battle of Parker\'s Cross Roads and the March 1864 capture of Union City.',
  },
  'Ulysses_S._Grant': {
    slug: 'Ulysses_S._Grant',
    title: 'Ulysses S. Grant',
    kind: 'figure',
    subtitle: 'Union general & 18th U.S. President (1822 to 1885)',
    summary:
      'Commander of Union armies at Fort Donelson, Shiloh, Vicksburg, and Appomattox, revered across Tennessee\'s Unionist counties.',
  },
  William_Tecumseh_Sherman: {
    slug: 'William_Tecumseh_Sherman',
    title: 'William Tecumseh Sherman',
    kind: 'figure',
    subtitle: 'Union Army general (1820 to 1891)',
    summary:
      'Senior Union commander at Shiloh, Vicksburg, Chattanooga, and Atlanta whose name was adopted by Unionist families in post-war West Tennessee.',
  },
  Albert_Sidney_Johnston: {
    slug: 'Albert_Sidney_Johnston',
    title: 'Gen. Albert Sidney Johnston',
    kind: 'figure',
    subtitle: 'Confederate Army general (1803 to 1862)',
    summary:
      'Commander of Confederate Western Theater forces who concentrated the Army of the Mississippi at Corinth before being killed on the first day of Shiloh.',
  },
  George_Washington: {
    slug: 'George_Washington',
    title: 'George Washington',
    kind: 'figure',
    subtitle: '1st U.S. President (1732 to 1799)',
    summary:
      'Commander-in-Chief of the Continental Army and first President of the United States.',
  },
  Thomas_Jefferson: {
    slug: 'Thomas_Jefferson',
    title: 'Thomas Jefferson',
    kind: 'figure',
    subtitle: '3rd U.S. President (1743 to 1826)',
    summary:
      'Principal author of the Declaration of Independence and founder of the Democratic-Republican Party, widely honored in frontier Tennessee naming traditions.',
  },
  Benjamin_Franklin: {
    slug: 'Benjamin_Franklin',
    title: 'Benjamin Franklin',
    kind: 'figure',
    subtitle: 'American Founding Father (1706 to 1790)',
    summary:
      'Statesman, diplomat, and Founding Father whose name was frequently paired with Thomas Jefferson in 19th-century American families.',
  },
  Free_Soil_Party: {
    slug: 'Free_Soil_Party',
    title: 'Free Soil Party',
    kind: 'event',
    subtitle: '1848 to 1854 · Anti-slavery expansion party',
    summary:
      'Short-lived U.S. political party opposing the expansion of slavery into western territories; nominated former President Martin Van Buren in 1848.',
  },
  'Gilbert_du_Motier,_Marquis_de_Lafayette': {
    slug: 'Gilbert_du_Motier,_Marquis_de_Lafayette',
    title: 'Marquis de Lafayette',
    kind: 'figure',
    subtitle: 'French Revolutionary War general (1757 to 1834)',
    summary:
      'French aristocrat who fought alongside George Washington; his triumphant 1824 to 1825 U.S. tour inspired thousands of American children\'s names.',
  },
  Hugh_Lawson_White: {
    slug: 'Hugh_Lawson_White',
    title: 'Hugh Lawson White',
    kind: 'figure',
    subtitle: 'U.S. Senator from Tennessee (1773 to 1840)',
    summary:
      'Prominent East Tennessee jurist and U.S. Senator who broke with Andrew Jackson and carried Tennessee as a Whig presidential candidate in 1836.',
  },
  Martin_Van_Buren: {
    slug: 'Martin_Van_Buren',
    title: 'Martin Van Buren',
    kind: 'figure',
    subtitle: '8th U.S. President (1782 to 1862)',
    summary:
      'Co-founder of the Democratic Party, President from 1837 to 1841, and 1848 presidential nominee of the anti-slavery Free Soil Party.',
  },
  'Warren_G._Harding': {
    slug: 'Warren_G._Harding',
    title: 'Warren G. Harding',
    kind: 'figure',
    subtitle: '29th U.S. President (1865 to 1923)',
    summary:
      'Republican President elected in 1920, the first Republican presidential nominee to carry Tennessee since Reconstruction.',
  },

  // Locations & geographic features
  Dutch_Republic: {
    slug: 'Dutch_Republic',
    title: 'Dutch Republic',
    kind: 'location',
    subtitle: '1588 to 1795 · Protestant haven in Europe',
    summary:
      'The United Provinces of the Netherlands, a primary European refuge for French Huguenots and English Puritans in the 17th century.',
  },
  British_Isles: {
    slug: 'British_Isles',
    title: 'British Isles',
    kind: 'location',
    subtitle: 'Great Britain and Ireland',
    summary:
      'Origin of the English, Scottish, Welsh, and Ulster Scots colonists who settled colonial Maryland, Virginia, and the Carolinas.',
  },
  Isle_of_Thanet: {
    slug: 'Isle_of_Thanet',
    title: 'Isle of Thanet',
    kind: 'location',
    subtitle: 'Kent, England',
    summary:
      'Coastal peninsula in northeastern Kent, England, associated in Huguenot traditions with Benois Brasseuir and Mary Richford before their Atlantic crossing.',
  },
  Indentured_servitude: {
    slug: 'Indentured_servitude',
    title: 'Indentured servitude',
    kind: 'event',
    subtitle: 'Colonial labor contract system',
    summary:
      'Contract system under which European emigrants worked a fixed term in colonial Maryland or Virginia to pay for Atlantic passage, typically receiving 50 acres of land upon completion.',
  },
  Headright: {
    slug: 'Headright',
    title: 'Headright',
    kind: 'event',
    subtitle: 'Colonial land grant for transportation',
    summary:
      'Legal grant of colonial land (usually 50 acres per person) awarded in Virginia and Maryland to settlers who financed Atlantic passage for themselves or other colonists.',
  },
  'Talbot_County,_Maryland': {
    slug: 'Talbot_County,_Maryland',
    title: 'Talbot County, Maryland',
    kind: 'location',
    subtitle: 'Eastern Shore of Maryland (est. 1662)',
    summary:
      'Chesapeake Eastern Shore county whose St. Peter\'s and St. Michael\'s Parish registers document George Blake Nicks, Phoebe Price, and John Nicks before their 1753 move to North Carolina.',
  },
  "Queen_Anne's_County,_Maryland": {
    slug: "Queen_Anne's_County,_Maryland",
    title: "Queen Anne's County, Maryland",
    kind: 'location',
    subtitle: 'Eastern Shore of Maryland (est. 1706)',
    summary:
      'Eastern Shore Chesapeake county tied to Robert Jarman and Mary Meade before their southward migration to Craven County, North Carolina.',
  },
  "St._Mary's_County,_Maryland": {
    slug: "St._Mary's_County,_Maryland",
    title: "St. Mary's County, Maryland",
    kind: 'location',
    subtitle: 'First county of Maryland (est. 1637)',
    summary:
      'Site of Maryland\'s original 1634 settlement and home of early colonist Robert Cager Sr. by July 1641.',
  },
  'Lunenburg_County,_Virginia': {
    slug: 'Lunenburg_County,_Virginia',
    title: 'Lunenburg County, Virginia',
    kind: 'location',
    subtitle: 'Southside Virginia (est. 1746)',
    summary:
      'Parent county of Halifax and Pittsylvania Counties, where Abraham Echols died in 1749 and James Hodges appeared on the 1748 tithe list.',
  },
  'Fluvanna_County,_Virginia': {
    slug: 'Fluvanna_County,_Virginia',
    title: 'Fluvanna County, Virginia',
    kind: 'location',
    subtitle: 'Central Virginia Piedmont (est. 1777)',
    summary:
      'Piedmont county formed from Albemarle County, home of William Bugg (1796 will) and a branch of the Virginia Creasy family.',
  },
  'Craven_County,_North_Carolina': {
    slug: 'Craven_County,_North_Carolina',
    title: 'Craven County, North Carolina',
    kind: 'location',
    subtitle: 'Eastern North Carolina (est. 1712)',
    summary:
      'Coastal plain county on the Neuse River where Robert Jarman and William Jarman settled after leaving colonial Maryland.',
  },
  'Newberry_County,_South_Carolina': {
    slug: 'Newberry_County,_South_Carolina',
    title: 'Newberry County, South Carolina',
    kind: 'location',
    subtitle: 'Upstate South Carolina (est. 1785)',
    summary:
      'Piedmont South Carolina county formed from the Old Ninety-Six District, where James Hodges\'s will was proved in June 1787.',
  },
  Chesapeake_Bay: {
    slug: 'Chesapeake_Bay',
    title: 'Chesapeake Bay',
    kind: 'location',
    subtitle: 'Maryland and Virginia tidewater',
    summary:
      'Largest estuary in the United States, whose tributaries formed the commercial highways of the 17th-century tobacco economy.',
  },
  Potomac_River: {
    slug: 'Potomac_River',
    title: 'Potomac River',
    kind: 'location',
    subtitle: 'Maryland and Virginia border',
    summary:
      'Major Mid-Atlantic river separating colonial Virginia from the Province of Maryland.',
  },
  Blue_Ridge_Mountains: {
    slug: 'Blue_Ridge_Mountains',
    title: 'Blue Ridge Mountains',
    kind: 'location',
    subtitle: 'Appalachian Mountain province',
    summary:
      'Eastern spine of the Appalachians rising above Bedford County, Virginia, and forming the mountain barrier crossed by settlers moving into Tennessee.',
  },
  Tennessee_River: {
    slug: 'Tennessee_River',
    title: 'Tennessee River',
    kind: 'location',
    subtitle: 'Major tributary of the Ohio River',
    summary:
      'Waterway linking East Tennessee to West Tennessee along Decatur, Perry, and Hardin Counties, serving as a vital migration route and Civil War corridor.',
  },
  Clinch_River: {
    slug: 'Clinch_River',
    title: 'Clinch River',
    kind: 'location',
    subtitle: 'East Tennessee & Southwest Virginia',
    summary:
      'River joining the Tennessee at Kingston in Roane County, where Robert Samuel Brashear purchased 640 acres in 1794.',
  },
  Mississippi_River: {
    slug: 'Mississippi_River',
    title: 'Mississippi River',
    kind: 'location',
    subtitle: 'Western boundary of Tennessee',
    summary:
      'North America\'s primary river system; its rich alluvial bottomlands in far West Tennessee supported dense antebellum cotton plantations.',
  },
  Cumberland_River: {
    slug: 'Cumberland_River',
    title: 'Cumberland River',
    kind: 'location',
    subtitle: 'Middle Tennessee & Kentucky',
    summary:
      'Major waterway draining Middle Tennessee past Nashville and Wilson County, where War of 1812 Major James C. Hodges drowned in 1812.',
  },
  Saluda_River: {
    slug: 'Saluda_River',
    title: 'Saluda River',
    kind: 'location',
    subtitle: 'Upstate South Carolina',
    summary:
      'River flowing through South Carolina\'s Old Ninety-Six District, where Robert Samuel Brashear patented 402 acres in 1785.',
  },
  'Deep_River_(North_Carolina)': {
    slug: 'Deep_River_(North_Carolina)',
    title: 'Deep River (North Carolina)',
    kind: 'location',
    subtitle: 'Central North Carolina Piedmont',
    summary:
      'Piedmont river flowing through Guilford and Randolph Counties crossed by Nathanael Greene\'s army pursuing Cornwallis after Guilford Court House.',
  },
  Haw_River: {
    slug: 'Haw_River',
    title: 'Haw River',
    kind: 'location',
    subtitle: 'North Carolina Piedmont',
    summary:
      'River draining Guilford and Alamance Counties through the center of the 1765 to 1771 Regulator country.',
  },
  Pee_Dee_River: {
    slug: 'Pee_Dee_River',
    title: 'Pee Dee River',
    kind: 'location',
    subtitle: 'North and South Carolina',
    summary:
      'Major coastal-plain and southern Piedmont river draining Anson County, North Carolina.',
  },
  'Jackson,_Tennessee': {
    slug: 'Jackson,_Tennessee',
    title: 'Jackson, Tennessee',
    kind: 'location',
    subtitle: 'Madison County, West Tennessee',
    summary:
      'Regional hub of West Tennessee and site of the federal Revolutionary War pension agency where widow Nancy Graham Rains drew her pension.',
  },
  'Kingston,_Tennessee': {
    slug: 'Kingston,_Tennessee',
    title: 'Kingston, Tennessee',
    kind: 'location',
    subtitle: 'County seat of Roane County',
    summary:
      'Founded in 1799 beside Fort Southwest Point at the junction of the Clinch and Tennessee Rivers; mustering town for Roane County War of 1812 volunteers.',
  },
  'Lexington,_Tennessee': {
    slug: 'Lexington,_Tennessee',
    title: 'Lexington, Tennessee',
    kind: 'location',
    subtitle: 'County seat of Henderson County',
    summary:
      'Founded in 1822 in Henderson County; home of *The Lexington Progress* and central market town for surrounding West Tennessee farming communities.',
  },
  'Ninety-Six_District,_South_Carolina': {
    slug: 'Ninety-Six_District,_South_Carolina',
    title: 'Ninety-Six District, South Carolina',
    kind: 'location',
    subtitle: 'Backcountry South Carolina (1769 to 1798)',
    summary:
      'Large backcountry judicial district in upstate South Carolina where Edmond Hays grew up and Robert Samuel Brashear patented land in 1785.',
  },
  'Wayne_County,_Tennessee': {
    slug: 'Wayne_County,_Tennessee',
    title: 'Wayne County, Tennessee',
    kind: 'location',
    subtitle: 'Southern Middle Tennessee · Established 1817',
    summary:
      'Highland Rim county on the Tennessee River bordering Perry and Hardin Counties, a common staging stop for pioneers entering West Tennessee.',
  },
  'Lawrence_County,_Tennessee': {
    slug: 'Lawrence_County,_Tennessee',
    title: 'Lawrence County, Tennessee',
    kind: 'location',
    subtitle: 'Southern Middle Tennessee · Established 1817',
    summary:
      'County formed in 1817 along the Alabama border, temporary home of Joseph and Ellender Adkisson in 1818 before moving west to the Tennessee River.',
  },
  'Gibson_County,_Tennessee': {
    slug: 'Gibson_County,_Tennessee',
    title: 'Gibson County, Tennessee',
    kind: 'location',
    subtitle: 'West Tennessee · Established 1823',
    summary:
      'West Tennessee county created soon after the Chickasaw Cession, where Samuel H. Sewell married Winny Andrews in 1830.',
  },
  'Nansemond_County,_Virginia': {
    slug: 'Nansemond_County,_Virginia',
    title: 'Nansemond County, Virginia',
    kind: 'location',
    subtitle: 'Tidewater Virginia (1637 to 1972)',
    summary:
      'Early colonial Virginia county along the Nansemond River (now part of Suffolk, Virginia), home to a notable community of Puritan and Huguenot settlers in the 1640s and 1650s.',
  },
  'Calvert_County,_Maryland': {
    slug: 'Calvert_County,_Maryland',
    title: 'Calvert County, Maryland',
    kind: 'location',
    subtitle: 'Southern Maryland · Established 1654',
    summary:
      'Chesapeake Bay peninsula county known for the Calvert Cliffs; major early tobacco-planting settlement and destination for religious dissenters moving from Virginia.',
  },
  'Anne_Arundel_County,_Maryland': {
    slug: 'Anne_Arundel_County,_Maryland',
    title: 'Anne Arundel County, Maryland',
    kind: 'location',
    subtitle: 'Central Maryland · Established 1650',
    summary:
      'Chesapeake Bay county anchored by Annapolis and early Anglican parishes including St. James Parish (Old Herring Creek), settled heavily by former Virginia Puritans.',
  },
  "Prince_George's_County,_Maryland": {
    slug: "Prince_George's_County,_Maryland",
    title: "Prince George's County, Maryland",
    kind: 'location',
    subtitle: 'Maryland · Established 1696',
    summary:
      'Colonial tobacco-growing county carved from Calvert and Charles counties in 1696, encompassing Queen Anne\'s Parish (St. Barnabas Church) along the Patuxent River.',
  },
  'Fairfax_County,_Virginia': {
    slug: 'Fairfax_County,_Virginia',
    title: 'Fairfax County, Virginia',
    kind: 'location',
    subtitle: 'Northern Virginia · Established 1742',
    summary:
      'Northern Virginia county formed in 1742 along the Potomac River, a frequent waystation for Maryland planter families moving inland toward the Shenandoah Valley and Carolinas.',
  },
  'Bedford_County,_Virginia': {
    slug: 'Bedford_County,_Virginia',
    title: 'Bedford County, Virginia',
    kind: 'location',
    subtitle: 'Virginia Piedmont · Established 1754',
    summary:
      'County in the Blue Ridge foothills of central Virginia drained by Goose Creek, sending large waves of frontier migrants into Tennessee after 1800.',
  },
  'Halifax_County,_Virginia': {
    slug: 'Halifax_County,_Virginia',
    title: 'Halifax County, Virginia',
    kind: 'location',
    subtitle: 'Southside Virginia · Established 1752',
    summary:
      'Borderland county along the Dan and Banister Rivers in southern Virginia that served as a staging point for General Nathanael Greene\'s 1781 Southern Campaign.',
  },
  'Pittsylvania_County,_Virginia': {
    slug: 'Pittsylvania_County,_Virginia',
    title: 'Pittsylvania County, Virginia',
    kind: 'location',
    subtitle: 'Southside Virginia · Established 1767',
    summary:
      'Virginia\'s largest county by area, carved from Halifax County in 1767 along the North Carolina border; major tobacco-farming and Revolutionary militia county.',
  },
  'Caroline_County,_Virginia': {
    slug: 'Caroline_County,_Virginia',
    title: 'Caroline County, Virginia',
    kind: 'location',
    subtitle: 'Tidewater Virginia · Established 1728',
    summary:
      'Colonial Virginia county between the Rappahannock and Mattaponi Rivers whose 18th-century planter families migrated steadily into the Carolina Piedmont.',
  },
  'Guilford_County,_North_Carolina': {
    slug: 'Guilford_County,_North_Carolina',
    title: 'Guilford County, North Carolina',
    kind: 'location',
    subtitle: 'North Carolina Piedmont · Established 1771',
    summary:
      'Piedmont county formed from Rowan and Orange counties in 1771, home to Buffalo Creek, Greensboro, and the 1781 Battle of Guilford Court House.',
  },
  'Greensboro,_North_Carolina': {
    slug: 'Greensboro,_North_Carolina',
    title: 'Greensboro, North Carolina',
    kind: 'location',
    subtitle: 'County seat of Guilford County',
    summary:
      'Piedmont city established near the historic Buffalo Creek settlement and Guilford Court House battlefield.',
  },
  'Randolph_County,_North_Carolina': {
    slug: 'Randolph_County,_North_Carolina',
    title: 'Randolph County, North Carolina',
    kind: 'location',
    subtitle: 'North Carolina Piedmont · Established 1779',
    summary:
      'Central Piedmont county carved from Guilford County in 1779, deeply involved in Regulator politics and Revolutionary War militia service.',
  },
  'Rowan_County,_North_Carolina': {
    slug: 'Rowan_County,_North_Carolina',
    title: 'Rowan County, North Carolina',
    kind: 'location',
    subtitle: 'North Carolina Piedmont · Established 1753',
    summary:
      'Vast colonial backcountry county originally stretching across western North Carolina and into Tennessee; hub of Great Wagon Road settlement.',
  },
  'Anson_County,_North_Carolina': {
    slug: 'Anson_County,_North_Carolina',
    title: 'Anson County, North Carolina',
    kind: 'location',
    subtitle: 'Southern North Carolina · Established 1750',
    summary:
      'Borderland county along the Pee Dee River and South Carolina line, a major source of 1820s to 1850s settlers migrating to West Tennessee.',
  },
  'Union_County,_North_Carolina': {
    slug: 'Union_County,_North_Carolina',
    title: 'Union County, North Carolina',
    kind: 'location',
    subtitle: 'Southern Piedmont North Carolina · Established 1842',
    summary:
      'Carved from Anson and Mecklenburg Counties in 1842; home to the Holley, Ross, and Bennett families documented in 1850 census, 1855 will, and 1890 estate records.',
  },
  'Williamson_County,_Tennessee': {
    slug: 'Williamson_County,_Tennessee',
    title: 'Williamson County, Tennessee',
    kind: 'location',
    subtitle: 'Middle Tennessee · Established 1799',
    summary:
      'Middle Tennessee county south of Nashville where Jordan Johnston and Polly Dowdy obtained their October 22, 1822 marriage license.',
  },
  'Marshall_County,_Tennessee': {
    slug: 'Marshall_County,_Tennessee',
    title: 'Marshall County, Tennessee',
    kind: 'location',
    subtitle: 'Middle Tennessee · Established 1836',
    summary:
      'Middle Tennessee county where Sarah Johnson married George W. Cole in 1846 and lived beside her widowed mother Mary Johnson in the 1850 census.',
  },
  'Giles_County,_Tennessee': {
    slug: 'Giles_County,_Tennessee',
    title: 'Giles County, Tennessee',
    kind: 'location',
    subtitle: 'Southern Middle Tennessee · Established 1809',
    summary:
      'County along the Alabama line in southern Middle Tennessee, confirmed birthplace of Frederick Lafayette Smith (April 14, 1859).',
  },
  'Fayette_County,_Tennessee': {
    slug: 'Fayette_County,_Tennessee',
    title: 'Fayette County, Tennessee',
    kind: 'location',
    subtitle: 'Southwestern Tennessee · Established 1824',
    summary:
      'West Tennessee county east of Memphis where Elisha S. Morris and Catherine Rodgers married on June 29, 1848.',
  },
  'Carroll_County,_Tennessee': {
    slug: 'Carroll_County,_Tennessee',
    title: 'Carroll County, Tennessee',
    kind: 'location',
    subtitle: 'West Tennessee · Established 1821',
    summary:
      'West Tennessee county north of Henderson County, recorded as the birthplace of Mary Emaline Morris (September 15, 1856).',
  },
  'Tishomingo_County,_Mississippi': {
    slug: 'Tishomingo_County,_Mississippi',
    title: 'Tishomingo County, Mississippi',
    kind: 'location',
    subtitle: 'Northeastern Mississippi · Established 1836',
    summary:
      'Northeastern Mississippi county bordering Tennessee and Alabama where Presley M. Young married Elizabeth Calvery in 1847 and farmed near Thomas and Nancy Calvery.',
  },
  'Prentiss_County,_Mississippi': {
    slug: 'Prentiss_County,_Mississippi',
    title: 'Prentiss County, Mississippi',
    kind: 'location',
    subtitle: 'Northeastern Mississippi · Established 1870',
    summary:
      'Carved from southern Tishomingo County in April 1870, where young brothers Martin and Robert Young were enumerated in June and July 1870.',
  },
  'Marshall_County,_Mississippi': {
    slug: 'Marshall_County,_Mississippi',
    title: 'Marshall County, Mississippi',
    kind: 'location',
    subtitle: 'Northern Mississippi · Established 1836',
    summary:
      'Northern Mississippi county directly south of Fayette County, Tennessee, where Jesse Goodwin and Sarah Bailey married in August 1836.',
  },
  'Lauderdale_County,_Alabama': {
    slug: 'Lauderdale_County,_Alabama',
    title: 'Lauderdale County, Alabama',
    kind: 'location',
    subtitle: 'Northwestern Alabama · Established 1818',
    summary:
      'Tennessee River county in northwestern Alabama where widowed Sarah Bailey Goodwin and son Thomas Jefferson Goodwin were enumerated in 1880.',
  },
  'Oglethorpe_County,_Georgia': {
    slug: 'Oglethorpe_County,_Georgia',
    title: 'Oglethorpe County, Georgia',
    kind: 'location',
    subtitle: 'Northeast Georgia · Established 1793',
    summary:
      'Piedmont Georgia county where Thomas Calvery appeared in the 1820 census before migrating to Tishomingo County, Mississippi.',
  },
  'Denton_County,_Texas': {
    slug: 'Denton_County,_Texas',
    title: 'Denton County, Texas',
    kind: 'location',
    subtitle: 'North Texas · Established 1846',
    summary:
      'North Texas county where Thomas Jefferson Goodwin lived from 1900 until his death at Aubrey in January 1930.',
  },
  'Duplin_County,_North_Carolina': {
    slug: 'Duplin_County,_North_Carolina',
    title: 'Duplin County, North Carolina',
    kind: 'location',
    subtitle: 'Eastern North Carolina · Established 1750',
    summary:
      'Coastal Plain county along the Northeast Cape Fear River settled in the mid-18th century by English, Scottish, and Ulster Scots farmers.',
  },
  'Onslow_County,_North_Carolina': {
    slug: 'Onslow_County,_North_Carolina',
    title: 'Onslow County, North Carolina',
    kind: 'location',
    subtitle: 'Coastal North Carolina · Established 1734',
    summary:
      'Coastal Plain county on the New River adjoining Duplin County, known historically for naval stores, timber, and small-farm agriculture.',
  },
  'Sullivan_County,_Tennessee': {
    slug: 'Sullivan_County,_Tennessee',
    title: 'Sullivan County, Tennessee',
    kind: 'location',
    subtitle: 'Upper East Tennessee · Established 1779',
    summary:
      'One of Tennessee\'s oldest counties, located on the Holston River along the Virginia border and serving as a gateway for trans-Appalachian pioneers.',
  },
  'Roane_County,_Tennessee': {
    slug: 'Roane_County,_Tennessee',
    title: 'Roane County, Tennessee',
    kind: 'location',
    subtitle: 'East Tennessee · Established 1801',
    summary:
      'County formed from Knox County at the junction of the Clinch and Tennessee Rivers around Kingston and Fort Southwest Point.',
  },
  'Wilson_County,_Tennessee': {
    slug: 'Wilson_County,_Tennessee',
    title: 'Wilson County, Tennessee',
    kind: 'location',
    subtitle: 'Middle Tennessee · Established 1799',
    summary:
      'Cumberland Basin county east of Nashville centered on Lebanon and Smith\'s Fork, settled heavily by Revolutionary War veterans from Virginia and North Carolina.',
  },
  'Perry_County,_Tennessee': {
    slug: 'Perry_County,_Tennessee',
    title: 'Perry County, Tennessee',
    kind: 'location',
    subtitle: 'Western Highland Rim · Established 1819',
    summary:
      'Originally straddled both banks of the Tennessee River until 1845 to 1846, when its western half became Decatur County.',
  },
  'Decatur_County,_Tennessee': {
    slug: 'Decatur_County,_Tennessee',
    title: 'Decatur County, Tennessee',
    kind: 'location',
    subtitle: 'West Tennessee · Organized 1845 to 1846',
    summary:
      'Tennessee River county carved from western Perry County; voted 64% against secession in June 1861 and anchored generations of the Brasher, Creasy, Adkisson, Hays, and Johnson families.',
  },
  'Henderson_County,_Tennessee': {
    slug: 'Henderson_County,_Tennessee',
    title: 'Henderson County, Tennessee',
    kind: 'location',
    subtitle: 'West Tennessee · Established 1821',
    summary:
      'West Tennessee county organized shortly after the 1818 Chickasaw Cession; voted 55.9% against secession in June 1861 and hosted the Battle of Parker\'s Cross Roads.',
  },
  'McNairy_County,_Tennessee': {
    slug: 'McNairy_County,_Tennessee',
    title: 'McNairy County, Tennessee',
    kind: 'location',
    subtitle: 'West Tennessee · Established 1823',
    summary:
      'Border county adjoining Mississippi in southwestern Tennessee, sharply split between Unionist northern districts and pro-Confederate southern districts during the Civil War.',
  },
  'Chester_County,_Tennessee': {
    slug: 'Chester_County,_Tennessee',
    title: 'Chester County, Tennessee',
    kind: 'location',
    subtitle: 'West Tennessee · Organized 1879 to 1882',
    summary:
      'Carved from parts of Henderson, McNairy, Madison, and Hardeman counties; encompasses Cabo, Sweet Lips, Enville, and Henderson.',
  },
  'Hardin_County,_Tennessee': {
    slug: 'Hardin_County,_Tennessee',
    title: 'Hardin County, Tennessee',
    kind: 'location',
    subtitle: 'West Tennessee · Established 1819',
    summary:
      'Tennessee River county directly south of Decatur County, site of the 1862 Battle of Shiloh and strongly Unionist in the June 1861 referendum (67.9% against secession).',
  },
  'Union_City,_Tennessee': {
    slug: 'Union_City,_Tennessee',
    title: 'Union City, Tennessee',
    kind: 'location',
    subtitle: 'Obion County, West Tennessee',
    summary:
      'Strategic railroad junction in northwestern Tennessee where the Union 7th Tennessee Cavalry surrendered to Confederate cavalry on March 24, 1864.',
  },
  'Corinth,_Mississippi': {
    slug: 'Corinth,_Mississippi',
    title: 'Corinth, Mississippi',
    kind: 'location',
    subtitle: 'Alcorn County, Mississippi',
    summary:
      'Vital Civil War rail crossroads just south of the Tennessee line where Confederate Gen. Albert Sidney Johnston massed his army before the April 1862 Battle of Shiloh.',
  },
  'Champaign_County,_Illinois': {
    slug: 'Champaign_County,_Illinois',
    title: 'Champaign County, Illinois',
    kind: 'location',
    subtitle: 'East-Central Illinois · Established 1833',
    summary:
      'Prairie county in east-central Illinois encompassing Champaign and Urbana, home to the University of Illinois.',
  },
  'Knoxville,_Tennessee': {
    slug: 'Knoxville,_Tennessee',
    title: 'Knoxville, Tennessee',
    kind: 'location',
    subtitle: 'Knox County, East Tennessee · Founded 1791',
    summary:
      'First capital of Tennessee on the Tennessee River and home to the University of Tennessee, just east of early Brashear settlements in Roane County.',
  },
  'Columbus,_Ohio': {
    slug: 'Columbus,_Ohio',
    title: 'Columbus, Ohio',
    kind: 'location',
    subtitle: 'Franklin County, Central Ohio · Founded 1812',
    summary:
      'State capital of Ohio at the confluence of the Scioto and Olentangy Rivers, where Jay and Linda Johnson settled in 1974.',
  },
  'Chelsea,_Michigan': {
    slug: 'Chelsea,_Michigan',
    title: 'Chelsea, Michigan',
    kind: 'location',
    subtitle: 'Washtenaw County, Southeast Michigan · Founded 1834',
    summary:
      'Historic railroad town west of Ann Arbor in Washtenaw County, Michigan, home to Bryan and Susan Johnson and their family.',
  },
  Great_Smoky_Mountains: {
    slug: 'Great_Smoky_Mountains',
    title: 'Great Smoky Mountains',
    kind: 'location',
    subtitle: 'Tennessee and North Carolina border',
    summary:
      'High subrange of the Appalachian Mountains forming the rugged barrier crossed by early pioneer families migrating between North Carolina and East Tennessee.',
  },
  West_Tennessee: {
    slug: 'West_Tennessee',
    title: 'West Tennessee',
    kind: 'location',
    subtitle: 'Grand Division of Tennessee',
    summary:
      'The region between the Tennessee and Mississippi Rivers acquired from the Chickasaw Nation in the 1818 Treaty of Tuscaloosa.',
  },
};

const WIKI_BY_DECODED = new Map<string, WikiTopicFallback>();
for (const topic of Object.values(WIKI_TOPICS)) {
  WIKI_BY_DECODED.set(topic.slug, topic);
  try {
    WIKI_BY_DECODED.set(decodeURIComponent(topic.slug), topic);
  } catch {
    // Ignore malformed URI components
  }
}

export function getLocalWikiFallback(slug: string): WikiTopicFallback | undefined {
  if (WIKI_BY_DECODED.has(slug)) return WIKI_BY_DECODED.get(slug);
  try {
    return WIKI_BY_DECODED.get(decodeURIComponent(slug));
  } catch {
    return undefined;
  }
}

const liveSummaryCache = new Map<string, WikiSummaryData>();
const inflightRequests = new Map<string, Promise<WikiSummaryData | null>>();

export function getCachedWikiSummary(slug: string): WikiSummaryData | undefined {
  return liveSummaryCache.get(slug);
}

/**
 * Fetch live Wikipedia summary + thumbnail via Wikipedia's CORS-enabled REST API,
 * caching results in memory and falling back cleanly to our local catalog if unavailable.
 */
export async function fetchWikipediaSummary(slug: string): Promise<WikiSummaryData | null> {
  const existing = liveSummaryCache.get(slug);
  if (existing) return existing;

  const inflight = inflightRequests.get(slug);
  if (inflight) return inflight;

  const fallback = getLocalWikiFallback(slug);
  const promise = (async (): Promise<WikiSummaryData | null> => {
    try {
      let cleanSlug = slug;
      try {
        cleanSlug = decodeURIComponent(slug);
      } catch {
        // Keep raw slug
      }
      const res = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanSlug)}`,
        { headers: { Accept: 'application/json' } },
      );
      if (res.ok) {
        const json = (await res.json()) as {
          title?: string;
          description?: string;
          extract?: string;
          thumbnail?: { source?: string };
          content_urls?: { desktop?: { page?: string } };
        };
        const data: WikiSummaryData = {
          slug,
          title: json.title || fallback?.title || cleanSlug.replace(/_/g, ' '),
          kind: fallback?.kind,
          description: json.description || fallback?.subtitle,
          extract: json.extract || fallback?.summary || '',
          thumbnailUrl: json.thumbnail?.source,
          pageUrl: json.content_urls?.desktop?.page || wikiUrl(slug),
        };
        liveSummaryCache.set(slug, data);
        return data;
      }
    } catch {
      // Network offline or blocked; fall back gracefully
    }

    if (fallback) {
      const local: WikiSummaryData = {
        slug,
        title: fallback.title,
        kind: fallback.kind,
        description: fallback.subtitle,
        extract: fallback.summary,
        pageUrl: wikiUrl(fallback.slug),
      };
      liveSummaryCache.set(slug, local);
      return local;
    }
    return null;
  })();

  inflightRequests.set(slug, promise);
  try {
    return await promise;
  } finally {
    inflightRequests.delete(slug);
  }
}

/**
 * Ordered phrase-to-slug table (longest / most specific phrases first) used to
 * auto-link historical events, locations, and historical figures once per section.
 */
const AUTO_LINK_RULES: Array<[RegExp, string]> = [
  // Historical events, campaigns, military units, and institutions
  [/\bBattle of Guilford Court House\b/i, 'Battle_of_Guilford_Court_House'],
  [/\bGuilford Court House\b/i, 'Battle_of_Guilford_Court_House'],
  [/\bBattle of Parker's Cross Roads\b/i, "Battle_of_Parker's_Cross_Roads"],
  [/\bBattle of Horseshoe Bend\b/i, 'Battle_of_Horseshoe_Bend_(1814)'],
  [/\bBattle of Alamance\b/i, 'Battle_of_Alamance'],
  [/\bBattle of Shiloh\b/i, 'Battle_of_Shiloh'],
  [/\bShiloh\b/, 'Battle_of_Shiloh'],
  [/\bRamseur's Mill\b/i, "Battle_of_Ramsour's_Mill"],
  [/\bsiege of La Rochelle\b/i, 'Siege_of_La_Rochelle'],
  [/\bEdict of Nantes\b/i, 'Edict_of_Nantes'],
  [/\bAct of Toleration\b/i, 'Maryland_Toleration_Act'],
  [/\bGreat Wagon Road\b/i, 'Great_Wagon_Road'],
  [/\bWar of the Regulation\b/i, 'Regulator_Movement_in_North_Carolina'],
  [/\bRegulator uprising\b/i, 'Regulator_Movement_in_North_Carolina'],
  [/\bSouthern Campaign\b/i, 'Southern_theater_of_the_American_Revolutionary_War'],
  [/\bNorth Carolina Continental Line\b/i, 'North_Carolina_Line'],
  [/\bAmerican Revolution(?:ary War)?\b/i, 'American_Revolutionary_War'],
  [/\bRevolutionary War\b/i, 'American_Revolutionary_War'],
  [/\bYorktown\b/, 'Siege_of_Yorktown'],
  [/\bFort Southwest Point\b/i, 'Fort_Southwest_Point'],
  [/\bTreaties of Tellico\b/i, 'Treaty_of_Tellico_(1805)'],
  [/\bWar of 1812\b/i, 'War_of_1812'],
  [/\bCreek War\b/i, 'Creek_War'],
  [/\bTreaty of Tuscaloosa\b/i, 'Jackson_Purchase'],
  [/\bChickasaw Cession\b/i, 'Jackson_Purchase'],
  [/\bChickasaw Nation\b/i, 'Chickasaw'],
  [/\bChickasaws\b/i, 'Chickasaw'],
  [/\bCherokee\b/, 'Cherokee'],
  [/\b6th Tennessee(?: Volunteer)? Cavalry(?: Regiment)? \(USA\)\b/i, '6th_Tennessee_Cavalry_Regiment_(Union)'],
  [/\b6th Tennessee Cavalry \(Union\)\b/i, '6th_Tennessee_Cavalry_Regiment_(Union)'],
  [/\b7th Tennessee Volunteer Cavalry(?: Regiment)? \(USA\)\b/i, '7th_Tennessee_Cavalry_Regiment_(Union)'],
  [/\b7th Tennessee Cavalry \(USA\)\b/i, '7th_Tennessee_Cavalry_Regiment_(Union)'],
  [/\b7th Tennessee Cavalry \(CSA\)\b/i, '7th_Tennessee_Cavalry_Regiment_(Confederate)'],
  [/\bArmy of the Mississippi\b/i, 'Army_of_Mississippi'],
  [/\bAndersonville Prison \(Camp Sumter\)\b/i, 'Andersonville_Prison'],
  [/\bAndersonville Prison\b/i, 'Andersonville_Prison'],
  [/\bAndersonville National Cemetery\b/i, 'Andersonville_National_Historic_Site'],
  [/\bSouthern Unionists?\b/i, 'Southern_Unionist'],
  [/\bQuaker gun\b/i, 'Quaker_gun'],
  [/\bbushwhackers?\b/i, 'Bushwhacker'],
  [/\bbounty land\b/i, 'Bounty-land_warrant'],
  [/\bAmerican Civil War\b/i, 'American_Civil_War'],
  [/\bCivil War\b/, 'American_Civil_War'],
  [/\bReconstruction\b/, 'Reconstruction_era'],
  [/\bBuffalo Presbyterian Church\b/i, 'Buffalo_Presbyterian_Church_and_Cemetery'],
  [/\bQueen Anne's Parish \(St\. Barnabas Church\)\b/i, 'St._Barnabas_Church_(Upper_Marlboro,_Maryland)'],
  [/\bSt\. Barnabas Church\b/i, 'St._Barnabas_Church_(Upper_Marlboro,_Maryland)'],
  [/\bSt\. James Parish \(Old Herring Creek Church\)\b/i, "St._James'_Parish_(Lothian,_Maryland)"],
  [/\bSt\. James Parish\b/i, "St._James'_Parish_(Lothian,_Maryland)"],
  [/\bTroublesome Iron Works\b/i, 'Troublesome_Creek_Ironworks'],
  [/\bPrimitive Baptists?\b/i, 'Primitive_Baptists'],
  [/\bFrench Huguenots?\b/i, 'Huguenots'],
  [/\bHuguenots?\b/i, 'Huguenots'],
  [/\bReformed Protestants?\b/i, 'Reformed_Christianity'],
  [/\bPuritans\b/, 'Puritans'],
  [/\bQuakers\b/, 'Quakers'],
  [/\bPresbyterian(?:ism)?\b/, 'Presbyterianism'],
  [/\bMethodist|Methodism\b/, 'Methodism'],
  [/\bAnglican\b/, 'Church_of_England'],
  [/\bJacksonian Democrats\b/i, 'Jacksonian_democracy'],
  [/\bFree Soil\b/i, 'Free_Soil_Party'],
  [/\bTennessee Whigs?\b/i, 'Whig_Party_(United_States)'],
  [/\bRepublican\b/, 'Republican_Party_(United_States)'],
  [/\bDaughters of the American Revolution\b/i, 'Daughters_of_the_American_Revolution'],
  [/\bDAR\b/, 'Daughters_of_the_American_Revolution'],
  [/\bNational Park Service\b/i, 'National_Park_Service'],
  [/\bNARA\b/, 'National_Archives_and_Records_Administration'],
  [/\bMaryland State Archives\b/i, 'Maryland_State_Archives'],
  [/\bArchives of Maryland\b/i, 'Maryland_State_Archives'],
  [/\bSelective Service\b/i, 'Selective_Service_Act_of_1917'],
  [/\bWorld War I\b/, 'World_War_I'],
  [/\bpedigree collapse\b/i, 'Pedigree_collapse'],

  // Historical figures
  [/\bLouis XIII\b/, 'Louis_XIII'],
  [/\bCardinal Richelieu\b/, 'Cardinal_Richelieu'],
  [/\bGovernor William Berkeley\b/, 'William_Berkeley_(governor)'],
  [/\bLord Baltimore\b/, 'Cecil_Calvert,_2nd_Baron_Baltimore'],
  [/\bCharles Calvert\b/, 'Charles_Calvert,_3rd_Baron_Baltimore'],
  [/\bGovernor William Tryon\b/, 'William_Tryon'],
  [/\bLord Cornwallis\b/, 'Charles_Cornwallis,_1st_Marquess_Cornwallis'],
  [/\bCornwallis\b/, 'Charles_Cornwallis,_1st_Marquess_Cornwallis'],
  [/\b(?:Brig\. Gen\. |Gen\. )?Edward Stevens\b/, 'Edward_Stevens_(general)'],
  [/\b(?:Maj\. Gen\. |Gen\. )?Nathanael Greene\b/, 'Nathanael_Greene'],
  [/\b(?:Brig\. Gen\. |Gen\. )?John Coffee\b/, 'John_Coffee'],
  [/\b(?:Maj\. Gen\. )?Andrew Jackson\b/, 'Andrew_Jackson'],
  [/\bIsaac Shelby\b/, 'Isaac_Shelby'],
  [/\bGovernor William Carroll\b/, 'William_Carroll_(Tennessee_politician)'],
  [/\bCol\. Isaac R(?:oberts)?\. Hawkins\b/, 'Isaac_Roberts_Hawkins'],
  [/\bNathan Bedford Forrest\b/, 'Nathan_Bedford_Forrest'],
  [/\bUlysses S\. Grant\b/, 'Ulysses_S._Grant'],
  [/\bWilliam Tecumseh Sherman\b/, 'William_Tecumseh_Sherman'],
  [/\b(?:Gen\. )?Albert Sidney Johnston\b/, 'Albert_Sidney_Johnston'],
  [/\bGeorge Washington\b/, 'George_Washington'],
  [/\bThomas Jefferson\b/, 'Thomas_Jefferson'],
  [/\bBenjamin Franklin\b/, 'Benjamin_Franklin'],
  [/\bMarquis de Lafayette\b/, 'Gilbert_du_Motier,_Marquis_de_Lafayette'],
  [/\bHugh Lawson White\b/, 'Hugh_Lawson_White'],
  [/\b(?:President )?Martin Van Buren\b/, 'Martin_Van_Buren'],
  [/\b(?:President )?Warren G\. Harding\b/, 'Warren_G._Harding'],

  // Locations, rivers, regions, towns, and counties (most specific first;
  // intentionally excludes broad countries and US states)
  [/\bTidewater Virginia\b/, 'Tidewater_region_of_Virginia'],
  [/\bTidewater\b/, 'Tidewater_region_of_Virginia'],
  [/\bChesapeake Bay\b/, 'Chesapeake_Bay'],
  [/\bChesapeake\b/, 'Chesapeake_Bay'],
  [/\bPotomac River\b/, 'Potomac_River'],
  [/\bPotomac\b/, 'Potomac_River'],
  [/\bBlue Ridge\b/, 'Blue_Ridge_Mountains'],
  [/\bGoose Creek\b/, 'Goose_Creek_(Roanoke_River_tributary)'],
  [/\bHalifax Old Court House\b/, 'Halifax,_Virginia'],
  [/\bTennessee River\b/, 'Tennessee_River'],
  [/\bClinch River\b/, 'Clinch_River'],
  [/\bMississippi River\b/, 'Mississippi_River'],
  [/\bCumberland River\b/, 'Cumberland_River'],
  [/\bSaluda River\b/, 'Saluda_River'],
  [/\bDeep River\b/, 'Deep_River_(North_Carolina)'],
  [/\bHaw River\b/, 'Haw_River'],
  [/\bPee Dee\b/, 'Pee_Dee_River'],
  [/\b(?:Old )?Ninety-Six District\b/, 'Ninety-Six_District,_South_Carolina'],
  [/\bBath Springs\b/, 'Bath_Springs,_Tennessee'],
  [/\bReagan Community\b/, 'Reagan,_Henderson_County,_Tennessee'],
  [/\bReagan\b/, 'Reagan,_Henderson_County,_Tennessee'],
  [/\bDecaturville\b/, 'Decaturville,_Tennessee'],
  [/\bSweet Lips\b/, 'Sweet_Lips,_Tennessee'],
  [/\bEnville\b/, 'Enville,_Tennessee'],
  [/\bJackson, Tennessee\b/, 'Jackson,_Tennessee'],
  [/\bKingston\b/, 'Kingston,_Tennessee'],
  [/\bLexington(?!\s+Progress)\b/, 'Lexington,_Tennessee'],
  [/\bNansemond County, Virginia\b/, 'Nansemond_County,_Virginia'],
  [/\bNansemond County\b/, 'Nansemond_County,_Virginia'],
  [/\bCalvert County, Maryland\b/, 'Calvert_County,_Maryland'],
  [/\bCalvert County\b/, 'Calvert_County,_Maryland'],
  [/\bAnne Arundel County, Maryland\b/, 'Anne_Arundel_County,_Maryland'],
  [/\bAnne Arundel County\b/, 'Anne_Arundel_County,_Maryland'],
  [/\bPrince George's County, Maryland\b/, "Prince_George's_County,_Maryland"],
  [/\bPrince George's County\b/, "Prince_George's_County,_Maryland"],
  [/\bFairfax County, Virginia\b/, 'Fairfax_County,_Virginia'],
  [/\bFairfax County\b/, 'Fairfax_County,_Virginia'],
  [/\bBedford County, Virginia\b/, 'Bedford_County,_Virginia'],
  [/\bBedford County\b/, 'Bedford_County,_Virginia'],
  [/\bHalifax County, Virginia\b/, 'Halifax_County,_Virginia'],
  [/\bHalifax County\b/, 'Halifax_County,_Virginia'],
  [/\bPittsylvania County, Virginia\b/, 'Pittsylvania_County,_Virginia'],
  [/\bPittsylvania County\b/, 'Pittsylvania_County,_Virginia'],
  [/\bCaroline County, Virginia\b/, 'Caroline_County,_Virginia'],
  [/\bCaroline County\b/, 'Caroline_County,_Virginia'],
  [/\bGreensboro, Guilford County, North Carolina\b/, 'Guilford_County,_North_Carolina'],
  [/\bGuilford County, North Carolina\b/, 'Guilford_County,_North_Carolina'],
  [/\bGuilford County\b/, 'Guilford_County,_North_Carolina'],
  [/\bGreensboro, North Carolina\b/, 'Greensboro,_North_Carolina'],
  [/\bGreensboro\b/, 'Greensboro,_North_Carolina'],
  [/\bRandolph County, North Carolina\b/, 'Randolph_County,_North_Carolina'],
  [/\bRandolph County\b/, 'Randolph_County,_North_Carolina'],
  [/\bRowan County, North Carolina\b/, 'Rowan_County,_North_Carolina'],
  [/\bRowan County\b/, 'Rowan_County,_North_Carolina'],
  [/\bAnson County, North Carolina\b/, 'Anson_County,_North_Carolina'],
  [/\bAnson County\b/, 'Anson_County,_North_Carolina'],
  [/\bUnion County, North Carolina\b/, 'Union_County,_North_Carolina'],
  [/\bUnion County\b/, 'Union_County,_North_Carolina'],
  [/\bWilliamson County, Tennessee\b/, 'Williamson_County,_Tennessee'],
  [/\bWilliamson County\b/, 'Williamson_County,_Tennessee'],
  [/\bMarshall County, Tennessee\b/, 'Marshall_County,_Tennessee'],
  [/\bMarshall County, Mississippi\b/, 'Marshall_County,_Mississippi'],
  [/\bGiles County, Tennessee\b/, 'Giles_County,_Tennessee'],
  [/\bGiles County\b/, 'Giles_County,_Tennessee'],
  [/\bFayette County, Tennessee\b/, 'Fayette_County,_Tennessee'],
  [/\bFayette County\b/, 'Fayette_County,_Tennessee'],
  [/\bCarroll County, Tennessee\b/, 'Carroll_County,_Tennessee'],
  [/\bCarroll County\b/, 'Carroll_County,_Tennessee'],
  [/\bTishomingo County, Mississippi\b/, 'Tishomingo_County,_Mississippi'],
  [/\bTishomingo County\b/, 'Tishomingo_County,_Mississippi'],
  [/\bPrentiss County, Mississippi\b/, 'Prentiss_County,_Mississippi'],
  [/\bPrentiss County\b/, 'Prentiss_County,_Mississippi'],
  [/\bLauderdale County, Alabama\b/, 'Lauderdale_County,_Alabama'],
  [/\bLauderdale County\b/, 'Lauderdale_County,_Alabama'],
  [/\bOglethorpe County, Georgia\b/, 'Oglethorpe_County,_Georgia'],
  [/\bOglethorpe County\b/, 'Oglethorpe_County,_Georgia'],
  [/\bDenton County, Texas\b/, 'Denton_County,_Texas'],
  [/\bDenton County\b/, 'Denton_County,_Texas'],
  [/\bDuplin County, North Carolina\b/, 'Duplin_County,_North_Carolina'],
  [/\bDuplin County\b/, 'Duplin_County,_North_Carolina'],
  [/\bOnslow County, North Carolina\b/, 'Onslow_County,_North_Carolina'],
  [/\bOnslow County\b/, 'Onslow_County,_North_Carolina'],
  [/\bCraven County, North Carolina\b/, 'Craven_County,_North_Carolina'],
  [/\bCraven County\b/, 'Craven_County,_North_Carolina'],
  [/\bTalbot County, Maryland\b/, 'Talbot_County,_Maryland'],
  [/\bTalbot County\b/, 'Talbot_County,_Maryland'],
  [/\bQueen Anne's County, Maryland\b/, "Queen_Anne's_County,_Maryland"],
  [/\bQueen Anne's County\b/, "Queen_Anne's_County,_Maryland"],
  [/\bSt\. Mary's County, Maryland\b/, "St._Mary's_County,_Maryland"],
  [/\bSt\. Mary's County\b/, "St._Mary's_County,_Maryland"],
  [/\bLunenburg County, Virginia\b/, 'Lunenburg_County,_Virginia'],
  [/\bLunenburg County\b/, 'Lunenburg_County,_Virginia'],
  [/\bFluvanna County, Virginia\b/, 'Fluvanna_County,_Virginia'],
  [/\bFluvanna County\b/, 'Fluvanna_County,_Virginia'],
  [/\bNewberry County, South Carolina\b/, 'Newberry_County,_South_Carolina'],
  [/\bNewberry County\b/, 'Newberry_County,_South_Carolina'],
  [/\bIsle of Thanet\b/, 'Isle_of_Thanet'],
  [/\bindentured service\b|\bindentured servitude\b|\bindentured immigrant\b/i, 'Indentured_servitude'],
  [/\bheadright\b/i, 'Headright'],
  [/\bSullivan County, Tennessee\b/, 'Sullivan_County,_Tennessee'],
  [/\bSullivan County\b/, 'Sullivan_County,_Tennessee'],
  [/\bRoane County, Tennessee\b/, 'Roane_County,_Tennessee'],
  [/\bRoane County\b/, 'Roane_County,_Tennessee'],
  [/\bWilson County, Tennessee\b/, 'Wilson_County,_Tennessee'],
  [/\bWilson County\b/, 'Wilson_County,_Tennessee'],
  [/\bPerry County, Tennessee\b/, 'Perry_County,_Tennessee'],
  [/\bPerry County\b/, 'Perry_County,_Tennessee'],
  [/\bWayne County\b/, 'Wayne_County,_Tennessee'],
  [/\bLawrence County\b/, 'Lawrence_County,_Tennessee'],
  [/\bGibson County\b/, 'Gibson_County,_Tennessee'],
  [/\bMadison County\b/, 'Madison_County,_Tennessee'],
  [/\bHardeman County\b/, 'Hardeman_County,_Tennessee'],
  [/\bDecatur County, Tennessee\b/, 'Decatur_County,_Tennessee'],
  [/\bDecatur County\b/, 'Decatur_County,_Tennessee'],
  [/\bHenderson County, Tennessee\b/, 'Henderson_County,_Tennessee'],
  [/\bHenderson County\b/, 'Henderson_County,_Tennessee'],
  [/\bMcNairy County, Tennessee\b/, 'McNairy_County,_Tennessee'],
  [/\bMcNairy County\b/, 'McNairy_County,_Tennessee'],
  [/\bChester County, Tennessee\b/, 'Chester_County,_Tennessee'],
  [/\bChester County\b/, 'Chester_County,_Tennessee'],
  [/\bHardin County\b/, 'Hardin_County,_Tennessee'],
  [/\bUnion City, Tennessee\b/, 'Union_City,_Tennessee'],
  [/\bUnion City\b/, 'Union_City,_Tennessee'],
  [/\bCorinth, Mississippi\b/, 'Corinth,_Mississippi'],
  [/\bCorinth(?!\s+(?:Methodist|Church))\b/, 'Corinth,_Mississippi'],
  [/\bChampaign County, Illinois\b/, 'Champaign_County,_Illinois'],
  [/\bChampaign County\b/, 'Champaign_County,_Illinois'],
  [/\bKnoxville, Tennessee\b/, 'Knoxville,_Tennessee'],
  [/\bColumbus, Ohio\b/, 'Columbus,_Ohio'],
  [/\bChelsea, Michigan\b/, 'Chelsea,_Michigan'],
  [/\bSmoky Mountains\b/, 'Great_Smoky_Mountains'],
  [/\bWest Tennessee\b/, 'West_Tennessee'],
];

function applyWikiRulesToPlainText(segment: string): string {
  for (const [re, slug] of AUTO_LINK_RULES) {
    const match = re.exec(segment);
    if (!match) continue;
    const matchedText = match[0];
    const before = segment.slice(0, match.index);
    const after = segment.slice(match.index + matchedText.length);
    const leftOut = before ? applyWikiRulesToPlainText(before) : '';
    const rightOut = after ? applyWikiRulesToPlainText(after) : '';
    return `${leftOut}${wikiLink(matchedText, slug)}${rightOut}`;
  }
  return segment;
}

function linkLine(line: string): string {
  const trimmed = line.trim();
  if (!trimmed || /^#{1,3}\s+/.test(trimmed) || /^-{3,}$/.test(trimmed)) {
    return line;
  }
  if (trimmed.startsWith('|') && trimmed.includes('|') && /^\|?[\s:|-]+\|?$/.test(trimmed)) {
    return line;
  }

  // Split around existing markdown links, code spans, and bold spans so we never corrupt them
  const tokenRe =
    /(\*\*\[[^\]]+\]\([^()\s]+(?:\([^()\s]*\)[^()\s]*)*\)\*\*|\[[^\]]+\]\([^()\s]+(?:\([^()\s]*\)[^()\s]*)*\)|`[^`]+`|\*\*[^*]+\*\*)/g;
  const parts = line.split(tokenRe);
  return parts
    .map((part, idx) => {
      if (!part) return part;
      if (idx % 2 === 1) {
        if (part.startsWith('[') || part.startsWith('**[') || part.startsWith('`')) {
          return part;
        }
        // Bold span `**...**`: link any matched topic inside without splitting bold into `****`
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          const inner = part.slice(2, -2);
          // Protect any nested links already inside this bold span
          const nestedRe = /(\[[^\]]+\]\([^()\s]+(?:\([^()\s]*\)[^()\s]*)*\))/g;
          const innerParts = inner.split(nestedRe);
          const rebuilt = innerParts
            .map((ip, j) => (j % 2 === 1 ? ip : applyWikiRulesToPlainText(ip)))
            .join('');
          return `**${rebuilt}**`;
        }
        return part;
      }
      return applyWikiRulesToPlainText(part);
    })
    .join('');
}

/**
 * Strip existing Wikipedia markdown links back to their plain labels (preserving
 * person: and media: links), useful before re-running auto-linking cleanly.
 */
export function stripWikipediaLinks(markdown: string): string {
  return markdown
    .replace(/\*\*\*\*/g, '')
    .replace(
      /\[([^\]]+)\]\(https?:\/\/(?:[a-z]{2,3}\.)?wikipedia\.org\/wiki\/[^()\s]+(?:\([^()\s]*\)[^()\s]*)*\)/g,
      '$1',
    );
}

/**
 * Enrich a Markdown history narrative with verified Wikipedia links for every occurrence
 * of specific counties, towns, historical events, and historical figures (excluding broad
 * US states and countries), preserving person/media links, headings, bold spans, and tables.
 */
export function linkWikipediaTopicsInMarkdown(markdown: string): string {
  return markdown
    .split('\n')
    .map((line) => linkLine(line))
    .join('\n');
}
