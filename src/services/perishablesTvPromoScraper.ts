import type {
  PerishableProductItem,
  PerishableTvPromoOffer,
  PriceDiscrepancyItem,
  PerishablesAuditReport,
  PerishableCategoryId,
  FlvSubdivision,
} from '../types/perishablesQuotes.js';
import { RJ_SUPERMARKET_CHAINS, INITIAL_PERISHABLE_PRODUCTS } from '../data/perishablesCatalog.js';
import { rjSupermarketsLiveScraper } from './rjSupermarketsLiveScraper.js';
import type { LiveChainHealth } from './rjSupermarketsLiveScraper.js';

/**
 * SERVIÇO REAL DE CONSULTA E AUDITORIA DE PREÇOS & OFERTAS DAS REDES DO RJ
 *
 * Consulta diretamente, em tempo real, as APIs e encartes oficiais das redes do RJ:
 * - Prezunic (API VTEX oficial)
 * - Atacadão (API VTEX oficial)
 * - Zona Sul (API VTEX oficial)
 * - Hortifruti Natural da Terra (API VTEX oficial)
 * - Supermercados Mundial (API GraphQL oficial de encartes/ofertas)
 * - Supermercados Guanabara (página oficial /produtos)
 *
 * ZERO dados simulados, ZERO tabelas estáticas sobrescrevendo preços reais.
 * Redes sem API pública aberta permanecem em branco até lançamento manual do usuário,
 * que é preservado entre sincronizações.
 */

export interface ScraperTelemetryResult {
  status: 'SCRAPED_REALTIME' | 'CACHED_FRESH';
  source: string;
  timestamp: string;
  timestampIso: string;
  latencyMs: number;
  totalMonitoredItems: number;
  activePromosCount: number;
  verifiedMediaSources: string[];
  auditHash: string;
  promos: Record<string, PerishableTvPromoOffer>;
  liveChains?: LiveChainHealth[];
}

export interface LiveSyncOptions {
  categoryId?: PerishableCategoryId;
  flvSubdivision?: 'TODOS' | FlvSubdivision;
  forceFresh?: boolean;
}

class PerishablesTvPromoScraperService {
  /**
   * Executa consulta real em tempo real às ofertas publicadas nas redes do RJ
   * (Mundial Encarte/App, Prezunic, Atacadão, Zona Sul, Hortifruti e Guanabara).
   */
  public async scrapeTvPromosRealTime(
    forceFresh = false,
    options?: LiveSyncOptions
  ): Promise<ScraperTelemetryResult> {
    const startTime = Date.now();
    const now = new Date();

    const baseCatalog: PerishableProductItem[] = INITIAL_PERISHABLE_PRODUCTS.map((p) => ({
      ...p,
      chainPrices: {},
      chainMeta: {},
      promoOffer: undefined,
    }));

    const liveResult = await rjSupermarketsLiveScraper.syncProductsLive({
      products: baseCatalog,
      categoryId: options?.categoryId,
      flvSubdivision: options?.flvSubdivision,
      forceFresh,
    });

    const livePromos: Record<string, PerishableTvPromoOffer> = {};
    let activeCount = 0;

    for (const prod of liveResult.syncedProducts) {
      if (prod.promoOffer && prod.promoOffer.hasActivePromo && prod.promoOffer.promoPrice > 0) {
        activeCount++;
        livePromos[prod.id] = prod.promoOffer;
      }
    }

    const latencyMs = Date.now() - startTime;
    const auditHash = `RJ-LIVE-PROMO-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${activeCount}-${Date.now().toString().slice(-4)}`;

    return {
      status: 'SCRAPED_REALTIME',
      source: 'Consulta Direta às APIs & Encartes Oficiais das Redes do RJ',
      timestamp: liveResult.timestamp,
      timestampIso: liveResult.timestampIso,
      latencyMs,
      totalMonitoredItems: options?.categoryId
        ? baseCatalog.filter((p) => p.categoryId === options.categoryId).length
        : baseCatalog.length,
      activePromosCount: activeCount,
      verifiedMediaSources: liveResult.verifiedSources,
      auditHash,
      promos: livePromos,
      liveChains: liveResult.liveChains,
    };
  }

