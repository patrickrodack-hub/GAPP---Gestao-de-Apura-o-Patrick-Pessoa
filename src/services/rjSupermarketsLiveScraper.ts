import type {
  FlvSubdivision,
  PerishableCategoryId,
  PerishableChainPriceMeta,
  PerishableProductItem,
  PerishableTvPromoOffer,
} from '../types/perishablesQuotes.js';

export interface LiveChainHealth {
  chainId: string;
  chainName: string;
  mode: 'LIVE_API' | 'MANUAL_ONLY';
  status: 'ONLINE' | 'NO_OFFERS' | 'ERROR' | 'MANUAL_ONLY';
  matchedCount: number;
  promosFound: number;
  endpointLabel: string;
}

export interface LiveSyncResponse {
  syncedProducts: PerishableProductItem[];
  activePromosCount: number;
  updatedPricesCount: number;
  timestamp: string;
  timestampIso: string;
  latencyMs: number;
  verifiedSources: string[];
  auditHash: string;
  liveChains: LiveChainHealth[];
  categorySynced?: PerishableCategoryId | 'ALL';
}

interface RawLiveOffer {
  chainId: string;
  chainName: string;
  title: string;
  pricePerTargetUnit: number;
  listPricePerTargetUnit?: number;
  rawUnit: string;
  sourceUrl?: string;
  isPromo: boolean;
  promoLabel?: string;
  promoChannel?: 'ENCARTE' | 'CLUBE' | 'LAMINA' | 'REDES' | 'TV';
  promoValidity?: string;
  score: number;
}

interface ProductMatchSpec {
  queries: string[];
  mustIncludeAny?: string[];
  mustIncludeAll?: string[];
  exclude?: string[];
  prefer?: string[];
  expectedPack?: '1L' | '500g' | '800g' | '250g' | '200g' | '30un' | '20un' | '12un' | '1kg' | 'unit';
  minPrice?: number;
  maxPrice?: number;
}

const REQUEST_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'application/json, text/html;q=0.9, */*;q=0.8',
  'Accept-Language': 'pt-BR,pt;q=0.9',
};

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

const VTEX_CHAINS: Array<{
  chainId: string;
  chainName: string;
  apiBase: string;
  publicBase: string;
  endpointLabel: string;
}> = [
  {
    chainId: 'prezunic',
    chainName: 'Prezunic (Cencosud)',
    apiBase: 'https://www.prezunic.com.br',
    publicBase: 'https://www.prezunic.com.br',
    endpointLabel: 'API Oficial Prezunic RJ (VTEX)',
  },
  {
    chainId: 'atacadao',
    chainName: 'Atacadão (Carrefour RJ)',
    apiBase: 'https://www.atacadao.com.br',
    publicBase: 'https://www.atacadao.com.br',
    endpointLabel: 'API Oficial Atacadão RJ (VTEX)',
  },
  {
    chainId: 'zona_sul',
    chainName: 'Supermercados Zona Sul',
    apiBase: 'https://zonasul.vtexcommercestable.com.br',
    publicBase: 'https://www.zonasul.com.br',
    endpointLabel: 'API Oficial Zona Sul RJ (VTEX)',
  },
  {
    chainId: 'hortifruti',
    chainName: 'Hortifruti Natural da Terra',
    apiBase: 'https://www.hortifruti.com.br',
    publicBase: 'https://www.hortifruti.com.br',
    endpointLabel: 'API Oficial Hortifruti RJ (VTEX)',
  },
];

const MANUAL_ONLY_CHAINS: Array<{ chainId: string; chainName: string }> = [
  { chainId: 'supermarket', chainName: 'Rede Supermarket RJ' },
  { chainId: 'economia', chainName: 'Supermercados Rede Economia' },
  { chainId: 'dom_atacadista', chainName: 'Dom Atacadista' },
  { chainId: 'assai', chainName: 'Assaí Atacadista RJ' },
  { chainId: 'princesa', chainName: 'Supermercados Princesa' },
  { chainId: 'multi_market', chainName: 'Rede Multi Market RJ' },
];

const GLOBAL_NOISE_WORDS = [
  'racao',
  'petisco',
  'bifinho',
  'biscoito',
  'salgadinho',
  'sopa',
  'caldo',
  'tempero',
  'molho',
  'sazon',
  'knorr',
  'empanado',
  'nuggets',
  'tekito',
  'hamburguer',
  'lasanha',
  'pizza',
  'torta',
  'pastel',
  'coxinha',
  'espetinho',
  'vapza',
  'sache',
  'pate',
  'dog',
  'gato',
  'caes',
  'recheado',
  'sanduiche',
  'wrap',
  'salada',
  'escondidinho',
  'strogonoff',
  'yakisoba',
  'batata palha',
  'batata frita',
  'chips',
  'suco',
  'nectar',
  'refrigerante',
  'bala',
  'chiclete',
  'iogurte',
  'sobremesa',
  'sorvete',
  'bolo',
  'doce de',
  'geleia',
  'sabonete',
  'shampoo',
  'detergente',
  'cerveja',
  'vinho',
  'champagne',
  'macarrao',
  'miojo',
  'arroz',
  'feijoada pronta',
  'farofa',
  'pao de',
  'bife vegetal',
  'vegano',
  'plant',
  'incriveis',
  'kibe',
  'almondega',
  'enroladinho',
  'bolinho',
  'croquete',
  'quibe',
  'pet ',
];

function normalizeText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9.,/ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseBRLString(raw: string | number | null | undefined): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  if (!raw) return 0;
  const cleaned = String(raw)
    .replace(/\u00A0/g, ' ')
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num > 0 ? Number(num.toFixed(2)) : 0;
}

/**
 * Extrai o peso em kg de um título de produto (ex: "1kg", "800g", "1,5kg", "500 g", "3 kg").
 */
function extractWeightKgFromTitle(title: string): number | null {
  const norm = normalizeText(title);

  // Evita confundir "12x1l" ou "caixa 18kg" com unidade simples
  const multiPack = norm.match(/\b(\d+)\s*x\s*(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)\b/);
  if (multiPack) {
    const qty = parseInt(multiPack[1], 10);
    const amount = parseFloat(multiPack[2].replace(',', '.'));
    const u = multiPack[3];
    if (qty > 0 && amount > 0) {
      if (u === 'kg' || u === 'l') return qty * amount;
      if (u === 'g' || u === 'ml') return (qty * amount) / 1000;
    }
  }

  const kgMatch = norm.match(/\b(\d+(?:[.,]\d+)?)\s*(?:kg|kilo|quilo)s?\b/);
  if (kgMatch) {
    const val = parseFloat(kgMatch[1].replace(',', '.'));
    if (val > 0 && val <= 25) return val;
  }

  const gMatch = norm.match(/\b(\d{2,4})\s*(?:g|gr|gramas)\b/);
  if (gMatch) {
    const val = parseFloat(gMatch[1]);
    if (val >= 50 && val <= 5000) return val / 1000;
  }

  return null;
}

function isMultiPackBox(title: string): boolean {
  const norm = normalizeText(title);
  return /\b(caixa|fardo|pack|kit|display|atacado\s+c\/)\b/.test(norm) || /\b(6|12|18|24)\s*x\s*1\s*l\b/.test(norm);
}

/**
 * Regras precisas de busca e validação por produto para garantir máxima fidelidade
 * entre o corte/item da tabela e o SKU real encontrado nos supermercados do RJ.
 */
