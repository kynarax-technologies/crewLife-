export interface DestinationMeta {
  cityLabel: string;
  iataCode: string | null;
  landmarkQuery: string;
  fallbackTitle: string;
}

interface PlaceEntry {
  aliases: string[];
  cityLabel: string;
  iataCode: string;
  landmarkQuery: string;
  fallbackTitle: string;
}

// Curated aviation hubs, layovers, and countries with iconic landmark Wikipedia titles
const PLACE_DICTIONARY: PlaceEntry[] = [
  { aliases: ['doha', 'qatar'], cityLabel: 'Doha', iataCode: 'DOH', landmarkQuery: 'Museum_of_Islamic_Art,_Doha', fallbackTitle: 'Museum of Islamic Art, Doha' },
  { aliases: ['accra', 'ghana'], cityLabel: 'Accra', iataCode: 'ACC', landmarkQuery: 'Black_Star_Gate', fallbackTitle: 'Black Star Gate, Accra' },
  { aliases: ['dubai', 'uae', 'united arab emirates'], cityLabel: 'Dubai', iataCode: 'DXB', landmarkQuery: 'Burj_Khalifa', fallbackTitle: 'Burj Khalifa' },
  { aliases: ['abu dhabi'], cityLabel: 'Abu Dhabi', iataCode: 'AUH', landmarkQuery: 'Sheikh_Zayed_Grand_Mosque', fallbackTitle: 'Sheikh Zayed Grand Mosque' },
  { aliases: ['london', 'united kingdom', 'uk', 'england'], cityLabel: 'London', iataCode: 'LHR', landmarkQuery: 'Big_Ben', fallbackTitle: 'Big Ben, London' },
  { aliases: ['paris', 'france'], cityLabel: 'Paris', iataCode: 'CDG', landmarkQuery: 'Eiffel_Tower', fallbackTitle: 'Eiffel Tower' },
  { aliases: ['istanbul', 'turkey', 'türkiye'], cityLabel: 'Istanbul', iataCode: 'IST', landmarkQuery: 'Hagia_Sophia', fallbackTitle: 'Hagia Sophia' },
  { aliases: ['new york', 'nyc', 'manhattan', 'usa', 'united states'], cityLabel: 'New York', iataCode: 'JFK', landmarkQuery: 'Statue_of_Liberty', fallbackTitle: 'Statue of Liberty' },
  { aliases: ['tokyo', 'japan'], cityLabel: 'Tokyo', iataCode: 'HND', landmarkQuery: 'Tokyo_Tower', fallbackTitle: 'Tokyo Tower' },
  { aliases: ['osaka'], cityLabel: 'Osaka', iataCode: 'KIX', landmarkQuery: 'Osaka_Castle', fallbackTitle: 'Osaka Castle' },
  { aliases: ['singapore'], cityLabel: 'Singapore', iataCode: 'SIN', landmarkQuery: 'Marina_Bay_Sands', fallbackTitle: 'Marina Bay Sands' },
  { aliases: ['rome', 'italy'], cityLabel: 'Rome', iataCode: 'FCO', landmarkQuery: 'Colosseum', fallbackTitle: 'Colosseum, Rome' },
  { aliases: ['milan'], cityLabel: 'Milan', iataCode: 'MXP', landmarkQuery: 'Milan_Cathedral', fallbackTitle: 'Milan Cathedral' },
  { aliases: ['venice'], cityLabel: 'Venice', iataCode: 'VCE', landmarkQuery: 'Grand_Canal_(Venice)', fallbackTitle: 'Grand Canal, Venice' },
  { aliases: ['cairo', 'egypt'], cityLabel: 'Cairo', iataCode: 'CAI', landmarkQuery: 'Great_Pyramid_of_Giza', fallbackTitle: 'Great Pyramid of Giza' },
  { aliases: ['lagos', 'nigeria'], cityLabel: 'Lagos', iataCode: 'LOS', landmarkQuery: 'National_Arts_Theatre', fallbackTitle: 'National Theatre, Lagos' },
  { aliases: ['abuja'], cityLabel: 'Abuja', iataCode: 'ABV', landmarkQuery: 'Aso_Rock', fallbackTitle: 'Aso Rock, Abuja' },
  { aliases: ['nairobi', 'kenya'], cityLabel: 'Nairobi', iataCode: 'NBO', landmarkQuery: 'Kenyatta_International_Convention_Centre', fallbackTitle: 'Nairobi Skyline' },
  { aliases: ['johannesburg', 'south africa'], cityLabel: 'Johannesburg', iataCode: 'JNB', landmarkQuery: 'Nelson_Mandela_Square', fallbackTitle: 'Johannesburg' },
  { aliases: ['cape town'], cityLabel: 'Cape Town', iataCode: 'CPT', landmarkQuery: 'Table_Mountain', fallbackTitle: 'Table Mountain' },
  { aliases: ['bangkok', 'thailand'], cityLabel: 'Bangkok', iataCode: 'BKK', landmarkQuery: 'Grand_Palace', fallbackTitle: 'Grand Palace, Bangkok' },
  { aliases: ['phuket'], cityLabel: 'Phuket', iataCode: 'HKT', landmarkQuery: 'Phang_Nga_Bay', fallbackTitle: 'Phang Nga Bay' },
  { aliases: ['kuala lumpur', 'malaysia'], cityLabel: 'Kuala Lumpur', iataCode: 'KUL', landmarkQuery: 'Petronas_Towers', fallbackTitle: 'Petronas Towers' },
  { aliases: ['mumbai', 'india'], cityLabel: 'Mumbai', iataCode: 'BOM', landmarkQuery: 'Gateway_of_India', fallbackTitle: 'Gateway of India' },
  { aliases: ['delhi', 'new delhi'], cityLabel: 'New Delhi', iataCode: 'DEL', landmarkQuery: 'India_Gate', fallbackTitle: 'India Gate' },
  { aliases: ['manila', 'philippines'], cityLabel: 'Manila', iataCode: 'MNL', landmarkQuery: 'Rizal_Park', fallbackTitle: 'Rizal Park, Manila' },
  { aliases: ['seoul', 'south korea', 'korea'], cityLabel: 'Seoul', iataCode: 'ICN', landmarkQuery: 'N_Seoul_Tower', fallbackTitle: 'N Seoul Tower' },
  { aliases: ['sydney', 'australia'], cityLabel: 'Sydney', iataCode: 'SYD', landmarkQuery: 'Sydney_Opera_House', fallbackTitle: 'Sydney Opera House' },
  { aliases: ['melbourne'], cityLabel: 'Melbourne', iataCode: 'MEL', landmarkQuery: 'Flinders_Street_railway_station', fallbackTitle: 'Melbourne' },
  { aliases: ['toronto', 'canada'], cityLabel: 'Toronto', iataCode: 'YYZ', landmarkQuery: 'CN_Tower', fallbackTitle: 'CN Tower' },
  { aliases: ['los angeles'], cityLabel: 'Los Angeles', iataCode: 'LAX', landmarkQuery: 'Griffith_Observatory', fallbackTitle: 'Griffith Observatory' },
  { aliases: ['san francisco'], cityLabel: 'San Francisco', iataCode: 'SFO', landmarkQuery: 'Golden_Gate_Bridge', fallbackTitle: 'Golden Gate Bridge' },
  { aliases: ['miami'], cityLabel: 'Miami', iataCode: 'MIA', landmarkQuery: 'Miami_Beach,_Florida', fallbackTitle: 'Miami Beach' },
  { aliases: ['washington'], cityLabel: 'Washington', iataCode: 'IAD', landmarkQuery: 'United_States_Capitol', fallbackTitle: 'US Capitol' },
  { aliases: ['chicago'], cityLabel: 'Chicago', iataCode: 'ORD', landmarkQuery: 'Cloud_Gate', fallbackTitle: 'Cloud Gate, Chicago' },
  { aliases: ['zurich', 'switzerland'], cityLabel: 'Zurich', iataCode: 'ZRH', landmarkQuery: 'Grossmünster', fallbackTitle: 'Zurich' },
  { aliases: ['geneva'], cityLabel: 'Geneva', iataCode: 'GVA', landmarkQuery: 'Jet_d\'Eau', fallbackTitle: 'Jet d\'Eau, Geneva' },
  { aliases: ['frankfurt', 'germany'], cityLabel: 'Frankfurt', iataCode: 'FRA', landmarkQuery: 'Römer_(Frankfurt)', fallbackTitle: 'Frankfurt' },
  { aliases: ['munich'], cityLabel: 'Munich', iataCode: 'MUC', landmarkQuery: 'New_Town_Hall_(Munich)', fallbackTitle: 'Munich' },
  { aliases: ['berlin'], cityLabel: 'Berlin', iataCode: 'BER', landmarkQuery: 'Brandenburg_Gate', fallbackTitle: 'Brandenburg Gate' },
  { aliases: ['amsterdam', 'netherlands'], cityLabel: 'Amsterdam', iataCode: 'AMS', landmarkQuery: 'Canals_of_Amsterdam', fallbackTitle: 'Amsterdam Canals' },
  { aliases: ['madrid', 'spain'], cityLabel: 'Madrid', iataCode: 'MAD', landmarkQuery: 'Royal_Palace_of_Madrid', fallbackTitle: 'Royal Palace, Madrid' },
  { aliases: ['barcelona'], cityLabel: 'Barcelona', iataCode: 'BCN', landmarkQuery: 'Sagrada_Família', fallbackTitle: 'Sagrada Família' },
  { aliases: ['lisbon', 'portugal'], cityLabel: 'Lisbon', iataCode: 'LIS', landmarkQuery: 'Belém_Tower', fallbackTitle: 'Belém Tower' },
  { aliases: ['athens', 'greece'], cityLabel: 'Athens', iataCode: 'ATH', landmarkQuery: 'Parthenon', fallbackTitle: 'Parthenon, Athens' },
  { aliases: ['maldives', 'male', 'malé'], cityLabel: 'Maldives', iataCode: 'MLE', landmarkQuery: 'Maldives', fallbackTitle: 'Maldives' },
  { aliases: ['bali', 'denpasar', 'indonesia'], cityLabel: 'Bali', iataCode: 'DPS', landmarkQuery: 'Tanah_Lot', fallbackTitle: 'Tanah Lot, Bali' },
  { aliases: ['jakarta'], cityLabel: 'Jakarta', iataCode: 'CGK', landmarkQuery: 'National_Monument_(Indonesia)', fallbackTitle: 'National Monument' },
  { aliases: ['hong kong'], cityLabel: 'Hong Kong', iataCode: 'HKG', landmarkQuery: 'Victoria_Harbour', fallbackTitle: 'Victoria Harbour' },
  { aliases: ['beijing', 'china'], cityLabel: 'Beijing', iataCode: 'PEK', landmarkQuery: 'Forbidden_City', fallbackTitle: 'Forbidden City' },
  { aliases: ['shanghai'], cityLabel: 'Shanghai', iataCode: 'PVG', landmarkQuery: 'The_Bund', fallbackTitle: 'The Bund, Shanghai' },
  { aliases: ['riyadh', 'saudi arabia'], cityLabel: 'Riyadh', iataCode: 'RUH', landmarkQuery: 'Kingdom_Centre', fallbackTitle: 'Kingdom Centre' },
  { aliases: ['jeddah'], cityLabel: 'Jeddah', iataCode: 'JED', landmarkQuery: 'King_Fahd\'s_Fountain', fallbackTitle: 'Jeddah' },
  { aliases: ['muscat', 'oman'], cityLabel: 'Muscat', iataCode: 'MCT', landmarkQuery: 'Sultan_Qaboos_Grand_Mosque', fallbackTitle: 'Sultan Qaboos Mosque' },
  { aliases: ['bahrain', 'manama'], cityLabel: 'Bahrain', iataCode: 'BAH', landmarkQuery: 'Bahrain_World_Trade_Center', fallbackTitle: 'Bahrain' },
  { aliases: ['kuwait'], cityLabel: 'Kuwait', iataCode: 'KWI', landmarkQuery: 'Kuwait_Towers', fallbackTitle: 'Kuwait Towers' },
  { aliases: ['amman', 'jordan'], cityLabel: 'Amman', iataCode: 'AMM', landmarkQuery: 'Petra', fallbackTitle: 'Petra, Jordan' },
  { aliases: ['addis ababa', 'ethiopia'], cityLabel: 'Addis Ababa', iataCode: 'ADD', landmarkQuery: 'Holy_Trinity_Cathedral,_Addis_Ababa', fallbackTitle: 'Addis Ababa' },
  { aliases: ['kigali', 'rwanda'], cityLabel: 'Kigali', iataCode: 'KGL', landmarkQuery: 'Kigali_Convention_Centre', fallbackTitle: 'Kigali' },
  { aliases: ['casablanca', 'morocco'], cityLabel: 'Casablanca', iataCode: 'CMN', landmarkQuery: 'Hassan_II_Mosque', fallbackTitle: 'Hassan II Mosque' },
  { aliases: ['marrakech', 'marrakesh'], cityLabel: 'Marrakech', iataCode: 'RAK', landmarkQuery: 'Koutoubia_Mosque', fallbackTitle: 'Marrakech' },
  { aliases: ['sao paulo', 'são paulo', 'brazil'], cityLabel: 'São Paulo', iataCode: 'GRU', landmarkQuery: 'Paulista_Avenue', fallbackTitle: 'São Paulo' },
  { aliases: ['rio', 'rio de janeiro'], cityLabel: 'Rio de Janeiro', iataCode: 'GIG', landmarkQuery: 'Christ_the_Redeemer_(statue)', fallbackTitle: 'Christ the Redeemer' },
  { aliases: ['mexico city', 'mexico'], cityLabel: 'Mexico City', iataCode: 'MEX', landmarkQuery: 'Angel_of_Independence', fallbackTitle: 'Mexico City' },
  { aliases: ['vienna', 'austria'], cityLabel: 'Vienna', iataCode: 'VIE', landmarkQuery: 'Schönbrunn_Palace', fallbackTitle: 'Schönbrunn Palace' },
  { aliases: ['prague', 'czech'], cityLabel: 'Prague', iataCode: 'PRG', landmarkQuery: 'Charles_Bridge', fallbackTitle: 'Charles Bridge' },
  { aliases: ['dublin', 'ireland'], cityLabel: 'Dublin', iataCode: 'DUB', landmarkQuery: 'Ha\'penny_Bridge', fallbackTitle: 'Dublin' },
  { aliases: ['manchester'], cityLabel: 'Manchester', iataCode: 'MAN', landmarkQuery: 'Manchester_Town_Hall', fallbackTitle: 'Manchester' },
  { aliases: ['edinburgh', 'scotland'], cityLabel: 'Edinburgh', iataCode: 'EDI', landmarkQuery: 'Edinburgh_Castle', fallbackTitle: 'Edinburgh Castle' },
  { aliases: ['brussels', 'belgium'], cityLabel: 'Brussels', iataCode: 'BRU', landmarkQuery: 'Grand-Place', fallbackTitle: 'Grand-Place, Brussels' },
  { aliases: ['copenhagen', 'denmark'], cityLabel: 'Copenhagen', iataCode: 'CPH', landmarkQuery: 'Nyhavn', fallbackTitle: 'Nyhavn, Copenhagen' },
  { aliases: ['stockholm', 'sweden'], cityLabel: 'Stockholm', iataCode: 'ARN', landmarkQuery: 'Stockholm_City_Hall', fallbackTitle: 'Stockholm' },
  { aliases: ['oslo', 'norway'], cityLabel: 'Oslo', iataCode: 'OSL', landmarkQuery: 'Oslo_Opera_House', fallbackTitle: 'Oslo Opera House' },
  { aliases: ['auckland', 'new zealand'], cityLabel: 'Auckland', iataCode: 'AKL', landmarkQuery: 'Sky_Tower_(Auckland)', fallbackTitle: 'Sky Tower, Auckland' },
  { aliases: ['seychelles'], cityLabel: 'Seychelles', iataCode: 'SEZ', landmarkQuery: 'Seychelles', fallbackTitle: 'Seychelles' },
  { aliases: ['mauritius'], cityLabel: 'Mauritius', iataCode: 'MRU', landmarkQuery: 'Le_Morne_Brabant', fallbackTitle: 'Le Morne, Mauritius' },
  { aliases: ['zanzibar', 'tanzania'], cityLabel: 'Zanzibar', iataCode: 'ZNZ', landmarkQuery: 'Stone_Town', fallbackTitle: 'Stone Town, Zanzibar' },
];