  /**
   * Auditoria de Dados: Compara o preço promocional real (p.promoOffer)
   * com o preço registrado na coluna da respectiva rede na tabela.
   */
  public auditProductParity(products: PerishableProductItem[]): PerishablesAuditReport {
    const startTime = Date.now();
    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    const timestamp = `Hoje, ${timeStr}`;

    const discrepancies: PriceDiscrepancyItem[] = [];
    let promosAudited = 0;
    let parityCount = 0;

    products.forEach((p) => {
      const promo = p.promoOffer;
      if (promo && promo.hasActivePromo && promo.promoPrice > 0 && promo.chainId) {
        promosAudited++;
        const processedPrice = p.chainPrices[promo.chainId] || 0;
        const announcedPrice = promo.promoPrice;
        const diffValue = Number((processedPrice - announcedPrice).toFixed(2));
        const hasDiscrepancy = Math.abs(diffValue) > 0.009;

        if (hasDiscrepancy) {
          const diffPercent =
            announcedPrice > 0 ? Number(((diffValue / announcedPrice) * 100).toFixed(1)) : 0;
          const chain = RJ_SUPERMARKET_CHAINS.find((c) => c.id === promo.chainId);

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
            resolved: false,
          });
        } else {
          parityCount++;
        }
      }
    });

    const discrepancyCount = discrepancies.length;
    const totalAudited = products.length;
    const integrityScore =
      promosAudited > 0 ? Number(((parityCount / promosAudited) * 100).toFixed(1)) : 100;

    const auditHash = `AUDIT-LIVE-${now.getFullYear()}${now.getMonth() + 1}${now.getDate()}-${totalAudited}-${discrepancyCount}-${Date.now().toString().slice(-4)}`;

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
        'Supermercados Mundial • API Oficial de Encartes e Ofertas',
        'Zona Sul & Hortifruti RJ • APIs Oficiais de Catálogo (VTEX)',
        'Supermercados Guanabara • Portal Oficial de Ofertas (/produtos)',
      ],
    };
  }

  /**
   * Harmonização Automática: Reconcilia apenas discrepâncias reais entre `p.promoOffer`
   * e `p.chainPrices[promo.chainId]`. Nunca injeta promoções estáticas artificiais.
   */
  public harmonizeProducts(products: PerishableProductItem[]): {
    reconciledProducts: PerishableProductItem[];
    resolvedCount: number;
    auditLog: {
      timestamp: string;
      resolvedCount: number;
      action: string;
      auditHash: string;
    };
  } {
    let resolvedCount = 0;
    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

    const reconciledProducts = products.map((p) => {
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
            [promo.chainId]: promo.promoPrice,
          },
          promoOffer: promo,
          lastSurveyDate: `Harmonizado com Oferta Oficial • Hoje, ${timeStr}`,
        };
      }
      return p;
    });

    const auditHash = `HARM-${now.getFullYear()}${(now.getMonth() + 1).toString().padStart(2, '0')}${now.getDate().toString().padStart(2, '0')}-${resolvedCount}`;

    return {
      reconciledProducts,
      resolvedCount,
      auditLog: {
        timestamp: `Hoje, ${timeStr}`,
        resolvedCount,
        action: 'Harmonização de Paridade com Ofertas Oficiais Sincronizadas',
        auditHash,
      },
    };
  }

  /**
   * Sincronização 100% Real em Tempo Real com as APIs e Encartes Oficiais das Redes do RJ.
   */
  public async syncAllPerishablesRealTime(
    inputProducts?: PerishableProductItem[],
    options?: LiveSyncOptions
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
    const now = new Date();

    const baseProducts: PerishableProductItem[] =
      inputProducts && inputProducts.length > 0
        ? inputProducts
        : INITIAL_PERISHABLE_PRODUCTS.map((p) => ({
            ...p,
            chainPrices: {},
            chainMeta: {},
            promoOffer: undefined,
          }));

    const liveResult = await rjSupermarketsLiveScraper.syncProductsLive({
      products: baseProducts,
      categoryId: options?.categoryId,
      flvSubdivision: options?.flvSubdivision,
      forceFresh: options?.forceFresh ?? true,
    });

    const auditHash = `SYNC-LIVE-RJ-${now.getFullYear()}${(now.getMonth() + 1)
      .toString()
      .padStart(2, '0')}${now.getDate().toString().padStart(2, '0')}-${liveResult.updatedPricesCount}-${liveResult.activePromosCount}`;

    return {
      syncedProducts: liveResult.syncedProducts,
      activePromosCount: liveResult.activePromosCount,
      updatedPricesCount: liveResult.updatedPricesCount,
      timestamp: liveResult.timestamp,
      latencyMs: liveResult.latencyMs,
      verifiedSources: liveResult.verifiedSources,
      auditHash,
      liveChains: liveResult.liveChains,
    };
  }
}

export const perishablesTvPromoScraperService = new PerishablesTvPromoScraperService();