const PRODUCT_MATCH_SPECS: Record<string, ProductMatchSpec> = {
  // 1. CORTE DE FRANGO
  'frango-peito-osso': {
    queries: ['peito de frango'],
    mustIncludeAll: ['peito', 'frango'],
    exclude: ['file', 'desossado', 'desossada', 'sem osso', 's/ osso', 's/osso', 'sassami', 'desfiado', 'congelado', 'congelada', 'defumado', 'peru', 'chester', 'temperado', 'cubos', 'tiras'],
    prefer: ['com osso', 'c/ osso', 'resfriado', 'resfriada', 'quilo', 'kg'],
    minPrice: 6,
    maxPrice: 32,
  },
  'frango-file-peito': {
    queries: ['file de peito de frango'],
    mustIncludeAll: ['file', 'peito', 'frango'],
    exclude: ['congelado', 'congelada', 'iqf', 'desfiado', 'temperado', 'sassami', 'cubos', 'tiras', 'strogonoff', 'empanado', 'org'],
    prefer: ['resfriado', 'resfriada', 'sem pele', 'bandeja', '1kg'],
    minPrice: 12,
    maxPrice: 45,
  },
  'frango-coxa-sobrecoxa': {
    queries: ['coxa e sobrecoxa de frango', 'coxa com sobrecoxa'],
    mustIncludeAll: ['coxa', 'sobrecoxa'],
    exclude: ['file', 'desossada', 'desossado', 'congelada', 'congelado', 'temperada', 'temperado', 'espetinho'],
    prefer: ['resfriada', 'resfriado', 'granel', 'quilo'],
    minPrice: 5.5,
    maxPrice: 28,
  },
  'frango-file-coxa': {
    queries: ['file de coxa e sobrecoxa'],
    mustIncludeAll: ['file', 'coxa'],
    exclude: ['congelada', 'congelado', 'temperada', 'temperado', 'espetinho'],
    prefer: ['resfriado', 'resfriada', 'sobrecoxa', 'desossado'],
    minPrice: 11,
    maxPrice: 42,
  },
  'frango-asa-tulipa': {
    queries: ['meio da asa frango', 'asa de frango'],
    mustIncludeAll: ['asa'],
    mustIncludeAny: ['frango', 'tulipa', 'meio da asa', 'drumet'],
    exclude: ['congelada', 'congelado', 'temperada', 'temperado'],
    prefer: ['resfriada', 'resfriado', 'tulipa', 'meio da asa'],
    minPrice: 10,
    maxPrice: 42,
  },
  'frango-coracao': {
    queries: ['coracao de frango'],
    mustIncludeAll: ['coracao', 'frango'],
    exclude: ['congelado', 'congelada', 'temperado', 'espetinho', 'alcatra'],
    prefer: ['resfriado', 'bandeja', 'granel'],
    minPrice: 16,
    maxPrice: 55,
  },
  'frango-moela': {
    queries: ['moela de frango'],
    mustIncludeAll: ['moela', 'frango'],
    exclude: ['congelada', 'congelado'],
    prefer: ['resfriada', 'resfriado', 'limpa'],
    minPrice: 6,
    maxPrice: 28,
  },
  'frango-inteiro': {
    queries: ['frango inteiro resfriado', 'frango inteiro'],
    mustIncludeAll: ['frango', 'inteiro'],
    exclude: ['congelado', 'defumado', 'assado', 'caipira', 'organico', 'temperado', 'chester', 'fiesta'],
    prefer: ['resfriado', 'miudos'],
    minPrice: 5.5,
    maxPrice: 24,
  },
  'frango-peito-osso-cong': {
    queries: ['peito de frango congelado', 'peito de frango com osso congelado'],
    mustIncludeAll: ['peito', 'frango'],
    mustIncludeAny: ['congelad', 'cong '],
    exclude: ['file', 'desossado', 'desossada', 'sem osso', 's/ osso', 's/osso', 'sassami', 'desfiado', 'empanado', 'temperado', 'cubos', 'tiras'],
    prefer: ['com osso', 'c/ osso', '1kg'],
    minPrice: 6,
    maxPrice: 28,
  },
  'frango-file-peito-cong': {
    queries: ['file de peito de frango congelado 1kg', 'file de peito congelado'],
    mustIncludeAll: ['file', 'peito', 'frango'],
    mustIncludeAny: ['congelad', 'iqf', 'zip', '1kg'],
    exclude: ['resfriado', 'resfriada', 'temperado', 'empanado', 'desfiado', 'sassami', 'cubos', 'tiras'],
    prefer: ['congelado', '1kg', 'iqf'],
    minPrice: 11,
    maxPrice: 38,
  },
  'frango-coxa-sobre-cong': {
    queries: ['coxa e sobrecoxa congelada', 'coxa com sobrecoxa congelada'],
    mustIncludeAll: ['coxa', 'sobrecoxa', 'congelad'],
    exclude: ['file', 'desossada', 'desossado', 'temperada', 'espetinho'],
    prefer: ['1kg', 'dorso', 'congelada'],
    minPrice: 5,
    maxPrice: 22,
  },
  'frango-file-coxa-cong': {
    queries: ['file de coxa congelado', 'file de coxa e sobrecoxa congelado'],
    mustIncludeAll: ['file', 'coxa', 'congelad'],
    exclude: ['temperada', 'temperado', 'espetinho'],
    prefer: ['sobrecoxa', '1kg', 'desossad'],
    minPrice: 10,
    maxPrice: 38,
  },
  'frango-asa-tulipa-cong': {
    queries: ['meio da asa congelado', 'asa de frango congelada'],
    mustIncludeAll: ['asa', 'congelad'],
    exclude: ['temperada', 'temperado', 'picante'],
    prefer: ['tulipa', 'meio da asa', '1kg'],
    minPrice: 10,
    maxPrice: 38,
  },
  'frango-coracao-cong': {
    queries: ['coracao de frango congelado'],
    mustIncludeAll: ['coracao', 'frango', 'congelad'],
    exclude: ['temperado', 'espetinho', 'alcatra'],
    prefer: ['1kg', 'congelado'],
    minPrice: 15,
    maxPrice: 50,
  },
  'frango-moela-cong': {
    queries: ['moela de frango congelada'],
    mustIncludeAll: ['moela', 'frango', 'congelad'],
    prefer: ['1kg', 'limpa'],
    minPrice: 5.5,
    maxPrice: 25,
  },
  'frango-passarinho-cong': {
    queries: ['frango a passarinho'],
    mustIncludeAll: ['frango', 'passarinho'],
    exclude: ['empanado'],
    prefer: ['congelado', 'temperado', '1kg'],
    minPrice: 6,
    maxPrice: 28,
  },
  'frango-sobrecoxa-desoss-cong': {
    queries: ['sobrecoxa desossada congelada', 'file de sobrecoxa congelado'],
    mustIncludeAll: ['sobrecoxa'],
    mustIncludeAny: ['desossad', 'file', 'sem osso'],
    exclude: ['temperad', 'espetinho'],
    prefer: ['congelad', '1kg'],
    minPrice: 10,
    maxPrice: 38,
  },
  'frango-inteiro-cong': {
    queries: ['frango inteiro congelado'],
    mustIncludeAll: ['frango', 'inteiro', 'congelad'],
    exclude: ['temperado', 'chester', 'fiesta', 'peru', 'organico', 'caipira'],
    prefer: ['miudos', 'congelado'],
    minPrice: 5,
    maxPrice: 22,
  },

  // 2. CORTE DE CARNE SECA
  'seca-dianteiro': {
    queries: ['carne seca dianteiro'],
    mustIncludeAll: ['carne seca'],
    mustIncludeAny: ['dianteiro', 'diant'],
    exclude: ['desfiada', 'traseiro', 'ponta de agulha'],
    minPrice: 22,
    maxPrice: 80,
  },
  'seca-traseiro': {
    queries: ['carne seca traseiro'],
    mustIncludeAll: ['carne seca'],
    mustIncludeAny: ['traseiro', 'tras', 'coxao'],
    exclude: ['desfiada', 'dianteiro'],
    minPrice: 28,
    maxPrice: 95,
  },
  'seca-ponta-agulha': {
    queries: ['carne seca ponta de agulha', 'carne seca pa'],
    mustIncludeAll: ['carne seca'],
    mustIncludeAny: ['ponta', 'agulha', ' pa '],
    exclude: ['desfiada'],
    minPrice: 20,
    maxPrice: 75,
  },
  'jerked-beef-traseiro': {
    queries: ['jerked beef traseiro'],
    mustIncludeAny: ['jerked', 'carne seca'],
    mustIncludeAll: ['traseiro'],
    exclude: ['desfiada', 'dianteiro'],
    minPrice: 25,
    maxPrice: 90,
  },
  'carne-seca-desfiada-500g': {
    queries: ['carne seca desfiada 500g', 'carne seca desfiada'],
    mustIncludeAll: ['carne seca', 'desfiada'],
    expectedPack: '500g',
    minPrice: 15,
    maxPrice: 60,
  },

  // 3. MIUDO BOVINO
  'miudo-figado': {
    queries: ['figado bovino'],
    mustIncludeAll: ['figado', 'bovino'],
    exclude: ['frango', 'suino', 'ave', 'pate'],
    minPrice: 8,
    maxPrice: 35,
  },
  'miudo-bucho-dobradinha': {
    queries: ['bucho bovino', 'dobradinha bovina'],
    mustIncludeAny: ['bucho', 'dobradinha'],
    exclude: ['feijoada', 'pronta'],
    minPrice: 10,
    maxPrice: 40,
  },
  'miudo-rabada': {
    queries: ['rabada bovina', 'rabo bovino'],
    mustIncludeAny: ['rabada', 'rabo bovino'],
    exclude: ['suino', 'porco', 'salgado'],
    minPrice: 22,
    maxPrice: 75,
  },
  'miudo-coracao': {
    queries: ['coracao bovino'],
    mustIncludeAll: ['coracao', 'bovino'],
    exclude: ['frango', 'alcatra'],
    minPrice: 10,
    maxPrice: 40,
  },
  'miudo-lingua': {
    queries: ['lingua bovina'],
    mustIncludeAll: ['lingua', 'bovina'],
    minPrice: 15,
    maxPrice: 55,
  },
  'miudo-mocoto': {
    queries: ['mocoto bovino'],
    mustIncludeAll: ['mocoto'],
    exclude: ['geleia', 'doce', 'caldo'],
    minPrice: 7,
    maxPrice: 32,
  },
  'miudo-rim': {
    queries: ['rim bovino'],
    mustIncludeAll: ['rim', 'bovino'],
    minPrice: 7,
    maxPrice: 32,
  },

  // 4. SUINO SALGADO
  'suino-costela-salgada': {
    queries: ['costela suina salgada', 'costelinha salgada'],
    mustIncludeAny: ['costela', 'costelinha'],
    mustIncludeAll: ['salgad'],
    exclude: ['bovina'],
    minPrice: 18,
    maxPrice: 65,
  },
  'suino-bacon-manta': {
    queries: ['bacon manta', 'bacon pedaco'],
    mustIncludeAll: ['bacon'],
    exclude: ['cubos', 'fatiado', 'picado', 'paleta', 'salgadinho', 'batata'],
    prefer: ['manta', 'pedaco', 'defumado'],
    minPrice: 18,
    maxPrice: 70,
  },
  'suino-bacon-cubos': {
    queries: ['bacon em cubos'],
    mustIncludeAll: ['bacon', 'cubo'],
    minPrice: 20,
    maxPrice: 75,
  },
  'suino-lombo-salgado': {
    queries: ['lombo suino salgado', 'lombo salgado'],
    mustIncludeAll: ['lombo', 'salgado'],
    minPrice: 18,
    maxPrice: 65,
  },
  'suino-orelha-salgada': {
    queries: ['orelha suina salgada', 'orelha de porco salgada'],
    mustIncludeAll: ['orelha'],
    mustIncludeAny: ['suin', 'porco', 'salgad'],
    minPrice: 9,
    maxPrice: 40,
  },
  'suino-pe-salgado': {
    queries: ['pe suino salgado', 'pe de porco salgado'],
    mustIncludeAll: ['salgad'],
    mustIncludeAny: ['pe suino', 'pe de porco', 'pes suinos'],
    minPrice: 8,
    maxPrice: 38,
  },
  'suino-rabo-salgado': {
    queries: ['rabo suino salgado', 'rabo de porco salgado'],
    mustIncludeAll: ['rabo'],
    mustIncludeAny: ['suin', 'porco', 'salgad'],
    minPrice: 12,
    maxPrice: 50,
  },

  // 5. CHARQUE / CARNE SECA
  'charque-dianteiro-especial': {
    queries: ['charque dianteiro'],
    mustIncludeAll: ['charque'],
    mustIncludeAny: ['dianteiro', 'diant'],
    exclude: ['traseiro', 'ponta'],
    minPrice: 22,
    maxPrice: 80,
  },
  'charque-traseiro-nobre': {
    queries: ['charque traseiro'],
    mustIncludeAll: ['charque'],
    mustIncludeAny: ['traseiro', 'tras'],
    exclude: ['dianteiro'],
    minPrice: 28,
    maxPrice: 95,
  },
  'charque-ponta-agulha': {
    queries: ['charque ponta de agulha', 'charque pa'],
    mustIncludeAll: ['charque'],
    mustIncludeAny: ['ponta', 'agulha', ' pa '],
    minPrice: 20,
    maxPrice: 75,
  },
  'jerked-dianteiro-macio': {
    queries: ['jerked beef dianteiro', 'jerked dianteiro'],
    mustIncludeAll: ['jerked'],
    mustIncludeAny: ['dianteiro', 'diant'],
    minPrice: 20,
    maxPrice: 75,
  },
  'charque-pct-1kg': {
    queries: ['charque 1kg', 'carne seca 1kg'],
    mustIncludeAny: ['charque', 'jerked', 'carne seca'],
    expectedPack: '1kg',
    minPrice: 22,
    maxPrice: 85,
  },

  // 6. QUEIJO MUSSARELA / PRATO
  'queijo-mussarela-peca': {
    queries: ['queijo mussarela peca', 'queijo mussarela inteiro'],
    mustIncludeAll: ['mussarela'],
    exclude: ['fatiad', 'ralad', 'bufala', 'bolinha', 'tranca', 'light', 'zero', 'vegano', 'palito'],
    prefer: ['peca', 'pedaco', 'inteiro', 'barra'],
    minPrice: 24,
    maxPrice: 85,
  },
  'queijo-mussarela-fatiado': {
    queries: ['queijo mussarela fatiado'],
    mustIncludeAll: ['mussarela', 'fatiad'],
    exclude: ['bufala', 'light', 'zero lactose', 'vegano'],
    minPrice: 28,
    maxPrice: 95,
  },
  'queijo-prato-peca': {
    queries: ['queijo prato peca', 'queijo prato pedaco'],
    mustIncludeAll: ['queijo', 'prato'],
    exclude: ['fatiad', 'ralad', 'light', 'zero'],
    prefer: ['peca', 'pedaco', 'inteiro'],
    minPrice: 28,
    maxPrice: 95,
  },
  'queijo-prato-fatiado': {
    queries: ['queijo prato fatiado'],
    mustIncludeAll: ['queijo', 'prato', 'fatiad'],
    exclude: ['light', 'zero lactose'],
    minPrice: 32,
    maxPrice: 105,
  },
  'queijo-minas-padrao': {
    queries: ['queijo minas padrao'],
    mustIncludeAll: ['queijo', 'minas', 'padrao'],
    exclude: ['frescal', 'light', 'zero', 'ralado'],
    minPrice: 30,
    maxPrice: 110,
  },
  'queijo-coalho-churrasco': {
    queries: ['queijo coalho espeto', 'queijo coalho'],
    mustIncludeAll: ['queijo', 'coalho'],
    exclude: ['temperado', 'oregano', 'pimenta'],
    prefer: ['espeto', 'churrasco', 'palito'],
    minPrice: 32,
    maxPrice: 115,
  },
  'requeijao-cremoso-barra': {
    queries: ['requeijao de corte', 'requeijao barra'],
    mustIncludeAll: ['requeijao'],
    mustIncludeAny: ['corte', 'barra', 'culinario', 'bisnaga'],
    exclude: ['copo', 'light', 'zero'],
    minPrice: 18,
    maxPrice: 75,
  },

  // 7. LINGÜIÇA DE CHURRASCO
  'ling-toscana-suina': {
    queries: ['linguica toscana'],
    mustIncludeAll: ['linguica', 'toscana'],
    exclude: ['frango', 'calabresa', 'apimentada', 'queijo', 'ervas'],
    minPrice: 12,
    maxPrice: 45,
  },
  'ling-frango-churrasco': {
    queries: ['linguica de frango'],
    mustIncludeAll: ['linguica', 'frango'],
    exclude: ['calabresa', 'fininha'],
    minPrice: 12,
    maxPrice: 45,
  },
  'ling-mista-churrasco': {
    queries: ['linguica mista'],
    mustIncludeAll: ['linguica', 'mista'],
    minPrice: 11,
    maxPrice: 40,
  },
  'ling-calabresa-defumada': {
    queries: ['linguica calabresa defumada', 'linguica calabresa'],
    mustIncludeAll: ['linguica', 'calabresa'],
    exclude: ['fatiada', 'fininha', 'toscana', 'frango'],
    prefer: ['defumada', 'grosso'],
    minPrice: 16,
    maxPrice: 55,
  },
  'ling-paio-especial': {
    queries: ['linguica paio'],
    mustIncludeAll: ['paio'],
    exclude: ['feijoada'],
    minPrice: 20,
    maxPrice: 65,
  },
  'ling-artesanal-alho-ervas': {
    queries: ['linguica artesanal', 'linguica com alho'],
    mustIncludeAll: ['linguica'],
    mustIncludeAny: ['artesanal', 'alho', 'ervas', 'cuiabana'],
    minPrice: 18,
    maxPrice: 65,
  },
  'ling-fina-pernil': {
    queries: ['linguica fina pernil', 'linguica fininha'],
    mustIncludeAll: ['linguica'],
    mustIncludeAny: ['fina', 'fininha', 'pernil'],
    exclude: ['calabresa', 'frango'],
    minPrice: 16,
    maxPrice: 55,
  },

  // 8. LEITE UHT DE 1LT
  'leite-uht-piracanjuba-integral': {
    queries: ['leite piracanjuba integral 1l'],
    mustIncludeAll: ['leite', 'piracanjuba', 'integral'],
    exclude: ['zero', 'desnatado', 'semidesnatado', 'po', 'condensado', 'creme', 'aveia', 'amendoa', 'caixa', 'fardo'],
    expectedPack: '1L',
    minPrice: 3,
    maxPrice: 12,
  },
  'leite-uht-italac-integral': {
    queries: ['leite italac integral 1l'],
    mustIncludeAll: ['leite', 'italac', 'integral'],
    exclude: ['zero', 'desnatado', 'semidesnatado', 'po', 'condensado', 'creme', 'caixa', 'fardo'],
    expectedPack: '1L',
    minPrice: 3,
    maxPrice: 12,
  },
  'leite-uht-ninho-forti': {
    queries: ['leite ninho integral 1l', 'leite uht ninho 1l'],
    mustIncludeAll: ['leite', 'ninho'],
    mustIncludeAny: ['integral', 'forti', 'uht'],
    exclude: ['po', 'lata', 'zero', 'desnatado', 'semidesnatado', 'composto', '200ml', 'caixa', 'fardo'],
    expectedPack: '1L',
    minPrice: 3.5,
    maxPrice: 14,
  },
  'leite-uht-parmalat-integral': {
    queries: ['leite parmalat integral 1l'],
    mustIncludeAll: ['leite', 'parmalat', 'integral'],
    exclude: ['zero', 'desnatado', 'semidesnatado', 'po', 'condensado', 'creme', 'caixa', 'fardo'],
    expectedPack: '1L',
    minPrice: 3,
    maxPrice: 12,
  },
  'leite-uht-elege-integral': {
    queries: ['leite elege integral 1l'],
    mustIncludeAll: ['leite', 'elege', 'integral'],
    exclude: ['zero', 'desnatado', 'semidesnatado', 'po', 'condensado', 'caixa', 'fardo'],
    expectedPack: '1L',
    minPrice: 3,
    maxPrice: 12,
  },
  'leite-uht-camponesa-integral': {
    queries: ['leite camponesa integral 1l'],
    mustIncludeAll: ['leite', 'camponesa', 'integral'],
    exclude: ['zero', 'desnatado', 'semidesnatado', 'po', 'condensado', 'caixa', 'fardo'],
    expectedPack: '1L',
    minPrice: 3,
    maxPrice: 12,
  },
  'leite-uht-lider-betania': {
    queries: ['leite lider integral 1l', 'leite betania integral 1l'],
    mustIncludeAll: ['leite', 'integral'],
    mustIncludeAny: ['lider', 'betania'],
    exclude: ['zero', 'desnatado', 'semidesnatado', 'po', 'condensado', 'caixa', 'fardo'],
    expectedPack: '1L',
    minPrice: 3,
    maxPrice: 12,
  },
  'leite-uht-piracanjuba-desnatado': {
    queries: ['leite piracanjuba desnatado 1l'],
    mustIncludeAll: ['leite', 'piracanjuba', 'desnatado'],
    exclude: ['zero', 'semidesnatado', 'integral', 'po', 'caixa', 'fardo'],
    expectedPack: '1L',
    minPrice: 3,
    maxPrice: 12,
  },
  'leite-uht-italac-semidesnatado': {
    queries: ['leite italac semidesnatado 1l'],
    mustIncludeAll: ['leite', 'italac', 'semidesnatado'],
    exclude: ['zero', 'integral', 'po', 'caixa', 'fardo'],
    expectedPack: '1L',
    minPrice: 3,
    maxPrice: 12,
  },
  'leite-uht-piracanjuba-zerolac': {
    queries: ['leite piracanjuba zero lactose 1l'],
    mustIncludeAll: ['leite', 'piracanjuba', 'zero lactose'],
    exclude: ['po', 'condensado', 'creme', 'caixa', 'fardo'],
    expectedPack: '1L',
    minPrice: 3.5,
    maxPrice: 14,
  },

  // 9. CORTE CARNE BOV
  'bov-picanha-vacuo': {
    queries: ['picanha bovina'],
    mustIncludeAll: ['picanha'],
    exclude: ['suina', 'porco', 'hamburguer', 'linguica', 'espetinho', 'fatiada', 'temperada', 'wagyu'],
    prefer: ['bovina', 'peca', 'vacuo', 'resfriada'],
    minPrice: 38,
    maxPrice: 165,
  },
  'bov-contra-file': {
    queries: ['contra file bovino'],
    mustIncludeAll: ['contra', 'file'],
    exclude: ['suino', 'porco', 'frango', 'hamburguer', 'espetinho', 'wagyu'],
    prefer: ['bovino', 'peca', 'resfriado', 'bife'],
    minPrice: 32,
    maxPrice: 125,
  },
  'bov-alcatra-maminha': {
    queries: ['alcatra bovina', 'coracao da alcatra'],
    mustIncludeAll: ['alcatra'],
    exclude: ['suina', 'hamburguer', 'espetinho', 'tiras', 'strogonoff', 'carne seca'],
    prefer: ['bovina', 'maminha', 'coracao', 'peca', 'bife'],
    minPrice: 30,
    maxPrice: 115,
  },
  'bov-coxao-mole': {
    queries: ['coxao mole bovino', 'cha de dentro'],
    mustIncludeAny: ['coxao mole', 'cha de dentro'],
    exclude: ['moida', 'moido', 'bife role', 'hamburguer'],
    minPrice: 28,
    maxPrice: 95,
  },
  'bov-patinho': {
    queries: ['patinho bovino'],
    mustIncludeAll: ['patinho'],
    exclude: ['hamburguer', 'almondega', 'kibe'],
    prefer: ['bovino', 'peca', 'bife', 'resfriado'],
    minPrice: 28,
    maxPrice: 95,
  },
  'bov-coxao-duro': {
    queries: ['coxao duro bovino', 'cha de fora'],
    mustIncludeAny: ['coxao duro', 'cha de fora'],
    exclude: ['hamburguer', 'carne seca'],
    minPrice: 24,
    maxPrice: 85,
  },
  'bov-acem': {
    queries: ['acem bovino'],
    mustIncludeAll: ['acem'],
    exclude: ['hamburguer', 'almondega', 'carne seca'],
    prefer: ['bovino', 'sem osso', 'resfriado'],
    minPrice: 20,
    maxPrice: 70,
  },
  'bov-paleta': {
    queries: ['paleta bovina'],
    mustIncludeAll: ['paleta'],
    exclude: ['suina', 'porco', 'cordeiro', 'bacon', 'carne seca'],
    prefer: ['bovina', 'sem osso', 'resfriada'],
    minPrice: 20,
    maxPrice: 72,
  },
  'bov-musculo': {
    queries: ['musculo bovino'],
    mustIncludeAll: ['musculo'],
    exclude: ['suino', 'ossobuco'],
    prefer: ['bovino', 'dianteiro', 'traseiro', 'resfriado'],
    minPrice: 20,
    maxPrice: 72,
  },
  'bov-costela-gaucha': {
    queries: ['costela bovina', 'costela janela'],
    mustIncludeAll: ['costela'],
    mustIncludeAny: ['bovina', 'ponta de agulha', 'minga', 'janela', 'gaucha', 'ripa'],
    exclude: ['suina', 'porco', 'salgada', 'hamburguer', 'linguica', 'defumada', 'barbecue'],
    minPrice: 16,
    maxPrice: 68,
  },
  'bov-fraldinha': {
    queries: ['fraldinha bovina'],
    mustIncludeAll: ['fraldinha'],
    exclude: ['suina', 'hamburguer', 'linguica', 'espetinho'],
    prefer: ['bovina', 'peca', 'vacuo', 'resfriada'],
    minPrice: 28,
    maxPrice: 98,
  },
  'bov-cupim': {
    queries: ['cupim bovino'],
    mustIncludeAll: ['cupim'],
    exclude: ['defumado', 'pronto', 'desfiado'],
    prefer: ['bovino', 'peca', 'resfriado'],
    minPrice: 26,
    maxPrice: 95,
  },
  'bov-lagarto': {
    queries: ['lagarto bovino'],
    mustIncludeAll: ['lagarto'],
    exclude: ['carpaccio', 'fatiado'],
    prefer: ['bovino', 'peca', 'resfriado'],
    minPrice: 26,
    maxPrice: 88,
  },

  // 10. CORTE CARNE SUINA
  'suino-carre-bisteca': {
    queries: ['bisteca suina', 'carre suino'],
    mustIncludeAny: ['bisteca suina', 'carre suino', 'bisteca de porco'],
    exclude: ['bovina', 'salgada', 'defumada', 'temperada'],
    minPrice: 12,
    maxPrice: 48,
  },
  'suino-pernil-com-osso': {
    queries: ['pernil suino com osso', 'pernil suino'],
    mustIncludeAll: ['pernil', 'suino'],
    exclude: ['desossado', 'sem osso', 'temperado', 'salgado', 'defumado', 'linguica', 'copa'],
    prefer: ['com osso', 'resfriado'],
    minPrice: 11,
    maxPrice: 42,
  },
  'suino-pernil-desossado': {
    queries: ['pernil suino sem osso', 'pernil suino desossado'],
    mustIncludeAll: ['pernil', 'suino'],
    mustIncludeAny: ['desossado', 'sem osso'],
    exclude: ['temperado', 'salgado', 'linguica'],
    minPrice: 14,
    maxPrice: 48,
  },
  'suino-costelinha': {
    queries: ['costelinha suina', 'costela suina resfriada'],
    mustIncludeAny: ['costelinha suina', 'costela suina'],
    exclude: ['salgada', 'barbecue', 'molho', 'defumada', 'pronta', 'cozida'],
    minPrice: 15,
    maxPrice: 55,
  },
  'suino-lombo': {
    queries: ['lombo suino resfriado', 'lombo suino'],
    mustIncludeAll: ['lombo', 'suino'],
    exclude: ['salgado', 'defumado', 'canadense', 'fatiado', 'temperado'],
    minPrice: 15,
    maxPrice: 55,
  },
  'suino-paleta-com-osso': {
    queries: ['paleta suina'],
    mustIncludeAll: ['paleta', 'suina'],
    exclude: ['salgada', 'defumada', 'temperada'],
    minPrice: 11,
    maxPrice: 42,
  },
  'suino-panceta-barriga': {
    queries: ['barriga suina', 'panceta suina'],
    mustIncludeAny: ['barriga suina', 'panceta', 'toucinho'],
    exclude: ['bacon', 'defumada', 'salgada', 'temperada', 'torresmo'],
    minPrice: 15,
    maxPrice: 55,
  },
  'suino-file-mignon': {
    queries: ['file mignon suino'],
    mustIncludeAll: ['file mignon', 'suino'],
    exclude: ['bovino', 'temperado'],
    minPrice: 18,
    maxPrice: 62,
  },
  'suino-joelho-eisbein': {
    queries: ['joelho suino', 'eisbein'],
    mustIncludeAny: ['joelho suino', 'joelho de porco', 'eisbein'],
    exclude: ['defumado', 'salgado'],
    minPrice: 12,
    maxPrice: 48,
  },
  'suino-picanha': {
    queries: ['picanha suina'],
    mustIncludeAll: ['picanha', 'suina'],
    exclude: ['bovina', 'temperada'],
    minPrice: 18,
    maxPrice: 65,
  },
  'suino-costela-tiras': {
    queries: ['costela suina tiras', 'costela suina churrasco'],
    mustIncludeAll: ['costela', 'suina'],
    exclude: ['salgada', 'barbecue', 'defumada'],
    prefer: ['tiras', 'churrasco'],
    minPrice: 15,
    maxPrice: 55,
  },

  // 11. HORTIFRUTI / FLV
  'flv-banana-prata': { queries: ['banana prata'], mustIncludeAll: ['banana', 'prata'], exclude: ['organica', 'passa', 'chips', 'doce'], minPrice: 2.5, maxPrice: 25 },
  'flv-banana-nanica': { queries: ['maca gala'], mustIncludeAll: ['maca', 'gala'], exclude: ['pacote', '800g', 'organica', 'suco', 'vinagre'], minPrice: 4, maxPrice: 30 },
  'flv-laranja-pera': { queries: ['laranja pera'], mustIncludeAll: ['laranja', 'pera'], exclude: ['suco', 'organica'], minPrice: 2, maxPrice: 18 },
  'flv-mamao-papaya': { queries: ['mamao papaya'], mustIncludeAll: ['mamao', 'papaya'], exclude: ['formosa', 'organico'], minPrice: 3, maxPrice: 28 },
  'flv-melancia': { queries: ['melancia kg'], mustIncludeAll: ['melancia'], exclude: ['suco', 'mini', 'baby'], minPrice: 1.5, maxPrice: 15 },
  'flv-abacaxi-perola': { queries: ['abacaxi perola'], mustIncludeAll: ['abacaxi', 'perola'], exclude: ['calda', 'suco', 'picado', 'cortado'], expectedPack: 'unit', minPrice: 3, maxPrice: 25 },
  'flv-manga-tommy': { queries: ['manga tommy'], mustIncludeAll: ['manga', 'tommy'], exclude: ['suco', 'polpa', 'picada'], minPrice: 3, maxPrice: 25 },
  'flv-limao-taiti': { queries: ['limao taiti'], mustIncludeAll: ['limao', 'taiti'], exclude: ['siciliano', 'suco', 'organico'], minPrice: 2, maxPrice: 22 },
  'flv-uva-thompson': { queries: ['uva thompson 500g', 'uva verde sem semente 500g'], mustIncludeAll: ['uva'], mustIncludeAny: ['thompson', 'verde sem semente'], expectedPack: '500g', minPrice: 5, maxPrice: 35 },
  'flv-melao-amarelo': { queries: ['melao amarelo'], mustIncludeAll: ['melao', 'amarelo'], exclude: ['picado', 'cortado'], minPrice: 3, maxPrice: 22 },
  'flv-uva-vitoria': { queries: ['uva vitoria 500g'], mustIncludeAll: ['uva', 'vitoria'], expectedPack: '500g', minPrice: 5, maxPrice: 32 },
  'flv-uva-rubi': { queries: ['uva rubi'], mustIncludeAll: ['uva', 'rubi'], minPrice: 5, maxPrice: 35 },
  'flv-uva-benitaka': { queries: ['uva benitaka'], mustIncludeAll: ['uva', 'benitaka'], minPrice: 5, maxPrice: 35 },
  'flv-uva-italia': { queries: ['uva italia'], mustIncludeAll: ['uva', 'italia'], minPrice: 5, maxPrice: 38 },
  'flv-maracuja-azedo': { queries: ['maracuja azedo'], mustIncludeAll: ['maracuja'], exclude: ['polpa', 'suco', 'doce'], minPrice: 4, maxPrice: 32 },
  'flv-maca-pacote-800g': { queries: ['maca pacote 800g', 'maca turma da monica'], mustIncludeAll: ['maca'], mustIncludeAny: ['800g', 'pacote', 'monica'], expectedPack: '800g', minPrice: 4, maxPrice: 25 },
  'flv-abacate': { queries: ['abacate'], mustIncludeAll: ['abacate'], exclude: ['avocado', 'guacamole', 'oleo'], minPrice: 4, maxPrice: 30 },
  'flv-morango-bdj': { queries: ['morango bandeja 250g', 'morango bandeja'], mustIncludeAll: ['morango'], exclude: ['iogurte', 'geleia', 'congelado', 'suco', 'bala', 'leite'], expectedPack: '250g', minPrice: 4, maxPrice: 28 },
  'flv-batata-inglesa': { queries: ['batata inglesa'], mustIncludeAll: ['batata'], mustIncludeAny: ['inglesa', 'lavada', 'monalisa'], exclude: ['doce', 'palha', 'frita', 'congelada', 'chips', 'baroa', 'bolinha'], minPrice: 2, maxPrice: 18 },
  'flv-cebola-nacional': { queries: ['cebola nacional', 'cebola amarela'], mustIncludeAll: ['cebola'], exclude: ['roxa', 'conserva', 'po', 'creme', 'empanada', 'organica'], minPrice: 2, maxPrice: 18 },
  'flv-tomate-longa-vida': { queries: ['tomate longa vida', 'tomate carmem'], mustIncludeAll: ['tomate'], exclude: ['cereja', 'sweet', 'grape', 'seco', 'pelado', 'extrato', 'molho', 'polpa', 'organico'], minPrice: 3, maxPrice: 25 },
  'flv-cenoura-especial': { queries: ['cenoura'], mustIncludeAll: ['cenoura'], exclude: ['baby', 'ralada', 'organica', 'suco', 'bolo'], minPrice: 2, maxPrice: 18 },
  'flv-chuchu-carioca': { queries: ['chuchu'], mustIncludeAll: ['chuchu'], exclude: ['organico', 'picado'], minPrice: 1.5, maxPrice: 16 },
  'flv-abobrinha-italiana': { queries: ['abobrinha italiana'], mustIncludeAll: ['abobrinha'], exclude: ['organica', 'picada'], minPrice: 2, maxPrice: 20 },
  'flv-pimentao-verde': { queries: ['pimentao verde'], mustIncludeAll: ['pimentao', 'verde'], exclude: ['vermelho', 'amarelo', 'organico'], minPrice: 3, maxPrice: 24 },
  'flv-beterraba': { queries: ['beterraba'], mustIncludeAll: ['beterraba'], exclude: ['organica', 'cozida', 'suco', 'ralada'], minPrice: 2, maxPrice: 18 },
  'flv-abobora-sergipana': { queries: ['abobora sergipana', 'abobora japonesa'], mustIncludeAll: ['abobora'], exclude: ['doce', 'moranga', 'semente', 'picada'], minPrice: 2, maxPrice: 18 },
  'flv-aipim': { queries: ['aipim', 'mandioca'], mustIncludeAny: ['aipim', 'mandioca'], exclude: ['farinha', 'chips', 'congelado', 'descascado', 'vacuo', 'biscoito'], minPrice: 2.5, maxPrice: 20 },
  'flv-batata-doce': { queries: ['batata doce'], mustIncludeAll: ['batata', 'doce'], exclude: ['chips', 'frita', 'organica'], minPrice: 2, maxPrice: 18 },
  'flv-inhame': { queries: ['inhame'], mustIncludeAll: ['inhame'], exclude: ['organico', 'farinha'], minPrice: 3, maxPrice: 25 },
  'flv-ovos-brancos-30': { queries: ['ovo branco 30 unidades', 'ovos brancos 30'], mustIncludeAny: ['ovo', 'ovos'], mustIncludeAll: ['branc'], exclude: ['codorna', 'caipira', 'vermelh', '12', '20', 'organico', 'pascoa', 'chocolate'], expectedPack: '30un', minPrice: 12, maxPrice: 45 },
  'flv-ovos-vermelhos-12': { queries: ['ovos vermelhos 12 unidades', 'ovo vermelho 12'], mustIncludeAny: ['ovo', 'ovos'], mustIncludeAll: ['vermelh'], exclude: ['codorna', '30', '20', 'pascoa', 'chocolate'], expectedPack: '12un', minPrice: 6, maxPrice: 28 },
  'flv-ovos-brancos-12': { queries: ['ovos brancos 12 unidades', 'ovo branco 12'], mustIncludeAny: ['ovo', 'ovos'], mustIncludeAll: ['branc'], exclude: ['codorna', '30', '20', 'pascoa', 'chocolate'], expectedPack: '12un', minPrice: 5, maxPrice: 24 },
  'flv-ovos-codorna-30': { queries: ['ovo de codorna 30'], mustIncludeAll: ['codorna'], exclude: ['conserva', 'vidro'], expectedPack: '30un', minPrice: 5, maxPrice: 22 },
  'flv-ovos-brancos-20': { queries: ['ovos brancos 20 unidades', 'ovo branco 20'], mustIncludeAny: ['ovo', 'ovos'], mustIncludeAll: ['branc'], exclude: ['codorna', '30', '12', 'pascoa'], expectedPack: '20un', minPrice: 9, maxPrice: 32 },
  'flv-alho-roxo-granel': { queries: ['alho roxo granel', 'alho granel'], mustIncludeAll: ['alho'], exclude: ['descascado', 'pasta', 'triturado', 'po', 'frito', 'pao', 'linguica', 'molho', 'cartela', '200g'], minPrice: 14, maxPrice: 65 },
  'flv-alho-descascado-1kg': { queries: ['alho descascado 1kg', 'alho descascado'], mustIncludeAll: ['alho', 'descascado'], exclude: ['pasta', 'triturado', 'pao'], minPrice: 18, maxPrice: 75 },
  'flv-alho-cartela-200g': { queries: ['alho 200g', 'alho rede 200g'], mustIncludeAll: ['alho'], exclude: ['pasta', 'descascado', 'triturado', 'pao', 'po', 'frito'], expectedPack: '200g', minPrice: 3, maxPrice: 18 },
  'flv-pasta-alho-500g': { queries: ['pasta de alho', 'alho triturado 500g'], mustIncludeAll: ['alho'], mustIncludeAny: ['pasta', 'triturado'], exclude: ['pao', 'sal'], expectedPack: '500g', minPrice: 6, maxPrice: 32 },
  'flv-alho-granel-kg': { queries: ['alho granel kg', 'alho a granel'], mustIncludeAll: ['alho'], exclude: ['descascado', 'pasta', 'triturado', 'po', 'frito', 'pao', 'cartela', '200g'], minPrice: 14, maxPrice: 65 },
  'flv-alface-crespa': { queries: ['alface crespa'], mustIncludeAll: ['alface', 'crespa'], exclude: ['americana', 'lisa', 'roxa', 'higienizada'], expectedPack: 'unit', minPrice: 1.5, maxPrice: 15 },
  'flv-couve-manteiga': { queries: ['couve manteiga'], mustIncludeAll: ['couve', 'manteiga'], exclude: ['flor', 'bruxelas', 'chips'], expectedPack: 'unit', minPrice: 1.5, maxPrice: 15 },
  'flv-cheiro-verde': { queries: ['cheiro verde'], mustIncludeAll: ['cheiro', 'verde'], exclude: ['desidratado', 'tempero', 'seco'], expectedPack: 'unit', minPrice: 1.5, maxPrice: 14 },
  'flv-rucula': { queries: ['rucula'], mustIncludeAll: ['rucula'], exclude: ['higienizada', 'baby', 'salada'], expectedPack: 'unit', minPrice: 2, maxPrice: 16 },
  'flv-agriao': { queries: ['agriao'], mustIncludeAll: ['agriao'], exclude: ['higienizado', 'salada'], expectedPack: 'unit', minPrice: 2, maxPrice: 16 },
  'flv-brocolis-ninja': { queries: ['brocolis ninja'], mustIncludeAll: ['brocolis', 'ninja'], exclude: ['congelado', 'picado', 'flor'], expectedPack: 'unit', minPrice: 3, maxPrice: 22 },
};

