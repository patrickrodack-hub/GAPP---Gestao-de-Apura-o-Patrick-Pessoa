import { 
  PerishableCategoryId, 
  PerishableCategoryDef, 
  RJSupermarketChain, 
  PerishableProductItem, 
  PerishableProductCalculatedStats, 
  CategorySummaryStats,
  PerishablesSnapshot,
  PerishableTvPromoOffer,
  PriceDiscrepancyItem,
  PerishablesAuditReport
} from '../types/perishablesQuotes';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';
import { ReportBrandingService } from './reportBrandingService';
import { PrintEngineService } from './printEngineService';
import { BgrjMarketDailyService } from './bgrjMarketDailyService';
import type { LiveChainHealth } from './rjSupermarketsLiveScraper';

const STORAGE_KEY = 'apuracao_boi_perishables_quotes_v12_live';

import { PERISHABLE_CATEGORIES, RJ_SUPERMARKET_CHAINS, INITIAL_PERISHABLE_PRODUCTS } from '../data/perishablesCatalog';
export { PERISHABLE_CATEGORIES, RJ_SUPERMARKET_CHAINS, INITIAL_PERISHABLE_PRODUCTS };

export class PerishablesQuotesService {
  /**
   * Cria o catálogo limpo (sem preços estáticos/simulados), pronto para receber
   * preços reais das APIs oficiais do RJ e lançamentos manuais do usuário.
   */
  public static getCleanCatalog(): PerishableProductItem[] {
    return INITIAL_PERISHABLE_PRODUCTS.map(p => ({
      ...p,
      chainPrices: {},
      chainMeta: {},
      promoOffer: undefined,
      source: 'Aguardando consulta ao vivo nas redes do RJ',
      lastSurveyDate: 'Não sincronizado'
    }));
  }

  /**
   * Garante paridade entre `product.promoOffer` (real) e `product.chainPrices[promo.chainId]`
   * sem jamais sobrescrever com tabelas estáticas fictícias.
   */
  public static syncProductWithAnnouncedPromo(product: PerishableProductItem): PerishableProductItem {
    const promo = product.promoOffer;
    if (promo && promo.hasActivePromo && promo.promoPrice > 0 && promo.chainId) {
      const isManual = product.chainMeta?.[promo.chainId]?.origin === 'MANUAL';
      if (isManual) return product;
      return {
        ...product,
        chainPrices: {
          ...product.chainPrices,
          [promo.chainId]: promo.promoPrice
        },
        promoOffer: promo
      };
    }
    return product;
  }

  public static syncAllProductsWithAnnouncedPromos(products: PerishableProductItem[]): PerishableProductItem[] {
    return products.map(p => this.syncProductWithAnnouncedPromo(p));
  }