export function resolveDestinationMeta(rawDestination: string): DestinationMeta {
  const cleaned = rawDestination.trim();
  if (!cleaned) {
    return {
      cityLabel: 'Destination',
      iataCode: null,
      landmarkQuery: '',
      fallbackTitle: 'Destination',
    };
  }

  // First extract a friendly city label (e.g., "Accra, Ghana" -> "Accra")
  const primaryPart = cleaned.split(/[,/–—-]/)[0]?.trim() || cleaned;
  const lowerFull = cleaned.toLowerCase();
  const lowerPrimary = primaryPart.toLowerCase();

  // Check exact match on primary city/part first
  const primaryHit = PLACE_DICTIONARY.find((entry) =>
    entry.aliases.some((alias) => lowerPrimary === alias),
  );
  if (primaryHit) {
    return {
      cityLabel: primaryHit.cityLabel,
      iataCode: primaryHit.iataCode,
      landmarkQuery: primaryHit.landmarkQuery,
      fallbackTitle: primaryHit.fallbackTitle,
    };
  }

  // Otherwise check whole-word / phrase boundary match on the full destination text
  const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const fullHit = PLACE_DICTIONARY.find((entry) =>
    entry.aliases.some((alias) => {
      const pattern = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRegex(alias)}(?:$|[^\\p{L}\\p{N}])`, 'u');
      return pattern.test(lowerFull);
    }),
  );
  if (fullHit) {
    return {
      cityLabel: primaryPart.length <= 22 ? primaryPart : fullHit.cityLabel,
      iataCode: fullHit.iataCode,
      landmarkQuery: fullHit.landmarkQuery,
      fallbackTitle: fullHit.fallbackTitle,
    };
  }

  // Fallback: extract any explicit 3-letter uppercase IATA code like "Accra (ACC)"
  const codeMatch = cleaned.match(/\(([A-Z]{3})\)/);
  const querySafe = primaryPart.replace(/\s+/g, '_');

  return {
    cityLabel: primaryPart,
    iataCode: codeMatch ? codeMatch[1] : null,
    landmarkQuery: querySafe,
    fallbackTitle: primaryPart,
  };
}

export function resolveOriginFromCountry(country: string): {
  cityLabel: string;
  iataCode: string | null;
} {
  const trimmed = country.trim();
  if (!trimmed) {
    return { cityLabel: 'Home', iataCode: null };
  }
  const meta = resolveDestinationMeta(trimmed);
  return {
    cityLabel: meta.cityLabel,
    iataCode: meta.iataCode,
  };
}

// Strict SSRF/XSS allowlist: only HTTPS Wikimedia thumbnail URLs are accepted
export function isAllowedLandmarkUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'upload.wikimedia.org' || host.endsWith('.wikimedia.org');
  } catch {
    return false;
  }
}