function getMatchSpec(product: PerishableProductItem): ProductMatchSpec {
  if (PRODUCT_MATCH_SPECS[product.id]) {
    return PRODUCT_MATCH_SPECS[product.id];
  }
  const cleanName = product.name.replace(/\([^)]*\)/g, '').trim();
  const tokens = normalizeText(cleanName)
    .split(' ')
    .filter((t) => t.length > 2 && !['com', 'sem', 'para', 'por', 'das', 'dos', 'resfriado', 'resfriada'].includes(t));
  return {
    queries: [cleanName.split('/')[0].trim()],
    mustIncludeAll: tokens.slice(0, 2),
    minPrice: 1,
    maxPrice: 250,
  };
}

function matchesProductTitle(title: string, spec: ProductMatchSpec): { ok: boolean; score: number } {
  const norm = normalizeText(title);
  if (!norm) return { ok: false, score: 0 };

  // Global noise check (skip noise word if explicitly allowed by spec)
  const specText = normalizeText(
    [...(spec.mustIncludeAll || []), ...(spec.mustIncludeAny || []), ...(spec.prefer || [])].join(' ')
  );
  for (const noise of GLOBAL_NOISE_WORDS) {
    if (norm.includes(noise) && !specText.includes(noise)) {
      return { ok: false, score: 0 };
    }
  }

  if (spec.exclude) {
    for (const bad of spec.exclude) {
      const badNorm = normalizeText(bad);
      if (norm.includes(badNorm)) {
        return { ok: false, score: 0 };
      }
      if ((badNorm === 'congelado' || badNorm === 'congelada') && /\bcong\.?\b/.test(norm)) {
        return { ok: false, score: 0 };
      }
    }
  }

  if (spec.mustIncludeAll) {
    for (const req of spec.mustIncludeAll) {
      if (!norm.includes(normalizeText(req))) {
        return { ok: false, score: 0 };
      }
    }
  }

  if (spec.mustIncludeAny && spec.mustIncludeAny.length > 0) {
    const anyHit = spec.mustIncludeAny.some((kw) => norm.includes(normalizeText(kw)));
    if (!anyHit) return { ok: false, score: 0 };
  }

  let score = 10;
  if (spec.prefer) {
    for (const pref of spec.prefer) {
      if (norm.includes(normalizeText(pref))) score += 4;
    }
  }
  return { ok: true, score };
}