  /**
   * Sincronização 100% REAL em Tempo Real com as APIs e Encartes Oficiais das Redes do RJ
   * via `/api/perishables/sync`. Nunca cai em fallback de preços estáticos simulados.
   */
  public static async syncAllPerishablesRealTime(
    inputProducts?: PerishableProductItem[],
    options?: {
      categoryId?: PerishableCategoryId;
      flvSubdivision?: 'TODOS' | import('../types/perishablesQuotes').FlvSubdivision;
      forceFresh?: boolean;
    }
  ): Promise<{
    syncedProducts: PerishableProductItem[];
    activePromosCount: number;
    updatedPricesCount: number;
    timestamp: string;
    latencyMs: number;
    verifiedSources: string[];
    auditHash: string;
    liveChains: LiveChainHealth[];
  }> {
    const prods = inputProducts && inputProducts.length > 0 ? inputProducts : this.getProducts();

    // Envia apenas os itens da aba/subdivisão ativa para manter o payload leve e rápido
    const payloadProducts = options?.categoryId
      ? prods.filter(p => {
          if (p.categoryId !== options.categoryId) return false;
          if (
            options.categoryId === 'hortifruti_flv' &&
            options.flvSubdivision &&
            options.flvSubdivision !== 'TODOS' &&
            p.flvSubdivision !== options.flvSubdivision
          ) {
            return false;
          }
          return true;
        })
      : prods;

    const res = await fetch('/api/perishables/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        products: payloadProducts,
        categoryId: options?.categoryId,
        flvSubdivision: options?.flvSubdivision,
        forceFresh: options?.forceFresh ?? true
      }),
      signal: AbortSignal.timeout(30000)
    });

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const errJson = await res.json();
          const msg =
            (typeof errJson?.message === 'string' && errJson.message) ||
            (typeof errJson?.error?.message === 'string' && errJson.error.message) ||
            (typeof errJson?.error === 'string' && errJson.error) ||
            (typeof errJson?.error?.code === 'string' && `${errJson.error.code}`) ||
            '';
          if (msg) detail = `${detail}: ${msg}`;
        } else {
          const text = (await res.text()).trim();
          if (text && !text.startsWith('<')) {
            detail = `${detail}: ${text.slice(0, 140)}`;
          }
        }
      } catch {
        // ignora erro de parse
      }
      throw new Error(`Falha ao consultar APIs oficiais dos supermercados do RJ (${detail}).`);
    }

    const data = await res.json();
    if (!data || !Array.isArray(data.syncedProducts)) {
      throw new Error('Resposta inválida do servidor de cotação ao vivo.');
    }

    // Mescla os itens sincronizados de volta na lista completa preservando as demais abas
    const syncedById = new Map<string, PerishableProductItem>();
    for (const item of data.syncedProducts as PerishableProductItem[]) {
      if (item && item.id) syncedById.set(item.id, item);
    }
    const mergedProducts = prods.map(p => syncedById.get(p.id) || p);

    this.saveProducts(mergedProducts);
    BgrjMarketDailyService.markDailyCheckCompleted();

    return {
      syncedProducts: mergedProducts,
      activePromosCount: Number(data.activePromosCount || 0),
      updatedPricesCount: Number(data.updatedPricesCount || 0),
      timestamp: data.timestamp || 'Hoje',
      latencyMs: Number(data.latencyMs || 0),
      verifiedSources: Array.isArray(data.verifiedSources) ? data.verifiedSources : [],
      auditHash: data.auditHash || '',
      liveChains: Array.isArray(data.liveChains) ? data.liveChains : []
    };
  }

  /**
   * Obtém a lista de produtos armazenada localmente (apenas preços reais sincronizados
   * ou digitados manualmente). Caso vazia, retorna o catálogo limpo sem valores simulados.
   */
  public static getProducts(): PerishableProductItem[] {
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            // Garante que novos itens do catálogo existam mesmo se o localStorage for antigo
            const byId = new Map<string, PerishableProductItem>();
            parsed.forEach((item: PerishableProductItem) => {
              if (item && item.id) byId.set(item.id, item);
            });
            return this.getCleanCatalog().map(cleanItem => {
              const saved = byId.get(cleanItem.id);
              if (!saved) return cleanItem;
              return {
                ...cleanItem,
                chainPrices: saved.chainPrices || {},
                chainMeta: saved.chainMeta || {},
                promoOffer: saved.promoOffer,
                source: saved.source || cleanItem.source,
                lastSurveyDate: saved.lastSurveyDate || cleanItem.lastSurveyDate
              };
            });
          }
        }
      }
    } catch (e) {
      console.warn('Erro ao ler perecíveis do localStorage, iniciando catálogo limpo:', e);
    }

    return this.getCleanCatalog();
  }

  /**
   * Salva cotações reais e edições manuais no localStorage
   */
  public static saveProducts(products: PerishableProductItem[]): void {
    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
      }
    } catch (e) {
      console.error('Erro ao salvar produtos no localStorage:', e);
    }
  }

  /**
   * Atualiza manualmente o preço de uma rede para um produto.
   * Marca a célula com `origin: 'MANUAL'` para que futuras sincronizações respeitem o valor digitado.
   */
  public static updateProductChainPrice(productId: string, chainId: string, newPrice: number): PerishableProductItem[] {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const syncedAt = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const rounded = Math.max(0, Number(newPrice.toFixed(2)));

    const list = this.getProducts().map(item => {
      if (item.id === productId) {
        const nextPrices = { ...item.chainPrices };
        const nextMeta = { ...(item.chainMeta || {}) };

        if (rounded > 0) {
          nextPrices[chainId] = rounded;
          nextMeta[chainId] = {
            matchedProductName: 'Pesquisa Manual do Usuário',
            syncedAt,
            origin: 'MANUAL'
          };
        } else {
          delete nextPrices[chainId];
          delete nextMeta[chainId];
        }

        return {
          ...item,
          chainPrices: nextPrices,
          chainMeta: nextMeta,
          lastSurveyDate: `Editado Manualmente • Hoje, ${pad(now.getHours())}:${pad(now.getMinutes())}`
        };
      }
      return item;
    });
    this.saveProducts(list);
    return list;
  }

  /**
   * Executa o rastreamento REAL de promoções e encartes oficiais das redes do RJ
   * consultando ao vivo `/api/perishables/sync` para a categoria ativa (ou todas).
   */
  public static async scanTvAndEncartePromotions(
    categoryId?: PerishableCategoryId,
    forceFresh = true,
    flvSubdivision?: 'TODOS' | import('../types/perishablesQuotes').FlvSubdivision
  ): Promise<{
    scannedCount: number;
    activePromosCount: number;
    updatedCompetitorPricesCount: number;
    promosByChannel: {
      TV: number;
      ENCARTE: number;
      CLUBE: number;
      LAMINA: number;
      REDES: number;
    };
    promosByChain: Record<string, number>;
    products: PerishableProductItem[];
    scanTimestamp: string;
    monitoredChannels: string[];
    latencyMs?: number;
    auditHash?: string;
    endpointStatus?: string;
    liveChains?: LiveChainHealth[];
  }> {
    const syncData = await this.syncAllPerishablesRealTime(undefined, {
      categoryId,
      flvSubdivision,
      forceFresh
    });

    const updated = syncData.syncedProducts;
    const scopedProducts = categoryId
      ? updated.filter(p => {
          if (p.categoryId !== categoryId) return false;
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
      : updated;

    const promosByChannel = {
      TV: 0,
      ENCARTE: 0,
      CLUBE: 0,
      LAMINA: 0,
      REDES: 0
    };
    const promosByChain: Record<string, number> = {};
    let totalActivePromos = 0;

    updated.forEach(p => {
      const promo = p.promoOffer;
      if (promo && promo.hasActivePromo && promo.promoPrice > 0) {
        totalActivePromos++;
        const channel = promo.mediaChannel || (promo.mediaType.startsWith('TV') ? 'TV' : 'ENCARTE');
        if (channel in promosByChannel) {
          promosByChannel[channel as keyof typeof promosByChannel]++;
        }
        const chain = promo.chainId || 'geral';
        promosByChain[chain] = (promosByChain[chain] || 0) + 1;
      }
    });

    return {
      scannedCount: scopedProducts.length,
      activePromosCount: totalActivePromos,
      updatedCompetitorPricesCount: syncData.updatedPricesCount,
      promosByChannel,
      promosByChain,
      products: updated,
      scanTimestamp: syncData.timestamp,
      monitoredChannels: syncData.verifiedSources,
      latencyMs: syncData.latencyMs,
      auditHash: syncData.auditHash,
      endpointStatus: 'LIVE_API_REALTIME',
      liveChains: syncData.liveChains
    };
  }

  /**
   * Executa a auditoria de paridade comparando apenas `p.promoOffer` (real)
   * com o valor registrado na coluna da respectiva rede na tabela.
   */
  public static async auditProductParity(products: PerishableProductItem[]): Promise<PerishablesAuditReport> {
    const startTime = Date.now();
    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    const timestamp = `Hoje, ${timeStr}`;

    try {
      if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
        const resp = await fetch('/api/perishables/tv-promos/audit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ products })
        });
        if (resp.ok) {
          return await resp.json();
        }
      }
    } catch (e) {
      console.warn('[auditProductParity] Usando auditoria local:', e);
    }

    const discrepancies: PriceDiscrepancyItem[] = [];
    let promosAudited = 0;
    let parityCount = 0;

    products.forEach(p => {
      const promo = p.promoOffer;
      if (promo && promo.hasActivePromo && promo.promoPrice > 0 && promo.chainId) {
        promosAudited++;
        const processedPrice = p.chainPrices[promo.chainId] || 0;
        const announcedPrice = promo.promoPrice;
        const diffValue = Number((processedPrice - announcedPrice).toFixed(2));
        const hasDiscrepancy = Math.abs(diffValue) > 0.009;

        if (hasDiscrepancy) {
          const diffPercent = announcedPrice > 0 ? Number(((diffValue / announcedPrice) * 100).toFixed(1)) : 0;
          const chain = RJ_SUPERMARKET_CHAINS.find(c => c.id === promo.chainId);

          discrepancies.push({
            id: `disc-${p.id}-${promo.chainId}-${Date.now()}`,
            productId: p.id,
            productCode: p.productCode,
            productName: p.name,
            categoryId: p.categoryId,
            flvSubdivision: p.flvSubdivision,
            chainId: promo.chainId,
            chainName: promo.chainName || chain?.name || promo.chainId,
            announcedPrice,
            processedPrice,
            diffValue,
            diffPercent,
            mediaChannel: promo.mediaChannel || (promo.mediaType.startsWith('TV') ? 'TV' : 'ENCARTE'),
            mediaLabel: promo.mediaLabel,
            validity: promo.validity,
            adBroadcastTime: promo.adBroadcastTime || timestamp,
            auditSource: promo.auditSource,
            severity: Math.abs(diffPercent) > 15 ? 'CRITICAL' : 'WARNING',
            timestamp,
            resolved: false
          });
        } else {
          parityCount++;
        }
      }
    });

    const discrepancyCount = discrepancies.length;
    const totalAudited = products.length;
    const integrityScore = promosAudited > 0
      ? Number(((parityCount / promosAudited) * 100).toFixed(1))
      : 100;

    const auditHash = `AUDIT-CLIENT-${now.getFullYear()}${now.getMonth() + 1}${now.getDate()}-${discrepancyCount}-${Date.now().toString().slice(-4)}`;

    return {
      timestamp,
      latencyMs: Date.now() - startTime,
      status: discrepancyCount === 0 ? 'AUDITED_CONFORMANT' : 'DISCREPANCIES_FOUND',
      totalProductsAudited: totalAudited,
      promosAudited,
      parityCount,
      discrepancyCount,
      integrityScore,
      discrepancies,
      auditHash,
      verifiedSources: [
        'Prezunic RJ • API Oficial de Catálogo Online (VTEX)',
        'Atacadão RJ • API Oficial de Catálogo Online (VTEX)',
        'Supermercados Mundial • API Oficial de Encartes (GraphQL)',
        'Zona Sul & Hortifruti RJ • APIs Oficiais de Catálogo (VTEX)',
        'Supermercados Guanabara • Portal Oficial de Ofertas (/produtos)'
      ]
    };
  }

  /**
   * Harmoniza discrepâncias entre `p.promoOffer` (real) e a célula correspondente da rede.
   */
  public static async harmonizeProducts(products: PerishableProductItem[]): Promise<{
    reconciledProducts: PerishableProductItem[];
    resolvedCount: number;
  }> {
    try {
      if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
        const resp = await fetch('/api/perishables/tv-promos/harmonize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ products })
        });
        if (resp.ok) {
          const result = await resp.json();
          this.saveProducts(result.reconciledProducts);
          return result;
        }
      }
    } catch (e) {
      console.warn('[harmonizeProducts] Usando harmonização local:', e);
    }

    let resolvedCount = 0;
    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

    const reconciledProducts = products.map(p => {
      const promo = p.promoOffer;
      if (promo && promo.hasActivePromo && promo.promoPrice > 0 && promo.chainId) {
        const currentPrice = p.chainPrices[promo.chainId] || 0;
        if (Math.abs(currentPrice - promo.promoPrice) > 0.009) {
          resolvedCount++;
        }
        return {
          ...p,
          chainPrices: {
            ...p.chainPrices,
            [promo.chainId]: promo.promoPrice
          },
          promoOffer: promo,
          lastSurveyDate: `Harmonizado com Oferta Oficial • Hoje, ${timeStr}`
        };
      }
      return p;
    });

    this.saveProducts(reconciledProducts);

    return {
      reconciledProducts,
      resolvedCount
    };
  }

  /**
   * Limpa o cache local e edições manuais, retornando o catálogo zerado pronto para nova consulta ao vivo.
   */
  public static resetToOfficialRJBaseline(): PerishableProductItem[] {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignorar
    }
    const clean = this.getCleanCatalog();
    this.saveProducts(clean);
    return clean;
  }

  /**
   * Calcula estatísticas comparativas para um único produto (mín, máx, média, spread e oferta real)
   */
  public static calculateProductStats(item: PerishableProductItem): PerishableProductCalculatedStats {
    const validEntries = Object.entries(item.chainPrices || {}).filter(([_, price]) => price > 0);
    const promo = item.promoOffer;

    if (validEntries.length === 0) {
      return {
        productId: item.id,
        productName: item.name,
        minPrice: 0,
        cheapestChain: 'N/A',
        maxPrice: 0,
        priciestChain: 'N/A',
        avgPrice: 0,
        spread: 0,
        spreadPercent: 0,
        validQuotesCount: 0,
        promoOffer: promo
      };
    }

    let minPrice = Infinity;
    let cheapestChain = '';
    let maxPrice = -Infinity;
    let priciestChain = '';
    let sum = 0;

    validEntries.forEach(([chainId, price]) => {
      sum += price;
      if (price < minPrice) {
        minPrice = price;
        const chain = RJ_SUPERMARKET_CHAINS.find(c => c.id === chainId);
        cheapestChain = chain ? chain.shortName : chainId;
      }
      if (price > maxPrice) {
        maxPrice = price;
        const chain = RJ_SUPERMARKET_CHAINS.find(c => c.id === chainId);
        priciestChain = chain ? chain.shortName : chainId;
      }
    });

    const avgPrice = Number((sum / validEntries.length).toFixed(2));
    const spread = Number((maxPrice - minPrice).toFixed(2));
    const spreadPercent = avgPrice > 0 ? Number(((spread / avgPrice) * 100).toFixed(1)) : 0;

    return {
      productId: item.id,
      productName: item.name,
      minPrice,
      cheapestChain,
      maxPrice,
      priciestChain,
      avgPrice,
      spread,
      spreadPercent,
      validQuotesCount: validEntries.length,
      promoOffer: promo
    };
  }

  /**
   * Calcula o resumo executivo para uma categoria inteira considerando apenas itens com cotações reais.
   */
  public static calculateCategorySummary(
    categoryId: PerishableCategoryId,
    products: PerishableProductItem[],
    flvSubdivision?: 'TODOS' | import('../types/perishablesQuotes').FlvSubdivision
  ): CategorySummaryStats {
    let categoryProducts = products.filter(p => p.categoryId === categoryId);
    if (categoryId === 'hortifruti_flv' && flvSubdivision && flvSubdivision !== 'TODOS') {
      categoryProducts = categoryProducts.filter(p => p.flvSubdivision === flvSubdivision);
    }

    if (categoryProducts.length === 0) {
      return {
        categoryId,
        totalProducts: 0,
        avgPriceCategory: 0,
        minPriceCategory: 0,
        cheapestChainOverall: 'N/A',
        maxPriceCategory: 0,
        priciestChainOverall: 'N/A',
        avgSpread: 0,
        lastUpdatedDate: 'Hoje'
      };
    }

    let sumAvg = 0;
    let quotedCount = 0;
    let globalMin = Infinity;
    let globalMax = -Infinity;
    let cheapestChain = '';
    let priciestChain = '';
    let sumSpread = 0;
    let spreadCount = 0;

    categoryProducts.forEach(prod => {
      const stats = this.calculateProductStats(prod);
      if (stats.validQuotesCount > 0) {
        sumAvg += stats.avgPrice;
        quotedCount++;
        if (stats.validQuotesCount > 1) {
          sumSpread += stats.spread;
          spreadCount++;
        }
        if (stats.minPrice < globalMin && stats.minPrice > 0) {
          globalMin = stats.minPrice;
          cheapestChain = stats.cheapestChain;
        }
        if (stats.maxPrice > globalMax) {
          globalMax = stats.maxPrice;
          priciestChain = stats.priciestChain;
        }
      }
    });

    return {
      categoryId,
      totalProducts: categoryProducts.length,
      avgPriceCategory: quotedCount > 0 ? Number((sumAvg / quotedCount).toFixed(2)) : 0,
      minPriceCategory: globalMin === Infinity ? 0 : globalMin,
      cheapestChainOverall: cheapestChain || '—',
      maxPriceCategory: globalMax === -Infinity ? 0 : globalMax,
      priciestChainOverall: priciestChain || '—',
      avgSpread: spreadCount > 0 ? Number((sumSpread / spreadCount).toFixed(2)) : 0,
      lastUpdatedDate: 'Hoje'
    };
  }

  /**
   * Exporta a tabela da categoria ou de todas as abas para Excel (.xlsx) com formatação profissional
   */
  public static async exportCategoryToExcel(
    categoryId: PerishableCategoryId, 
    products: PerishableProductItem[],
    flvSubdivision?: 'TODOS' | import('../types/perishablesQuotes').FlvSubdivision
  ): Promise<void> {
    const category = PERISHABLE_CATEGORIES.find(c => c.id === categoryId);
    const subLabel = categoryId === 'hortifruti_flv' && flvSubdivision && flvSubdivision !== 'TODOS' ? ` - ${flvSubdivision}` : '';
    const categoryName = (category ? category.label : 'PERECIVEIS') + subLabel;
    let items = products.filter(p => p.categoryId === categoryId);
    if (categoryId === 'hortifruti_flv' && flvSubdivision && flvSubdivision !== 'TODOS') {
      items = items.filter(p => p.flvSubdivision === flvSubdivision);
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'GAPP - PATRICK PESSOA • Apuração do Boi RJ';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet(categoryName.substring(0, 31));

    // Estilos de cabeçalho
    sheet.columns = [
      { header: 'CÓDIGO', key: 'code', width: 14 },
      { header: 'PRODUTO / ESPECIFICAÇÃO', key: 'product', width: 34 },
      { header: 'UNID.', key: 'unit', width: 8 },
      ...RJ_SUPERMARKET_CHAINS.map(c => ({
        header: c.shortName.toUpperCase(),
        key: c.id,
        width: 14
      })),
      { header: 'OFERTA TV / ENCARTE', key: 'promoPrice', width: 18 },
      { header: 'REDE / CANAL TV', key: 'promoMedia', width: 26 },
      { header: 'VIGÊNCIA OFERTA', key: 'promoValidity', width: 18 },
      { header: 'MENOR RJ', key: 'min', width: 14 },
      { header: 'MAIOR RJ', key: 'max', width: 14 },
      { header: 'MÉDIA RJ', key: 'avg', width: 14 },
      { header: 'SPREAD (R$)', key: 'spread', width: 14 },
      { header: 'FONTE OFICIAL', key: 'source', width: 28 }
    ];

    // Título Superior
    sheet.spliceRows(1, 0, 
      ['GAPP - PATRICK PESSOA • COTAÇÃO OFICIAL DE PERECÍVEIS • 12 REDES DO RIO DE JANEIRO'],
      [`CATEGORIA: ${categoryName} • BASE OFICIAL: ASSERJ / PROCON-RJ / SEFAZ-RJ / RADAR TV RJ • DESENVOLVEDOR: PATRICK PESSOA`],
      ['']
    );

    sheet.mergeCells('A1:W1');
    sheet.mergeCells('A2:W2');

    sheet.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
    sheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF113829' } };
    sheet.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };

    sheet.getCell('A2').font = { bold: true, size: 10, color: { argb: 'FFE2E8F0' } };
    sheet.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    sheet.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

    // Linha de cabeçalho da tabela (linha 4)
    const headerRow = sheet.getRow(4);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 9 };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
    headerRow.height = 24;

    headerRow.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF113829' } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'medium', color: { argb: 'FFFFFFFF' } }
      };
    });

    // Inserção dos produtos
    items.forEach(item => {
      const stats = this.calculateProductStats(item);
      const promo = item.promoOffer;
      const rowValues: any = {
        code: item.productCode,
        product: item.flvSubdivision ? `[${item.flvSubdivision}] ${item.name}` : item.name,
        unit: item.unit.replace('R$/', ''),
        promoPrice: promo && promo.hasActivePromo ? promo.promoPrice : null,
        promoMedia: promo && promo.hasActivePromo ? `${promo.chainName} (${promo.mediaLabel})` : 'Sem oferta ativa',
        promoValidity: promo && promo.hasActivePromo ? promo.validity : '-',
        min: stats.minPrice,
        max: stats.maxPrice,
        avg: stats.avgPrice,
        spread: stats.spread,
        source: item.source
      };

      RJ_SUPERMARKET_CHAINS.forEach(c => {
        rowValues[c.id] = item.chainPrices[c.id] || 0;
      });

      const row = sheet.addRow(rowValues);
      row.height = 20;
      row.font = { size: 9 };

      // Alinhamentos
      row.getCell('code').alignment = { horizontal: 'center' };
      row.getCell('unit').alignment = { horizontal: 'center' };
      row.getCell('product').alignment = { horizontal: 'left' };
      row.getCell('promoMedia').alignment = { horizontal: 'left' };
      row.getCell('promoValidity').alignment = { horizontal: 'center' };

      // Formatar valores monetários das 12 redes
      RJ_SUPERMARKET_CHAINS.forEach(c => {
        const cell = row.getCell(c.id);
        cell.numFmt = '"R$ "#,##0.00';
        cell.alignment = { horizontal: 'right' };
        if (cell.value === stats.minPrice && stats.minPrice > 0) {
          cell.font = { bold: true, color: { argb: 'FF047857' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
        }
      });

      // Formatar coluna Oferta TV
      const promoCell = row.getCell('promoPrice');
      if (promoCell.value) {
        promoCell.numFmt = '"R$ "#,##0.00';
        promoCell.font = { bold: true, color: { argb: 'FF92400E' } };
        promoCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
        promoCell.alignment = { horizontal: 'right' };
      }

      const minCell = row.getCell('min');
      minCell.numFmt = '"R$ "#,##0.00';
      minCell.font = { bold: true, color: { argb: 'FF047857' } };
      minCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };

      const maxCell = row.getCell('max');
      maxCell.numFmt = '"R$ "#,##0.00';
      maxCell.font = { bold: true, color: { argb: 'FFBE123C' } };

      const avgCell = row.getCell('avg');
      avgCell.numFmt = '"R$ "#,##0.00';
      avgCell.font = { bold: true };

      const spreadCell = row.getCell('spread');
      spreadCell.numFmt = '"R$ "#,##0.00';
    });

    await ReportBrandingService.embedExcelLogoAndFooter(
      workbook,
      sheet,
      23,
      `Cotação Oficial de Perecíveis RJ • ${categoryName}`
    );

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Cotacao_Pereciveis_RJ_${categoryName.replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`;
    a.click();
    window.URL.revokeObjectURL(url);
  }

  /**
   * Gera e faz o download de um relatório completo em PDF em formato Paisagem com Logo e Cabeçalho/Rodapé Padrão
   */
  public static async generateAndDownloadPdf(
    categoryId: PerishableCategoryId, 
    products: PerishableProductItem[],
    flvSubdivision?: 'TODOS' | import('../types/perishablesQuotes').FlvSubdivision
  ): Promise<void> {
    const category = PERISHABLE_CATEGORIES.find(c => c.id === categoryId);
    const subLabel = categoryId === 'hortifruti_flv' && flvSubdivision && flvSubdivision !== 'TODOS' ? ` • ${flvSubdivision}` : '';
    const categoryName = (category ? category.label : 'PERECÍVEIS') + subLabel;
    let items = products.filter(p => p.categoryId === categoryId);
    if (categoryId === 'hortifruti_flv' && flvSubdivision && flvSubdivision !== 'TODOS') {
      items = items.filter(p => p.flvSubdivision === flvSubdivision);
    }

    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4'
    });

    const today = new Date().toLocaleDateString('pt-BR');
    const startY = await ReportBrandingService.drawPdfHeader(doc, {
      title: `COTAÇÃO OFICIAL DE PERECÍVEIS NO VAREJO RJ • ${categoryName}`,
      subtitle: `Sub-Aba: ${categoryName} • 12 Redes RJ + Radar de Ofertas de TV e Encartes • ASSERJ / Procon-RJ / SEFAZ-RJ`,
      departmentTag: 'AUDITORIA DE PERECÍVEIS & RADAR DE TV / ENCARTE RJ',
      rightMetaLines: [
        `Emissão: ${today}`,
        'Sistema: GAPP - PATRICK PESSOA v11.1',
        'Desenvolvedor: Patrick Pessoa'
      ],
      themeColor: 'forest'
    });

    // Preparar dados da tabela
    const tableHeaders = [
      'Produto',
      'Unid.',
      ...RJ_SUPERMARKET_CHAINS.map(c => c.shortName),
      'Oferta TV/Encarte',
      'Mídia / Rede TV',
      'Menor RJ',
      'Maior RJ',
      'Média RJ'
    ];

    const tableRows = items.map(item => {
      const stats = this.calculateProductStats(item);
      const promo = item.promoOffer;
      const promoStr = promo && promo.hasActivePromo ? `R$ ${promo.promoPrice.toFixed(2)}` : '-';
      const promoMediaStr = promo && promo.hasActivePromo 
        ? `${promo.chainName.split(' ')[0]} (${promo.mediaType.includes('GLOBO') ? 'TV Globo' : promo.mediaType.includes('RECORD') ? 'TV Record' : 'Encarte'})` 
        : '-';

      return [
        item.flvSubdivision ? `[${item.flvSubdivision}] ${item.name}` : item.name,
        item.unit.replace('R$/', ''),
        ...RJ_SUPERMARKET_CHAINS.map(c => {
          const val = item.chainPrices[c.id];
          return val ? `R$ ${val.toFixed(2)}` : '-';
        }),
        promoStr,
        promoMediaStr,
        `R$ ${stats.minPrice.toFixed(2)}`,
        `R$ ${stats.maxPrice.toFixed(2)}`,
        `R$ ${stats.avgPrice.toFixed(2)}`
      ];
    });

    autoTable(doc, {
      startY,
      margin: { bottom: 14 },
      head: [tableHeaders],
      body: tableRows,
      theme: 'grid',
      styles: {
        fontSize: 6.8,
        cellPadding: 1.5,
        font: 'helvetica'
      },
      headStyles: {
        fillColor: [17, 56, 41],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center'
      },
      columnStyles: {
        0: { halign: 'left', fontStyle: 'bold', cellWidth: 34 },
        1: { halign: 'center', cellWidth: 9 },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right' },
        7: { halign: 'right' },
        8: { halign: 'right' },
        9: { halign: 'right' },
        10: { halign: 'right' },
        11: { halign: 'right' },
        12: { halign: 'right' },
        13: { halign: 'right' },
        14: { halign: 'right', fontStyle: 'bold', textColor: [180, 83, 9] }, // Oferta TV
        15: { halign: 'center', fontSize: 6 }, // Mídia TV
        16: { halign: 'right', fontStyle: 'bold', textColor: [4, 120, 87] },
        17: { halign: 'right', fontStyle: 'bold', textColor: [190, 18, 60] },
        18: { halign: 'right', fontStyle: 'bold', textColor: [15, 23, 42] }
      },
      foot: [
        [
          'MÉDIA GERAL DA CATEGORIA',
          '-',
          ...RJ_SUPERMARKET_CHAINS.map(c => {
            let sum = 0;
            let count = 0;
            items.forEach(it => {
              const val = it.chainPrices[c.id];
              if (val > 0) {
                sum += val;
                count++;
              }
            });
            return count > 0 ? `R$ ${(sum / count).toFixed(2)}` : '-';
          }),
          '-',
          '-',
          '-',
          '-',
          '-'
        ]
      ],
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 7
      }
    });

    await ReportBrandingService.drawPdfFooterAllPages(doc, {
      documentCode: `GAPP-PERECIVEIS-${categoryId.toUpperCase()}`,
      extraRightText: 'Base Oficial RJ: ASSERJ / Procon-RJ / SEFAZ-RJ / Clipping TV Aberta'
    });

    doc.save(`Cotacao_Pereciveis_RJ_${categoryName.replace(/[^a-zA-Z0-9]/g, '_')}_${today.replace(/\//g, '-')}.pdf`);
  }

  /**
   * Imprime o relatório da categoria de perecíveis com Cabeçalho e Rodapé Padronizados e Logo Oficial
   */
  public static printCategoryReport(
    categoryId: PerishableCategoryId, 
    products: PerishableProductItem[],
    flvSubdivision?: 'TODOS' | import('../types/perishablesQuotes').FlvSubdivision
  ): void {
    const category = PERISHABLE_CATEGORIES.find(c => c.id === categoryId);
    const subLabel = categoryId === 'hortifruti_flv' && flvSubdivision && flvSubdivision !== 'TODOS' ? ` • ${flvSubdivision}` : '';
    const categoryName = (category ? category.label : 'PERECÍVEIS') + subLabel;
    let items = products.filter(p => p.categoryId === categoryId);
    if (categoryId === 'hortifruti_flv' && flvSubdivision && flvSubdivision !== 'TODOS') {
      items = items.filter(p => p.flvSubdivision === flvSubdivision);
    }

    const headerHtml = ReportBrandingService.getHtmlHeader({
      title: `COTAÇÃO OFICIAL DE PERECÍVEIS NO VAREJO RJ • ${categoryName}`,
      subtitle: `Sub-Aba: ${categoryName} • 12 Redes Supermercadistas + Radar de Ofertas de TV e Encartes • ASSERJ / Procon-RJ / SEFAZ-RJ`,
      departmentTag: 'AUDITORIA DE PERECÍVEIS & BENCHMARKING 12 REDES RJ',
      themeColor: 'forest'
    });

    const footerHtml = ReportBrandingService.getHtmlFooter({
      documentCode: `GAPP-PERECIVEIS-${categoryId.toUpperCase()}`,
      extraRightText: 'Preços Reais de Gôndola, Balcão e Encartes de Oferta TV RJ'
    });

    const rowsHtml = items.map((item, idx) => {
      const stats = this.calculateProductStats(item);
      const promo = item.promoOffer;
      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      const chainCells = RJ_SUPERMARKET_CHAINS.map(c => {
        const val = item.chainPrices[c.id] || 0;
        const isMin = val === stats.minPrice && val > 0;
        const isMax = val === stats.maxPrice && val > 0;
        const colorStyle = isMin
          ? 'background:#ecfdf5;color:#047857;font-weight:800;'
          : isMax
          ? 'background:#fff1f2;color:#be123c;font-weight:700;'
          : '';
        return `<td style="text-align:right;font-family:monospace;padding:4px 5px;border:1px solid #cbd5e1;${colorStyle}">${val > 0 ? `R$ ${val.toFixed(2)}` : '-'}</td>`;
      }).join('');

      const promoCellHtml = promo && promo.hasActivePromo
        ? `<td style="text-align:right;font-family:monospace;padding:4px 5px;border:1px solid #cbd5e1;background:#fef3c7;color:#92400e;font-weight:800;" title="${promo.chainName} - ${promo.mediaLabel}">
             R$ ${promo.promoPrice.toFixed(2)}
             <span style="display:block;font-size:6pt;color:#78350f;font-weight:normal;">${promo.chainName.split(' ')[0]}</span>
           </td>`
        : `<td style="text-align:center;padding:4px 5px;border:1px solid #cbd5e1;color:#94a3b8;">-</td>`;

      return `
        <tr style="background:${bg};">
          <td style="padding:4px 6px;border:1px solid #cbd5e1;font-weight:700;color:#0f172a;">${item.flvSubdivision ? `<span style="color:#047857;font-size:6.5pt;">[${item.flvSubdivision}]</span> ` : ''}${item.name}</td>
          <td style="padding:4px 4px;border:1px solid #cbd5e1;text-align:center;font-weight:700;color:#475569;">${item.unit.replace('R$/', '')}</td>
          ${chainCells}
          ${promoCellHtml}
          <td style="padding:4px 5px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:800;background:#d1fae5;color:#065f46;">R$ ${stats.minPrice.toFixed(2)}</td>
          <td style="padding:4px 5px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:800;background:#ffe4e6;color:#9f1239;">R$ ${stats.maxPrice.toFixed(2)}</td>
          <td style="padding:4px 5px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:800;background:#f1f5f9;color:#0f172a;">R$ ${stats.avgPrice.toFixed(2)}</td>
        </tr>
      `;
    }).join('');

    const html = `
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <title>Cotação de Perecíveis RJ - ${categoryName} - GAPP - PATRICK PESSOA</title>
        <style>
          @page { size: A4 landscape; margin: 8mm 10mm; }
          * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; margin: 0; padding: 0; color: #0f172a; font-size: 8pt; background: #fff; }
          table { width: 100%; border-collapse: collapse; font-size: 7.2pt; margin-bottom: 8px; }
          th { background: #113829; color: #fff; padding: 5px 4px; font-weight: 800; text-transform: uppercase; border: 1px solid #0d2c20; font-size: 6.8pt; }
        </style>
      </head>
      <body>
        ${headerHtml}
        <table>
          <thead>
            <tr>
              <th style="text-align:left;">Produto / Especificação</th>
              <th>Unid.</th>
              ${RJ_SUPERMARKET_CHAINS.map(c => `<th>${c.shortName}</th>`).join('')}
              <th style="background:#b45309;">Oferta TV / Encarte</th>
              <th>Menor RJ</th>
              <th>Maior RJ</th>
              <th>Média RJ</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
        ${footerHtml}
      </body>
      </html>
    `;

    PrintEngineService.printDocument(html, {
      documentTitle: `Cotacao_Pereciveis_RJ_${categoryName}`,
      landscape: true
    });
  }

  /**
   * Gera texto formatado para envio no WhatsApp
   */
  public static generateWhatsAppSummary(
    categoryId: PerishableCategoryId, 
    products: PerishableProductItem[],
    flvSubdivision?: 'TODOS' | import('../types/perishablesQuotes').FlvSubdivision
  ): string {
    const category = PERISHABLE_CATEGORIES.find(c => c.id === categoryId);
    const subLabel = categoryId === 'hortifruti_flv' && flvSubdivision && flvSubdivision !== 'TODOS' ? ` • ${flvSubdivision}` : '';
    const categoryName = (category ? category.label : 'PERECÍVEIS') + subLabel;
    let items = products.filter(p => p.categoryId === categoryId);
    if (categoryId === 'hortifruti_flv' && flvSubdivision && flvSubdivision !== 'TODOS') {
      items = items.filter(p => p.flvSubdivision === flvSubdivision);
    }
    const summary = this.calculateCategorySummary(categoryId, products, flvSubdivision);

    let text = `*📊 GAPP - PATRICK PESSOA • COTAÇÃO DE PERECÍVEIS RJ • ${categoryName}*\n`;
    text += `*Base:* 12 Redes Supermercadistas + Radar de Comerciais de TV e Encartes RJ (ASSERJ / Procon-RJ / SEFAZ)\n`;
    text += `*Média do Segmento:* R$ ${summary.avgPriceCategory.toFixed(2)}\n`;
    text += `*Rede Mais Competitiva:* ${summary.cheapestChainOverall}\n\n`;

    items.forEach(item => {
      const stats = this.calculateProductStats(item);
      const promo = item.promoOffer;
      const prefix = item.flvSubdivision ? `[${item.flvSubdivision}] ` : '';
      text += `🥩 *${prefix}${item.name}*\n`;
      if (promo && promo.hasActivePromo) {
        text += `📺 *OFERTA TV/ENCARTE:* R$ ${promo.promoPrice.toFixed(2)} (${promo.chainName} • ${promo.mediaLabel})\n`;
      }
      text += `• Menor: R$ ${stats.minPrice.toFixed(2)} (${stats.cheapestChain})\n`;
      text += `• Maior: R$ ${stats.maxPrice.toFixed(2)} (${stats.priciestChain})\n`;
      text += `• Média 12 Redes: *R$ ${stats.avgPrice.toFixed(2)}*\n\n`;
    });

    text += `_Gerado via GAPP - PATRICK PESSOA • Gestão Apuração do Boi v11.1 • Patrick Pessoa_`;
    return encodeURIComponent(text);
  }
}
