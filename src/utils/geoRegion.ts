import { RealIpInfo, ServerContinent, SupportedLanguage } from '../types/vpn';

const LANG_STORAGE_KEY = 'zenopass_lang';

const SUPPORTED_LANGUAGE_CODES: readonly SupportedLanguage[] = [
  'en',
  'es',
  'fr',
  'de',
  'ar',
  'ja',
  'zh',
  'pt',
  'hi',
  'ko',
  'tr',
  'ru',
  'it',
  'id',
  'ur',
];

const MEA_COUNTRY_CODES = new Set([
  'TR', 'AE', 'SA', 'QA', 'KW', 'OM', 'BH', 'JO', 'LB', 'IL', 'PS', 'IQ', 'IR', 'YE', 'SY',
  'EG', 'ZA', 'NG', 'KE', 'MA', 'DZ', 'TN', 'GH', 'ET', 'TZ', 'UG', 'SN', 'CM', 'CI', 'AO',
  'SD', 'LY', 'ZW', 'ZM', 'BW', 'NA', 'MU', 'RW', 'CY', 'AZ', 'GE', 'AM',
]);

const AMERICAS_COUNTRY_CODES = new Set([
  'US', 'CA', 'MX', 'BR', 'AR', 'CL', 'CO', 'PE', 'VE', 'EC', 'UY', 'PY', 'BO', 'CR', 'PA',
  'GT', 'HN', 'SV', 'NI', 'DO', 'CU', 'PR', 'JM', 'TT', 'BS', 'BB', 'BZ',
]);

const APAC_COUNTRY_CODES = new Set([
  'SG', 'JP', 'IN', 'KR', 'AU', 'NZ', 'CN', 'HK', 'TW', 'TH', 'VN', 'ID', 'MY', 'PH', 'PK',
  'BD', 'LK', 'NP', 'MM', 'KH', 'LA', 'MN', 'KZ', 'UZ', 'FJ', 'PG',
]);

const EUROPE_COUNTRY_CODES = new Set([
  'DE', 'NL', 'GB', 'UK', 'CH', 'FR', 'SE', 'IT', 'ES', 'PT', 'PL', 'NO', 'DK', 'FI', 'BE',
  'AT', 'IE', 'CZ', 'GR', 'RO', 'HU', 'BG', 'UA', 'RS', 'HR', 'SK', 'SI', 'LT', 'LV', 'EE',
  'IS', 'LU', 'MT', 'MD', 'AL', 'MK', 'BA', 'ME', 'BY',
]);

const MEA_TIMEZONE_KEYWORDS = [
  'Istanbul',
  'Dubai',
  'Riyadh',
  'Qatar',
  'Kuwait',
  'Bahrain',
  'Muscat',
  'Amman',
  'Beirut',
  'Jerusalem',
  'Tel_Aviv',
  'Tehran',
  'Baghdad',
  'Aden',
  'Damascus',
  'Gaza',
  'Hebron',
  'Nicosia',
  'Baku',
  'Tbilisi',
  'Yerevan',
  'Cairo',
  'Johannesburg',
  'Nairobi',
  'Lagos',
  'Casablanca',
];

export function isSupportedLanguage(code: string): code is SupportedLanguage {
  return (SUPPORTED_LANGUAGE_CODES as readonly string[]).includes(code);
}

export function detectLocalContinentHint(
  realIpInfo?: RealIpInfo | null,
  timeZoneOverride?: string
): ServerContinent {
  const countryCode = realIpInfo?.countryCode?.trim().toUpperCase();
  if (countryCode) {
    if (MEA_COUNTRY_CODES.has(countryCode)) return 'Middle East & Africa';
    if (AMERICAS_COUNTRY_CODES.has(countryCode)) return 'Americas';
    if (APAC_COUNTRY_CODES.has(countryCode)) return 'Asia-Pacific';
    if (EUROPE_COUNTRY_CODES.has(countryCode)) return 'Europe';
  }

  let tz = (timeZoneOverride || realIpInfo?.timezone || '').trim();
  if (!tz) {
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
      tz = '';
    }
  }

  // Check Middle East & Africa BEFORE generic Asia/ and Europe/ prefixes
  if (
    tz.startsWith('Africa/') ||
    MEA_TIMEZONE_KEYWORDS.some((kw) => tz.includes(kw))
  ) {
    return 'Middle East & Africa';
  }

  if (
    tz.startsWith('America/') ||
    tz.startsWith('US/') ||
    tz.startsWith('Canada/') ||
    tz.startsWith('Brazil/') ||
    tz.startsWith('Mexico/')
  ) {
    return 'Americas';
  }

  if (
    tz.startsWith('Asia/') ||
    tz.startsWith('Australia/') ||
    tz.startsWith('Pacific/') ||
    tz.startsWith('Indian/')
  ) {
    return 'Asia-Pacific';
  }

  return 'Europe';
}

export function detectClientOriginCoords(realIpInfo?: RealIpInfo | null): {
  x: number;
  y: number;
  label: string;
} {
  const continent = detectLocalContinentHint(realIpInfo);
  const label = realIpInfo?.city && !realIpInfo.isLocalNetwork
    ? `${realIpInfo.city}`
    : 'Your Device';

  switch (continent) {
    case 'Americas':
      return { x: 205, y: 132, label };
    case 'Middle East & Africa':
      return { x: 472, y: 176, label };
    case 'Asia-Pacific':
      return { x: 615, y: 175, label };
    default:
      return { x: 392, y: 108, label };
  }
}

export function detectPreferredLanguage(navigatorLanguages?: readonly string[]): SupportedLanguage {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && isSupportedLanguage(saved)) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }

  const candidates: string[] = [];
  if (navigatorLanguages && navigatorLanguages.length > 0) {
    candidates.push(...navigatorLanguages);
  } else if (typeof navigator !== 'undefined') {
    if (Array.isArray(navigator.languages)) {
      candidates.push(...navigator.languages);
    }
    if (navigator.language) {
      candidates.push(navigator.language);
    }
  }

  for (const raw of candidates) {
    const normalized = raw.trim().toLowerCase();
    if (!normalized) continue;
    if (isSupportedLanguage(normalized)) return normalized;
    const base = normalized.split(/[-_]/)[0];
    if (base === 'in') return 'id'; // Legacy Indonesian locale tag
    if (isSupportedLanguage(base)) return base;
  }

  return 'en';
}

export function savePreferredLanguage(lang: SupportedLanguage): void {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
}