function normalizePriceForProduct(
  product: PerishableProductItem,
  spec: ProductMatchSpec,
  rawTitle: string,
  rawPrice: number,
  rawListPrice: number | undefined,
  measurementUnit: string | undefined
): { price: number; listPrice?: number } | null {
  if (!rawPrice || rawPrice <= 0) return null;

  const normTitle = normalizeText(rawTitle);
  const unitLower = normalizeText(measurementUnit || '');
  const isTargetPerKg = normalizeText(product.unit).includes('kg');

  if (isMultiPackBox(rawTitle)) return null;

  let finalPrice = rawPrice;
  let finalList = rawListPrice && rawListPrice > rawPrice ? rawListPrice : undefined;

  if (isTargetPerKg) {
    if (unitLower === 'kg' || /\b(preco por quilo|por quilo|granel\s*kg)\b/.test(normTitle)) {
      // VTEX e Mundial quando unit === 'kg' já retornam o preço por kg
      finalPrice = rawPrice;
    } else {
      const weightKg = extractWeightKgFromTitle(rawTitle);
      if (weightKg && weightKg >= 0.15 && weightKg <= 10) {
        finalPrice = rawPrice / weightKg;
        if (finalList) finalList = finalList / weightKg;
      } else {
        // Sem peso explícito em SKU vendido por "un" -> evita mostrar preço de bandeja de 300g/500g como se fosse 1kg
        return null;
      }
    }
  } else {
    // Produto por unidade / embalagem específica
    const expected = spec.expectedPack;
    if (expected === '1L') {
      if (!/\b(1\s*l|1l|1\s*litro|1000\s*ml)\b/.test(normTitle)) return null;
      if (/\b(200\s*ml|500\s*ml|12\s*un|caixa|fardo)\b/.test(normTitle)) return null;
    } else if (expected === '30un') {
      if (!/\b(30\s*(?:un|ovos?|unidades?)|c\/?\s*30|com\s*30)\b/.test(normTitle)) return null;
    } else if (expected === '20un') {
      if (!/\b(20\s*(?:un|ovos?|unidades?)|c\/?\s*20|com\s*20)\b/.test(normTitle)) return null;
    } else if (expected === '12un') {
      if (!/\b(12\s*(?:un|ovos?|unidades?)|c\/?\s*12|com\s*12|duzia)\b/.test(normTitle)) return null;
    } else if (expected === '500g') {
      const w = extractWeightKgFromTitle(rawTitle);
      if (w && Math.abs(w - 0.5) > 0.12) return null;
    } else if (expected === '800g') {
      const w = extractWeightKgFromTitle(rawTitle);
      if (w && Math.abs(w - 0.8) > 0.15) return null;
    } else if (expected === '250g') {
      const w = extractWeightKgFromTitle(rawTitle);
      if (w && Math.abs(w - 0.25) > 0.08) return null;
    } else if (expected === '200g') {
      const w = extractWeightKgFromTitle(rawTitle);
      if (w && Math.abs(w - 0.2) > 0.06) return null;
    } else if (expected === '1kg') {
      const w = extractWeightKgFromTitle(rawTitle);
      if (w && Math.abs(w - 1.0) > 0.15) return null;
    }
  }

  finalPrice = Number(finalPrice.toFixed(2));
  if (finalList) finalList = Number(finalList.toFixed(2));

  const minP = spec.minPrice ?? 1;
  const maxP = spec.maxPrice ?? 300;
  if (finalPrice < minP || finalPrice > maxP) return null;

  return { price: finalPrice, listPrice: finalList };
}

interface VtexProduct {
  productName?: string;
  linkText?: string;
  link?: string;
  items?: Array<{
    name?: string;
    nameComplete?: string;
    measurementUnit?: string;
    unitMultiplier?: number;
    sellers?: Array<{
      commertialOffer?: {
        Price?: number;
        ListPrice?: number;
        AvailableQuantity?: number;
      };
    }>;
  }>;
}

interface MundialOffer {
  price?: string;
  oldPrice?: string;
  measureUnit?: string;
  unpublishedIn?: string;
  category?: { name?: string };
  product?: {
    sku?: string;
    description?: string;
    customName?: string;
    customBrand?: string;
    customWeight?: string;
  };
}

interface GuanabaraOffer {
  title: string;
  price: number;
  sourceUrl: string;
  validity?: string;
}

interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
}

const CACHE_TTL_MS = 4 * 60 * 1000; // 4 minutos

class RjSupermarketsLiveScraper {
  private vtexQueryCache = new Map<string, CacheEntry<VtexProduct[]>>();
  private mundialCache: CacheEntry<MundialOffer[]> | null = null;
  private guanabaraCache: CacheEntry<GuanabaraOffer[]> | null = null;

  private async fetchVtexQuery(apiBase: string, query: string, forceFresh: boolean): Promise<VtexProduct[]> {
    const cacheKey = `${apiBase}::${normalizeText(query)}`;
    const now = Date.now();
    if (!forceFresh) {
      const hit = this.vtexQueryCache.get(cacheKey);
      if (hit && now - hit.fetchedAt < CACHE_TTL_MS) {
        return hit.data;
      }
    }

    const url = `${apiBase}/api/catalog_system/pub/products/search/${encodeURIComponent(query)}?_from=0&_to=9`;
    try {
      const res = await fetchWithTimeout(
        url,
        {
          headers: REQUEST_HEADERS,
        },
        4200
      );
      if (!res.ok && res.status !== 206) {
        return [];
      }
      const text = await res.text();
      if (!text.trimStart().startsWith('[')) return [];
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? (parsed as VtexProduct[]) : [];
      this.vtexQueryCache.set(cacheKey, { data: list, fetchedAt: now });
      return list;
    } catch {
      return [];
    }
  }

  private async fetchMundialLiveOffers(forceFresh: boolean): Promise<{ ok: boolean; offers: MundialOffer[] }> {
    const now = Date.now();
    if (!forceFresh && this.mundialCache && now - this.mundialCache.fetchedAt < CACHE_TTL_MS) {
      return { ok: true, offers: this.mundialCache.data };
    }

    try {
      const res = await fetchWithTimeout(
        'https://mundial-api.supermercadosmundial.com.br/graphql',
        {
          method: 'POST',
          headers: {
            ...REQUEST_HEADERS,
            'Content-Type': 'application/json',
            'apollo-require-preflight': 'true',
          },
          body: JSON.stringify({
            query: `{
            offers(limit: 700, offset: 0) {
              price
              oldPrice
              measureUnit
              unpublishedIn
              category { name }
              product { sku description customName customBrand customWeight }
            }
          }`,
          }),
        },
        4800
      );
      if (!res.ok) return { ok: false, offers: [] };
      const json = await res.json();
      const offers: MundialOffer[] = Array.isArray(json?.data?.offers) ? json.data.offers : [];
      this.mundialCache = { data: offers, fetchedAt: now };
      return { ok: true, offers };
    } catch {
      return { ok: false, offers: [] };
    }
  }

  private async fetchGuanabaraLiveOffers(forceFresh: boolean): Promise<{ ok: boolean; offers: GuanabaraOffer[] }> {
    const now = Date.now();
    if (!forceFresh && this.guanabaraCache && now - this.guanabaraCache.fetchedAt < CACHE_TTL_MS) {
      return { ok: true, offers: this.guanabaraCache.data };
    }

    // Seções oficiais de perecíveis no site do Supermercados Guanabara:
    // 42 = Açougue, 72 = Carnes Salgadas, 52 = Embutidos, 62 = Frios e Laticínios
    const sectionIds = [42, 72, 52, 62];
    const offers: GuanabaraOffer[] = [];
    let anySuccess = false;

    await Promise.all(
      sectionIds.map(async (sectionId) => {
        const url = `https://www.supermercadosguanabara.com.br/produtos/${sectionId}`;
        try {
          const res = await fetchWithTimeout(
            url,
            {
              headers: REQUEST_HEADERS,
            },
            4000
          );
          if (!res.ok) return;
          anySuccess = true;
          const html = await res.text();
          if (/Nenhuma oferta cadastrada nesse momento/i.test(html)) {
            return;
          }

          const valMatch = html.match(/Validade:\s*([^<]+)/i);
          const validity =
            valMatch && !valMatch[1].includes('1969') ? valMatch[1].trim() : undefined;

          // Extrai blocos de produto publicados no encarte do Guanabara (padrão Drupal / .item .name + .number)
          const cardRegex =
            /<div[^>]*class="[^"]*item[^"]*"[^>]*>[\s\S]*?<div[^>]*class="[^"]*name[^"]*"[^>]*>([\s\S]*?)<\/div>[\s\S]*?(?:R\$\s*)?(\d{1,3}[,.]\d{2})[\s\S]*?<\/div>/gi;
          let m: RegExpExecArray | null;
          while ((m = cardRegex.exec(html)) !== null) {
            const title = m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
            const price = parseBRLString(m[2]);
            if (title.length >= 3 && price > 0) {
              offers.push({ title, price, sourceUrl: url, validity });
            }
          }
        } catch {
          // ignora falha individual de seção
        }
      })
    );

    if (anySuccess) {
      this.guanabaraCache = { data: offers, fetchedAt: now };
    }
    return { ok: anySuccess, offers };
  }

  private findBestVtexMatch(
    product: PerishableProductItem,
    spec: ProductMatchSpec,
    vtexItems: VtexProduct[],
    chain: (typeof VTEX_CHAINS)[number]
  ): RawLiveOffer | null {
    let best: RawLiveOffer | null = null;

    for (const vp of vtexItems) {
      const sku = vp.items?.[0];
      const offer = sku?.sellers?.[0]?.commertialOffer;
      if (!offer || !offer.Price || offer.Price <= 0) continue;
      if (typeof offer.AvailableQuantity === 'number' && offer.AvailableQuantity <= 0) continue;

      const candidateTitle = vp.productName || sku?.nameComplete || sku?.name || '';
      const match = matchesProductTitle(candidateTitle, spec);
      if (!match.ok) continue;

      const normalized = normalizePriceForProduct(
        product,
        spec,
        candidateTitle,
        offer.Price,
        offer.ListPrice,
        sku?.measurementUnit
      );
      if (!normalized) continue;

      const isPromo = Boolean(normalized.listPrice && normalized.listPrice > normalized.price * 1.015);
      const sourceUrl = vp.linkText
        ? `${chain.publicBase}/${vp.linkText}/p`
        : vp.link || chain.publicBase;

      const candidate: RawLiveOffer = {
        chainId: chain.chainId,
        chainName: chain.chainName,
        title: candidateTitle.trim(),
        pricePerTargetUnit: normalized.price,
        listPricePerTargetUnit: normalized.listPrice,
        rawUnit: sku?.measurementUnit || 'un',
        sourceUrl,
        isPromo,
        promoLabel: isPromo ? `Oferta Online Oficial ${chain.chainName.split(' ')[0]}` : undefined,
        promoChannel: isPromo ? 'CLUBE' : undefined,
        promoValidity: isPromo ? 'Vigente Hoje (Site Oficial)' : undefined,
        score: match.score + (isPromo ? 2 : 0),
      };

      if (
        !best ||
        candidate.score > best.score ||
        (candidate.score === best.score && candidate.pricePerTargetUnit < best.pricePerTargetUnit)
      ) {
        best = candidate;
      }
    }

    return best;
  }

  private findBestMundialMatch(
    product: PerishableProductItem,
    spec: ProductMatchSpec,
    mundialOffers: MundialOffer[]
  ): RawLiveOffer | null {
    let best: RawLiveOffer | null = null;

    for (const mo of mundialOffers) {
      const price = parseBRLString(mo.price);
      if (price <= 0) continue;
      const oldPrice = parseBRLString(mo.oldPrice);

      const title = [mo.product?.customName, mo.product?.description, mo.product?.customWeight]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      const match = matchesProductTitle(title, spec);
      if (!match.ok) continue;

      const normalized = normalizePriceForProduct(
        product,
        spec,
        title,
        price,
        oldPrice > price ? oldPrice : undefined,
        mo.measureUnit || 'UN'
      );
      if (!normalized) continue;

      let validityStr = 'Encarte Vigente Hoje';
      if (mo.unpublishedIn) {
        const dt = new Date(mo.unpublishedIn);
        if (!Number.isNaN(dt.getTime())) {
          const pad = (n: number) => String(n).padStart(2, '0');
          validityStr = `Válido até ${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()}`;
        }
      }

      const catName = mo.category?.name || 'Encarte Oficial';
      const channel: 'ENCARTE' | 'CLUBE' = /app/i.test(catName) ? 'CLUBE' : 'ENCARTE';

      const candidate: RawLiveOffer = {
        chainId: 'mundial',
        chainName: 'Supermercados Mundial',
        title: (mo.product?.description || mo.product?.customName || title).trim(),
        pricePerTargetUnit: normalized.price,
        listPricePerTargetUnit: normalized.listPrice,
        rawUnit: mo.measureUnit || 'UN',
        sourceUrl: 'https://www.supermercadosmundial.com.br/ofertas',
        isPromo: true,
        promoLabel: `${catName} Oficial Mundial`,
        promoChannel: channel,
        promoValidity: validityStr,
        score: match.score + 3,
      };

      if (
        !best ||
        candidate.score > best.score ||
        (candidate.score === best.score && candidate.pricePerTargetUnit < best.pricePerTargetUnit)
      ) {
        best = candidate;
      }
    }

    return best;
  }

  private findBestGuanabaraMatch(
    product: PerishableProductItem,
    spec: ProductMatchSpec,
    guanabaraOffers: GuanabaraOffer[]
  ): RawLiveOffer | null {
    let best: RawLiveOffer | null = null;

    for (const go of guanabaraOffers) {
      const match = matchesProductTitle(go.title, spec);
      if (!match.ok) continue;

      const normalized = normalizePriceForProduct(product, spec, go.title, go.price, undefined, 'kg');
      if (!normalized) continue;

      const candidate: RawLiveOffer = {
        chainId: 'guanabara',
        chainName: 'Supermercados Guanabara',
        title: go.title,
        pricePerTargetUnit: normalized.price,
        rawUnit: 'kg',
        sourceUrl: go.sourceUrl,
        isPromo: true,
        promoLabel: 'Encarte Oficial Supermercados Guanabara',
        promoChannel: 'ENCARTE',
        promoValidity: go.validity ? `Válido até ${go.validity}` : 'Encarte Vigente Hoje',
        score: match.score + 3,
      };

      if (!best || candidate.pricePerTargetUnit < best.pricePerTargetUnit) {
        best = candidate;
      }
    }

    return best;
  }

  private async runWithConcurrency<T>(tasks: Array<() => Promise<T>>, limit: number): Promise<T[]> {
    const results: T[] = new Array(tasks.length);
    let idx = 0;

    async function worker() {
      while (idx < tasks.length) {
        const current = idx++;
        results[current] = await tasks[current]();
      }
    }

    const workers = Array.from({ length: Math.min(limit, tasks.length) }, () => worker());
    await Promise.all(workers);
    return results;
  }

  /**
   * Sincroniza em tempo real os produtos da categoria ativa (ou de todas) consultando
   * diretamente as APIs oficiais dos supermercados do Rio de Janeiro.
   * Preserva qualquer preço lançado manualmente pelo usuário (`origin === 'MANUAL'`).
   */
  public async syncProductsLive(params: {
    products: PerishableProductItem[];
    categoryId?: PerishableCategoryId;
    flvSubdivision?: 'TODOS' | FlvSubdivision;
    forceFresh?: boolean;
  }): Promise<LiveSyncResponse> {
    const startTime = Date.now();
    const { products, categoryId, flvSubdivision, forceFresh = true } = params;

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const dateStr = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
    const timestamp = `Hoje, ${timeStr}`;

    // Determina quais itens serão sincronizados ao vivo nesta chamada
    const targetIds = new Set(
      products
        .filter((p) => {
          if (categoryId && p.categoryId !== categoryId) return false;
          if (
            categoryId === 'hortifruti_flv' &&
            flvSubdivision &&
            flvSubdivision !== 'TODOS' &&
            p.flvSubdivision !== flvSubdivision
          ) {
            return false;
          }
          return true;
        })
        .map((p) => p.id)
    );

    const targetProducts = products.filter((p) => targetIds.has(p.id));

    // Coleta pares únicos (chain, query) para evitar chamadas duplicadas
    const uniqueVtexJobs = new Map<string, { chain: (typeof VTEX_CHAINS)[number]; query: string }>();
    for (const prod of targetProducts) {
      const spec = getMatchSpec(prod);
      const primaryQuery = spec.queries[0];
      if (!primaryQuery) continue;
      for (const chain of VTEX_CHAINS) {
        const key = `${chain.chainId}::${normalizeText(primaryQuery)}`;
        if (!uniqueVtexJobs.has(key)) {
          uniqueVtexJobs.set(key, { chain, query: primaryQuery });
        }
      }
    }

    const vtexResultsByKey = new Map<string, VtexProduct[]>();
    const vtexChainSuccess = new Set<string>();

    // Budget de tempo para responder sempre abaixo do limite de serverless (ex.: Vercel)
    const isServerless = Boolean(process.env.VERCEL);
    const softDeadlineMs = startTime + (isServerless ? 7800 : 15000);

    const tasks = Array.from(uniqueVtexJobs.entries()).map(([key, job]) => async () => {
      if (Date.now() > softDeadlineMs) {
        vtexResultsByKey.set(key, []);
        return;
      }
      const list = await this.fetchVtexQuery(job.chain.apiBase, job.query, forceFresh);
      vtexResultsByKey.set(key, list);
      if (list.length > 0) {
        vtexChainSuccess.add(job.chain.chainId);
      }
    });

    // 1. Dispara TUDO em paralelo: Mundial GraphQL + Guanabara Encarte + fila VTEX (concorrência 16)
    const [mundialRes, guanabaraRes] = await Promise.all([
      this.fetchMundialLiveOffers(forceFresh),
      this.fetchGuanabaraLiveOffers(forceFresh),
      this.runWithConcurrency(tasks, 16),
    ]);

    // Contadores de saúde por rede
    const matchedByChain: Record<string, number> = {};
    const promosByChain: Record<string, number> = {};
    let updatedPricesCount = 0;
    let activePromosCount = 0;

    // 2. Reconstrói os produtos alvo com preços 100% reais (preservando edições manuais)
    const syncedProducts = products.map((prod) => {
      if (!targetIds.has(prod.id)) {
        return prod;
      }

      const spec = getMatchSpec(prod);
      const primaryQuery = spec.queries[0] || prod.name;

      // Mantém APENAS preços editados manualmente pelo usuário (nunca herda preços simulados antigos)
      const nextPrices: Record<string, number> = {};
      const nextMeta: Record<string, PerishableChainPriceMeta> = {};

      for (const [cid, meta] of Object.entries(prod.chainMeta || {})) {
        if (meta?.origin === 'MANUAL' && (prod.chainPrices[cid] || 0) > 0) {
          nextPrices[cid] = prod.chainPrices[cid];
          nextMeta[cid] = meta;
        }
      }

      const liveOffersForProduct: RawLiveOffer[] = [];

      // VTEX chains (Prezunic, Atacadão, Zona Sul, Hortifruti)
      for (const chain of VTEX_CHAINS) {
        const key = `${chain.chainId}::${normalizeText(primaryQuery)}`;
        const skus = vtexResultsByKey.get(key) || [];
        const best = this.findBestVtexMatch(prod, spec, skus, chain);
        if (best) {
          liveOffersForProduct.push(best);
        }
      }

      // Mundial GraphQL
      if (mundialRes.ok && mundialRes.offers.length > 0) {
        const bestMundial = this.findBestMundialMatch(prod, spec, mundialRes.offers);
        if (bestMundial) {
          liveOffersForProduct.push(bestMundial);
        }
      }

      // Guanabara Encarte
      if (guanabaraRes.ok && guanabaraRes.offers.length > 0) {
        const bestGuanabara = this.findBestGuanabaraMatch(prod, spec, guanabaraRes.offers);
        if (bestGuanabara) {
          liveOffersForProduct.push(bestGuanabara);
        }
      }

      // Aplica os preços ao vivo encontrados (sem sobrescrever edições manuais)
      for (const live of liveOffersForProduct) {
        matchedByChain[live.chainId] = (matchedByChain[live.chainId] || 0) + 1;
        if (live.isPromo) {
          promosByChain[live.chainId] = (promosByChain[live.chainId] || 0) + 1;
        }

        if (nextMeta[live.chainId]?.origin !== 'MANUAL') {
          if (prod.chainPrices[live.chainId] !== live.pricePerTargetUnit) {
            updatedPricesCount++;
          }
          nextPrices[live.chainId] = live.pricePerTargetUnit;
          nextMeta[live.chainId] = {
            matchedProductName: live.title,
            sourceUrl: live.sourceUrl,
            syncedAt: `${dateStr} ${timeStr}`,
            origin: 'LIVE_API',
            listPrice: live.listPricePerTargetUnit,
          };
        }
      }

      // Seleciona a melhor oferta promocional REAL para este produto (menor preço entre ofertas reais)
      const promoCandidates = liveOffersForProduct
        .filter((o) => o.isPromo && o.pricePerTargetUnit > 0)
        .sort((a, b) => a.pricePerTargetUnit - b.pricePerTargetUnit);

      let realPromo: PerishableTvPromoOffer | undefined = undefined;
      if (promoCandidates.length > 0) {
        const top = promoCandidates[0];
        activePromosCount++;
        const channel = top.promoChannel || 'ENCARTE';
        realPromo = {
          hasActivePromo: true,
          promoPrice: top.pricePerTargetUnit,
          regularPrice: top.listPricePerTargetUnit,
          chainName: top.chainName,
          chainId: top.chainId,
          mediaType: channel === 'CLUBE' ? 'APP_OFERTA' : 'TABLOIDE_ENCARTE',
          mediaChannel: channel,
          mediaLabel: top.promoLabel || `Oferta Oficial ${top.chainName}`,
          validity: top.promoValidity || `Vigente Hoje (${dateStr})`,
          highlightTag:
            top.chainId === 'mundial'
              ? 'ENCARTE MUNDIAL'
              : top.chainId === 'guanabara'
              ? 'ENCARTE GUANABARA'
              : `OFERTA ${top.chainName.split(' ')[0].toUpperCase()}`,
          adBroadcastTime: `Coletado ao vivo em ${dateStr} às ${timeStr}`,
          auditSource: `API Oficial ${top.chainName} • SKU: ${top.title}`,
          sourceUrl: top.sourceUrl,
          conditionNotes: `Produto verificado ao vivo: "${top.title}". Preço normalizado para ${prod.unit}.`,
        };
      }

      const liveCount = liveOffersForProduct.length;

      return {
        ...prod,
        chainPrices: nextPrices,
        chainMeta: nextMeta,
        promoOffer: realPromo,
        source:
          liveCount > 0
            ? `Consulta Real em ${liveCount} ${liveCount === 1 ? 'Rede RJ' : 'Redes RJ'} (API Oficial)`
            : 'Sem oferta online no momento • Editável manualmente',
        lastSurveyDate: liveCount > 0 ? `Ao vivo • ${dateStr} ${timeStr}` : `Verificado • ${dateStr} ${timeStr}`,
      };
    });

    const liveChains: LiveChainHealth[] = [
      {
        chainId: 'guanabara',
        chainName: 'Supermercados Guanabara',
        mode: 'LIVE_API',
        status: guanabaraRes.ok
          ? guanabaraRes.offers.length > 0
            ? 'ONLINE'
            : 'NO_OFFERS'
          : 'ERROR',
        matchedCount: matchedByChain.guanabara || 0,
        promosFound: promosByChain.guanabara || 0,
        endpointLabel: 'Site Oficial Guanabara (/produtos)',
      },
      {
        chainId: 'mundial',
        chainName: 'Supermercados Mundial',
        mode: 'LIVE_API',
        status: mundialRes.ok ? 'ONLINE' : 'ERROR',
        matchedCount: matchedByChain.mundial || 0,
        promosFound: promosByChain.mundial || 0,
        endpointLabel: 'GraphQL Oficial Encarte Mundial',
      },
      ...VTEX_CHAINS.map((c) => ({
        chainId: c.chainId,
        chainName: c.chainName,
        mode: 'LIVE_API' as const,
        status: vtexChainSuccess.has(c.chainId) ? ('ONLINE' as const) : ('NO_OFFERS' as const),
        matchedCount: matchedByChain[c.chainId] || 0,
        promosFound: promosByChain[c.chainId] || 0,
        endpointLabel: c.endpointLabel,
      })),
      ...MANUAL_ONLY_CHAINS.map((c) => ({
        chainId: c.chainId,
        chainName: c.chainName,
        mode: 'MANUAL_ONLY' as const,
        status: 'MANUAL_ONLY' as const,
        matchedCount: 0,
        promosFound: 0,
        endpointLabel: 'Sem API pública aberta (lançamento manual)',
      })),
    ];

    const verifiedSources = liveChains
      .filter((c) => c.mode === 'LIVE_API' && (c.status === 'ONLINE' || c.status === 'NO_OFFERS'))
      .map((c) =>
        c.status === 'NO_OFFERS'
          ? `${c.chainName} (${c.endpointLabel} — sem encarte publicado hoje)`
          : `${c.chainName} (${c.endpointLabel} — ${c.matchedCount} preços reais)`
      );

    const latencyMs = Date.now() - startTime;
    const auditHash = `LIVE-RJ-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}-${updatedPricesCount}`;

    return {
      syncedProducts,
      activePromosCount,
      updatedPricesCount,
      timestamp,
      timestampIso: now.toISOString(),
      latencyMs,
      verifiedSources,
      auditHash,
      liveChains,
      categorySynced: categoryId || 'ALL',
    };
  }
}

export const rjSupermarketsLiveScraper = new RjSupermarketsLiveScraper();
