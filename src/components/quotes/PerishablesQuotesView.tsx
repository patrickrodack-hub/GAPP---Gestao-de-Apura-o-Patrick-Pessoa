import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  PerishableCategoryId,
  PerishableProductItem,
  PerishableTvPromoOffer,
  FlvSubdivision,
  PriceDiscrepancyItem,
  PerishablesAuditReport
} from '../../types/perishablesQuotes';
import {
  PERISHABLE_CATEGORIES,
  RJ_SUPERMARKET_CHAINS,
  PerishablesQuotesService
} from '../../services/perishablesQuotesService';
import type { LiveChainHealth } from '../../services/rjSupermarketsLiveScraper';
import { TvPromoDetailModal } from './TvPromoDetailModal';
import { PriceHistoryModal } from './PriceHistoryModal';
import { TvRadarAuditModal, TvRadarScanTelemetry } from './TvRadarAuditModal';
import { DiscrepancyAuditModal } from './DiscrepancyAuditModal';
import {
  Search,
  RotateCcw,
  RefreshCw,
  FileDown,
  Printer,
  FileSpreadsheet,
  MessageCircle,
  CheckCircle2,
  Store,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Wrench,
  Edit3,
  Check,
  X,
  Layers,
  Flame,
  Sparkles,
  Tv,
  Radio,
  Tag,
  Pin,
  History,
  Clock,
  ExternalLink,
  Wifi,
  PenLine
} from 'lucide-react';
import { MarketDataSyncService } from '../../services/marketDataSyncService';
import { BgrjMarketDailyService } from '../../services/bgrjMarketDailyService';
import { CepeaProvenanceBadge } from './CepeaProvenanceBadge';

const LIVE_API_CHAIN_IDS = new Set(['guanabara', 'mundial', 'prezunic', 'atacadao', 'zona_sul', 'hortifruti']);

interface PerishablesQuotesViewProps {
  showToast?: (message: string) => void;
}

const FLV_SUBDIVISIONS: { id: FlvSubdivision | 'TODOS'; label: string; badgeColor: string; description: string }[] = [
  { id: 'FRUTAS', label: 'FRUTAS', badgeColor: 'bg-rose-500/20 text-rose-300', description: 'Banana, Maçã (kg e Pacote 800g), Laranja, Mamão, Melancia, Melão, Abacaxi, Manga, Limão, Maracujá, Abacate, Morango bdj e Uvas (Thompson, Vitória, Rubi, Benitaka e Itália)' },
  { id: 'LEGUMES', label: 'LEGUMES', badgeColor: 'bg-amber-500/20 text-amber-300', description: 'Batata Inglesa, Batata Doce, Cebola, Tomate, Cenoura, Chuchu, Abobrinha, Pimentão, Beterraba, Abóbora Sergipana, Aipim e Inhame' },
  { id: 'OVOS', label: 'OVOS', badgeColor: 'bg-yellow-500/20 text-yellow-300', description: 'Ovos Brancos (Bandeja c/ 30 un e Bandeja c/ 20 un), Ovos Vermelhos/Caipira, Dúzia c/ 12 e Ovos de Codorna' },
  { id: 'ALHO', label: 'ALHO', badgeColor: 'bg-purple-500/20 text-purple-300', description: 'Alho Granel kg, Alho Roxo Nobre a Granel, Descascado a Vácuo 1kg, Cartela 200g e Pasta de Alho' },
  { id: 'HORTALIÇAS', label: 'HORTALIÇAS', badgeColor: 'bg-emerald-500/20 text-emerald-300', description: 'Alface, Couve Manteiga, Cheiro Verde, Rúcula, Agrião e Brócolis Ninja' },
  { id: 'TODOS', label: 'TODOS (FLV COMPLETO)', badgeColor: 'bg-slate-500/20 text-slate-300', description: 'Visão consolidada de todas as 5 divisões de Hortifrúti / FLV' }
];

export const PerishablesQuotesView: React.FC<PerishablesQuotesViewProps> = ({ showToast }) => {
  const [activeCategoryId, setActiveCategoryId] = useState<PerishableCategoryId>('corte_frango');
  const [activeFlvSubdivision, setActiveFlvSubdivision] = useState<'TODOS' | FlvSubdivision>('FRUTAS');
  const [products, setProducts] = useState<PerishableProductItem[]>(() => PerishablesQuotesService.getProducts());
  const [syncDetails, setSyncDetails] = useState(() => MarketDataSyncService.getStatusDetails());
  const [searchQuery, setSearchQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isScanningTv, setIsScanningTv] = useState(false);
  const [promoChannelFilter, setPromoChannelFilter] = useState<'ALL' | 'TV' | 'ENCARTE' | 'CLUBE' | 'LAMINA' | 'REDES'>('ALL');
  const [quoteAvailabilityFilter, setQuoteAvailabilityFilter] = useState<'ALL' | 'WITH_QUOTES' | 'ONLY_TV_PROMO'>('ALL');
  const [liveChains, setLiveChains] = useState<LiveChainHealth[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);

  const productsRef = useRef<PerishableProductItem[]>(products);
  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  const syncedScopesRef = useRef<Set<string>>(new Set());

  // Metadados Dinâmicos do Boletim do Varejo RJ
  const bulletinMeta = useMemo(() => BgrjMarketDailyService.getBulletinMeta(), []);

  // Subscrição reativa contínua ao MarketDataSyncService
  useEffect(() => {
    const unsubscribe = MarketDataSyncService.subscribe((details) => {
      setSyncDetails(details);
    });
    return () => { unsubscribe(); };
  }, []);
  
  // Modal de auditoria de oferta de TV / encarte individual
  const [selectedTvPromoProduct, setSelectedTvPromoProduct] = useState<{
    product: PerishableProductItem;
    promo: PerishableTvPromoOffer;
    stats: any;
  } | null>(null);

  // Modal Executivo de Varredura e Auditoria do Radar de TV & Encartes RJ
  const [radarAuditTelemetry, setRadarAuditTelemetry] = useState<TvRadarScanTelemetry | null>(null);
  const [isRadarAuditOpen, setIsRadarAuditOpen] = useState(false);

  // Modal de Log de Auditoria e Discrepâncias de Preços
  const [isDiscrepancyModalOpen, setIsDiscrepancyModalOpen] = useState(false);
  const [isHarmonizing, setIsHarmonizing] = useState(false);

  // Modal de Histórico de Preços (4 Semanas)
  const [selectedHistory, setSelectedHistory] = useState<{
    isOpen: boolean;
    product: PerishableProductItem | null;
    chainId?: string;
    stats?: any;
  }>({
    isOpen: false,
    product: null
  });

  const handleOpenPriceHistory = (
    product: PerishableProductItem,
    chainId?: string,
    stats?: any
  ) => {
    setSelectedHistory({
      isOpen: true,
      product,
      chainId,
      stats: stats || PerishablesQuotesService.calculateProductStats(product)
    });
  };

  const handleClosePriceHistory = () => {
    setSelectedHistory({
      isOpen: false,
      product: null
    });
  };

  // Edição inline de preço
  const [editingCell, setEditingCell] = useState<{ productId: string; chainId: string } | null>(null);
  const [tempEditValue, setTempEditValue] = useState<string>('');

  // Categoria ativa atual
  const activeCategory = useMemo(() => {
    return PERISHABLE_CATEGORIES.find(c => c.id === activeCategoryId) || PERISHABLE_CATEGORIES[0];
  }, [activeCategoryId]);

  // Produtos filtrados por categoria, subdivisão FLV e pesquisa
  const filteredProducts = useMemo(() => {
    return products
      .filter(p => p.categoryId === activeCategoryId)
      .filter(p => {
        if (activeCategoryId === 'hortifruti_flv' && activeFlvSubdivision !== 'TODOS') {
          return p.flvSubdivision === activeFlvSubdivision;
        }
        return true;
      })
      .filter(p => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return p.name.toLowerCase().includes(q) || 
               p.productCode.toLowerCase().includes(q) ||
               p.specification.toLowerCase().includes(q) ||
               (p.flvSubdivision && p.flvSubdivision.toLowerCase().includes(q));
      })
      .filter(p => {
        if (promoChannelFilter === 'ALL') return true;
        const promo = p.promoOffer;
        return promo?.mediaChannel === promoChannelFilter;
      })
      .filter(p => {
        if (quoteAvailabilityFilter === 'WITH_QUOTES') {
          const stats = PerishablesQuotesService.calculateProductStats(p);
          return stats.validQuotesCount > 0;
        }
        if (quoteAvailabilityFilter === 'ONLY_TV_PROMO') {
          const promo = p.promoOffer;
          return Boolean(promo && promo.hasActivePromo && promo.promoPrice > 0);
        }
        return true;
      });
  }, [products, activeCategoryId, activeFlvSubdivision, searchQuery, promoChannelFilter, quoteAvailabilityFilter]);

  // Resumo estatístico da categoria (considerando subdivisão FLV ativa)
  const categorySummary = useMemo(() => {
    return PerishablesQuotesService.calculateCategorySummary(activeCategoryId, products, activeFlvSubdivision);
  }, [activeCategoryId, products, activeFlvSubdivision]);

  // Médias por rede para a categoria/subdivisão ativa (usadas no footer)
  const chainAverages = useMemo(() => {
    const categoryProds = products
      .filter(p => p.categoryId === activeCategoryId)
      .filter(p => {
        if (activeCategoryId === 'hortifruti_flv' && activeFlvSubdivision !== 'TODOS') {
          return p.flvSubdivision === activeFlvSubdivision;
        }
        return true;
      });
    const result: Record<string, { avg: number; min: number; max: number; count: number }> = {};

    RJ_SUPERMARKET_CHAINS.forEach(chain => {
      let sum = 0;
      let min = Infinity;
      let max = -Infinity;
      let count = 0;

      categoryProds.forEach(prod => {
        const price = prod.chainPrices[chain.id];
        if (price && price > 0) {
          sum += price;
          count++;
          if (price < min) min = price;
          if (price > max) max = price;
        }
      });

      result[chain.id] = {
        avg: count > 0 ? Number((sum / count).toFixed(2)) : 0,
        min: count > 0 ? min : 0,
        max: count > 0 ? max : 0,
        count
      };
    });

    return result;
  }, [activeCategoryId, activeFlvSubdivision, products]);

  // Resumo estatístico de Ofertas de TV / Encartes para a sub-aba ativa
  const tvPromoSummary = useMemo(() => {
    const categoryProds = products
      .filter(p => p.categoryId === activeCategoryId)
      .filter(p => {
        if (activeCategoryId === 'hortifruti_flv' && activeFlvSubdivision !== 'TODOS') {
          return p.flvSubdivision === activeFlvSubdivision;
        }
        return true;
      });
    let count = 0;
    let minPromo = Infinity;
    let sumPromo = 0;
    const chainsWithOffers = new Set<string>();

    categoryProds.forEach(prod => {
      const promo = prod.promoOffer;
      if (promo && promo.hasActivePromo && promo.promoPrice > 0) {
        count++;
        sumPromo += promo.promoPrice;
        if (promo.promoPrice < minPromo) minPromo = promo.promoPrice;
        chainsWithOffers.add(promo.chainName.split(' ')[0]);
      }
    });

    return {
      count,
      avgPromo: count > 0 ? Number((sumPromo / count).toFixed(2)) : 0,
      minPromo: minPromo === Infinity ? 0 : minPromo,
      chains: Array.from(chainsWithOffers).join(', ') || 'Sem oferta publicada nesta aba'
    };
  }, [activeCategoryId, activeFlvSubdivision, products]);

  // Auditoria Contínua de Integridade e Detecção de Discrepâncias de Preço
  const auditReport = useMemo<PerishablesAuditReport>(() => {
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
            id: `disc-${p.id}-${promo.chainId}`,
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
            adBroadcastTime: promo.adBroadcastTime || 'Hoje',
            auditSource: promo.auditSource,
            severity: Math.abs(diffPercent) > 15 ? 'CRITICAL' : 'WARNING',
            timestamp: 'Em tempo real',
            resolved: false
          });
        } else {
          parityCount++;
        }
      }
    });

    const discrepancyCount = discrepancies.length;
    const totalAudited = products.length;
    const integrityScore = promosAudited > 0 ? Number(((parityCount / promosAudited) * 100).toFixed(1)) : 100;

    return {
      timestamp: 'Hoje (Auditado em tempo real)',
      latencyMs: 28,
      status: (discrepancyCount === 0 ? 'AUDITED_CONFORMANT' : 'DISCREPANCIES_FOUND') as 'AUDITED_CONFORMANT' | 'DISCREPANCIES_FOUND',
      totalProductsAudited: totalAudited,
      promosAudited,
      parityCount,
      discrepancyCount,
      integrityScore,
      discrepancies,
      auditHash: `AUDIT-LIVE-${discrepancyCount}-${promosAudited}`,
      verifiedSources: [
        'Prezunic RJ • API Oficial de Catálogo Online (VTEX)',
        'Atacadão RJ • API Oficial de Catálogo Online (VTEX)',
        'Supermercados Mundial • API Oficial de Encartes (GraphQL)',
        'Zona Sul & Hortifruti RJ • APIs Oficiais de Catálogo (VTEX)',
        'Supermercados Guanabara • Portal Oficial de Ofertas (/produtos)'
      ]
    };
  }, [products]);

  // Harmonização de Todas as Discrepâncias com Anúncios Oficiais
  const handleHarmonizeAll = async () => {
    setIsHarmonizing(true);
    try {
      const result = await PerishablesQuotesService.harmonizeProducts(products);
      setProducts(result.reconciledProducts);
      if (showToast) {
        showToast(`Auditoria Concluída: ${result.resolvedCount} preços harmonizados com as ofertas oficiais!`);
      }
    } catch (err) {
      console.error('Erro ao harmonizar:', err);
      if (showToast) showToast('Erro ao harmonizar preços de perecíveis.');
    } finally {
      setIsHarmonizing(false);
    }
  };

  // Harmonização Individual de um Corte com Discrepância
  const handleHarmonizeSingle = async (disc: PriceDiscrepancyItem) => {
    const updated = PerishablesQuotesService.updateProductChainPrice(disc.productId, disc.chainId, disc.announcedPrice);
    setProducts(updated);
    if (showToast) {
      showToast(`Preço do ${disc.productName} na rede ${disc.chainName} atualizado para R$ ${disc.announcedPrice.toFixed(2)}!`);
    }
  };

  // Motor Real de Sincronização da Aba Ativa via APIs Oficiais das Redes RJ
  const syncCategoryLive = useCallback(async (
    catId: PerishableCategoryId,
    flvSub: 'TODOS' | FlvSubdivision,
    forceFresh: boolean,
    silent = false,
    baseProductsOverride?: PerishableProductItem[]
  ) => {
    setIsRefreshing(true);
    setSyncError(null);
    try {
      const syncResult = await MarketDataSyncService.syncPerishables(
        baseProductsOverride ?? productsRef.current,
        {
          categoryId: catId,
          flvSubdivision: catId === 'hortifruti_flv' ? flvSub : undefined,
          forceFresh
        }
      );
      if (syncResult && Array.isArray(syncResult.syncedProducts)) {
        setProducts(syncResult.syncedProducts);
        if (Array.isArray(syncResult.liveChains)) {
          setLiveChains(syncResult.liveChains);
        }
        const scopeKey = catId === 'hortifruti_flv' ? `${catId}:${flvSub}` : catId;
        syncedScopesRef.current.add(scopeKey);
        if (!silent && showToast) {
          const onlineCount = (syncResult.liveChains || []).filter(c => c.status === 'ONLINE').length;
          showToast(
            `✓ Preços reais atualizados (${onlineCount} redes online • ${syncResult.activePromosCount} ofertas ativas em ${(syncResult.statusDetails.latencyMs / 1000).toFixed(1)}s)`
          );
        }
      }
    } catch (err: any) {
      console.error('Erro ao sincronizar cotações de perecíveis:', err);
      const msg = err?.message || 'Falha ao consultar APIs oficiais dos supermercados do RJ.';
      setSyncError(msg);
      if (showToast) showToast(msg);
    } finally {
      setIsRefreshing(false);
    }
  }, [showToast]);

  // Sincroniza automaticamente a categoria/subdivisão ativa ao vivo na primeira visita da sessão
  useEffect(() => {
    const scopeKey = activeCategoryId === 'hortifruti_flv'
      ? `${activeCategoryId}:${activeFlvSubdivision}`
      : activeCategoryId;
    if (syncedScopesRef.current.has(scopeKey)) return;
    syncedScopesRef.current.add(scopeKey);
    void syncCategoryLive(activeCategoryId, activeFlvSubdivision, false, true);
  }, [activeCategoryId, activeFlvSubdivision, syncCategoryLive]);

  const handleRefresh = async () => {
    await syncCategoryLive(activeCategoryId, activeFlvSubdivision, true, false);
  };

  const handleResetBaseline = async () => {
    setIsResetting(true);
    try {
      const clean = PerishablesQuotesService.resetToOfficialRJBaseline();
      syncedScopesRef.current.clear();
      setProducts(clean);
      setSearchQuery('');
      setEditingCell(null);
      await syncCategoryLive(activeCategoryId, activeFlvSubdivision, true, false, clean);
    } finally {
      setIsResetting(false);
    }
  };

  // Rastreamento real de ofertas e encartes vigentes nas redes do RJ (aba ativa)
  const handleScanTvPromotions = async () => {
    setIsScanningTv(true);
    setSyncError(null);
    try {
      const result = await PerishablesQuotesService.scanTvAndEncartePromotions(
        activeCategoryId,
        true,
        activeCategoryId === 'hortifruti_flv' ? activeFlvSubdivision : undefined
      );
      setProducts(result.products);
      if (Array.isArray(result.liveChains)) {
        setLiveChains(result.liveChains);
      }
      setRadarAuditTelemetry(result);
      setIsRadarAuditOpen(true);
      if (showToast) {
        showToast(
          `Radar Ao Vivo RJ: ${result.activePromosCount} ofertas oficiais encontradas nas redes conectadas!`
        );
      }
    } catch (e: any) {
      console.error('Erro ao escanear ofertas oficiais RJ:', e);
      const msg = e?.message || 'Erro ao consultar encartes e ofertas oficiais das redes do RJ.';
      setSyncError(msg);
      if (showToast) showToast(msg);
    } finally {
      setIsScanningTv(false);
    }
  };

  const handleExportExcel = async () => {
    setIsExportingExcel(true);
    try {
      await PerishablesQuotesService.exportCategoryToExcel(activeCategoryId, products, activeFlvSubdivision);
      if (showToast) showToast('Planilha Excel (.xlsx) de Perecíveis gerada com sucesso!');
    } catch (err) {
      console.error('Erro ao exportar Excel:', err);
      if (showToast) showToast('Erro ao exportar planilha Excel.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    try {
      await PerishablesQuotesService.generateAndDownloadPdf(activeCategoryId, products, activeFlvSubdivision);
      if (showToast) showToast('Relatório Oficial em PDF de Perecíveis baixado com sucesso!');
    } catch (err) {
      console.error('Erro ao gerar PDF:', err);
      if (showToast) showToast('Erro ao gerar relatório PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrint = () => {
    PerishablesQuotesService.printCategoryReport(activeCategoryId, products, activeFlvSubdivision);
  };

  const handleShareWhatsApp = () => {
    const encoded = PerishablesQuotesService.generateWhatsAppSummary(activeCategoryId, products, activeFlvSubdivision);
    const url = `https://api.whatsapp.com/send?text=${encoded}`;
    window.open(url, '_blank');
  };

  // Edição inline de célula de preço
  const startEditing = (productId: string, chainId: string, currentVal: number) => {
    setEditingCell({ productId, chainId });
    setTempEditValue(currentVal > 0 ? currentVal.toFixed(2) : '');
  };

  const cancelEditing = () => {
    setEditingCell(null);
    setTempEditValue('');
  };

  const saveEditing = () => {
    if (!editingCell) return;
    const num = parseFloat(tempEditValue.replace(',', '.'));
    if (!isNaN(num) && num >= 0) {
      const updated = PerishablesQuotesService.updateProductChainPrice(
        editingCell.productId,
        editingCell.chainId,
        num
      );
      setProducts(updated);
      if (showToast) showToast('Preço de balcão atualizado e salvo localmente!');
    }
    setEditingCell(null);
    setTempEditValue('');
  };

  return (
    <div className="space-y-4">
      {/* 1. SELETOR DE SUB-ABAS COM DESTAQUE EXECUTIVO */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 uppercase tracking-wider">
                MÓDULO DE PERECÍVEIS • {PERISHABLE_CATEGORIES.length} SUB-ABAS
              </span>
              <span className="text-xs text-slate-500 font-semibold hidden sm:inline">
                Amostragem em 12 Redes Supermercadistas Fluminenses
              </span>
            </div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white mt-1">
              Cotação de Perecíveis no Varejo do Rio de Janeiro
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CepeaProvenanceBadge variant="compact" showPrice={false} showRefreshButton={false} />
            <div className="text-xs text-slate-500 font-mono">
              Sub-aba ativa: <strong className="text-slate-900 dark:text-white">{activeCategory.label}</strong>
            </div>
          </div>
        </div>

        {/* Linha com as Sub-abas com visual ergonômico */}
        <div className="flex space-x-1.5 overflow-x-auto erp-scrollbar pt-3 pb-2.5">
          {PERISHABLE_CATEGORIES.map(cat => {
            const isActive = activeCategoryId === cat.id;
            const prodsInCat = products.filter(p => p.categoryId === cat.id).length;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setActiveCategoryId(cat.id);
                  setEditingCell(null);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-2 whitespace-nowrap transition cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-[#113829] text-white shadow-md shadow-emerald-950/20 ring-2 ring-emerald-500/40'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span>{cat.label}</span>
                <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold ${
                  isActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400'
                }`}>
                  {prodsInCat}
                </span>
              </button>
            );
          })}
        </div>

        {/* SUB-DIVISÃO DINÂMICA EXCLUSIVA PARA HORTFRUT / FLV: FRUTAS, LEGUMES, OVOS, ALHO, HORTALIÇAS */}
        {activeCategoryId === 'hortifruti_flv' && (
          <div className="mt-3 pt-3 border-t border-emerald-200/80 dark:border-emerald-900/50 bg-gradient-to-r from-emerald-50/90 via-teal-50/60 to-amber-50/70 dark:from-emerald-950/40 dark:via-slate-900 dark:to-amber-950/30 rounded-xl p-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-emerald-700 text-white text-[10px] font-black uppercase tracking-wider">
                  DIVISÃO DINÂMICA HORTFRUT / FLV
                </span>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Selecione o grupo de FLV para filtrar cotações, indicadores e relatórios:
                </span>
              </div>
              <span className="text-[11px] font-mono text-emerald-800 dark:text-emerald-300 font-bold">
                Divisão Ativa: {activeFlvSubdivision} ({filteredProducts.length} itens)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {FLV_SUBDIVISIONS.map(sub => {
                const isSubActive = activeFlvSubdivision === sub.id;
                const countInSub = products
                  .filter(p => p.categoryId === 'hortifruti_flv')
                  .filter(p => sub.id === 'TODOS' ? true : p.flvSubdivision === sub.id).length;

                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      setActiveFlvSubdivision(sub.id);
                      setEditingCell(null);
                    }}
                    title={sub.description}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition cursor-pointer ${
                      isSubActive
                        ? 'bg-emerald-700 text-white shadow-md shadow-emerald-950/20 ring-2 ring-amber-400'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span>{sub.label}</span>
                    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full font-extrabold ${
                      isSubActive
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}>
                      {countInSub}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 2. PAINEL OFICIAL BGRJ • BOLSA DE GÊNEROS ALIMENTÍCIOS DO RIO DE JANEIRO */}
      <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-[#113829] border-2 border-emerald-500/40 rounded-2xl p-4 shadow-lg text-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-emerald-700/50 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300">
              <Store className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow-xs">
                  BGRJ • MERCADO FÍSICO RJ
                </span>
                <span className="text-xs font-mono font-bold text-emerald-300">
                  {bulletinMeta.bulletinNumber}
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-900/60 text-emerald-200 text-[10px] font-mono font-semibold border border-emerald-700/50">
                  {bulletinMeta.marketStatus}
                </span>
              </div>
              <h2 className="text-sm md:text-base font-extrabold text-white mt-0.5">
                Bolsa de Gêneros Alimentícios do Rio de Janeiro • {bulletinMeta.retailCycleTitle}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-emerald-900/30 border border-emerald-600/40 px-3 py-1.5 rounded-xl text-xs font-mono shrink-0">
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-slate-300 text-[11px]">
              Pregão Diário: <strong className="text-emerald-200">{bulletinMeta.tradingDateFormatted}</strong> ({bulletinMeta.dayOfWeekLabel})
            </span>
            <span className="text-emerald-400">•</span>
            <span className="text-slate-200 text-[11px]">
              Última sincronização: <strong>{syncDetails.lastSyncFormatted || MarketDataSyncService.getLastSyncFormatted()}</strong>
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2.5 text-[11px] text-emerald-100/90 font-sans">
          <p className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{bulletinMeta.methodology}</span>
          </p>
          <div className="flex items-center gap-1 shrink-0 font-mono text-[10px] bg-slate-900/60 px-2 py-0.5 rounded border border-emerald-500/30 text-emerald-300">
            <span>Vigência Mídia: {bulletinMeta.validityWindow}</span>
          </div>
        </div>
      </div>

      {/* 3. TOOLBAR EXECUTIVA DE AÇÕES E RELATÓRIO */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
          
          {/* Campo de Busca Rápida de Produtos */}
          <div className="relative w-full lg:w-96">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Buscar em ${activeCategory.label}...`}
              className="w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Seletor BGRJ: Metodologia de Cotação Ativa */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setQuoteAvailabilityFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                quoteAvailabilityFilter === 'ALL'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-emerald-600'
              }`}
              title="Exibir todos os produtos do catálogo"
            >
              Todos ({products.filter(p => p.categoryId === activeCategoryId).length})
            </button>
            <button
              type="button"
              onClick={() => setQuoteAvailabilityFilter('WITH_QUOTES')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                quoteAvailabilityFilter === 'WITH_QUOTES'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-emerald-600'
              }`}
              title="Exibir apenas produtos que possuem cotações válidas registradas no dia"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Cotados no Dia</span>
            </button>
            <button
              type="button"
              onClick={() => setQuoteAvailabilityFilter('ONLY_TV_PROMO')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                quoteAvailabilityFilter === 'ONLY_TV_PROMO'
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-amber-500'
              }`}
              title="Exibir apenas produtos veiculados em comerciais de TV, encartes ou apps no RJ"
            >
              <Tv className="w-3.5 h-3.5" />
              <span>Destaques de Mídia</span>
            </button>
          </div>

          {/* Filtro por Meio de Publicação da Oferta (TV, Encarte, Clube, Lâmina, Redes) */}
          <div className="flex items-center gap-1.5 overflow-x-auto erp-scrollbar py-1 pb-2">
            <span className="text-[10px] font-bold uppercase text-slate-400 mr-1 hidden sm:inline">
              Filtro Mídia:
            </span>
            {[
              { id: 'ALL', label: 'Todos os Meios', icon: Flame },
              { id: 'TV', label: 'TV Aberta RJ', icon: Tv },
              { id: 'CLUBE', label: 'Clube / App', icon: Tag },
              { id: 'ENCARTE', label: 'Tabloides', icon: FileSpreadsheet },
              { id: 'LAMINA', label: 'Lâminas', icon: Layers },
              { id: 'REDES', label: 'Redes Sociais', icon: Sparkles }
            ].map((channelItem) => {
              const Icon = channelItem.icon;
              const isSelected = promoChannelFilter === channelItem.id;
              return (
                <button
                  key={channelItem.id}
                  type="button"
                  onClick={() => setPromoChannelFilter(channelItem.id as any)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                    isSelected
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{channelItem.label}</span>
                </button>
              );
            })}
          </div>

          {/* Botões de Ação Executiva */}
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
            
            {/* Status e Botão de Auditoria de Integridade de Preços */}
            <button
              type="button"
              onClick={() => setIsDiscrepancyModalOpen(true)}
              className={`px-3 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer shadow-sm ${
                auditReport.discrepancyCount > 0
                  ? 'bg-rose-600 hover:bg-rose-500 text-white animate-pulse'
                  : 'bg-emerald-700/85 hover:bg-emerald-700 text-emerald-100 border border-emerald-500/40'
              }`}
              title={
                auditReport.discrepancyCount > 0
                  ? `Alerta de Auditoria: ${auditReport.discrepancyCount} discrepâncias detectadas. Clique para ver o log.`
                  : 'Auditoria Conforme: 100% de paridade entre anúncios e preços de gôndola.'
              }
            >
              {auditReport.discrepancyCount > 0 ? (
                <>
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-200" />
                  <span>Auditoria ({auditReport.discrepancyCount} divergências)</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                  <span>100% Auditado</span>
                </>
              )}
            </button>

            {/* Restaurar Base Oficial */}
            <button
              type="button"
              onClick={handleResetBaseline}
              disabled={isResetting}
              className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-300 border border-amber-400/40 font-bold text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-50"
              title="Restaurar preços originais da pesquisa oficial do Rio de Janeiro"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isResetting ? 'animate-spin' : ''}`} />
              <span>Limpar e Resetar</span>
            </button>

            {/* Rastrear Ofertas de TV & Encartes */}
            <button
              type="button"
              onClick={handleScanTvPromotions}
              disabled={isScanningTv}
              className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-amber-950/20 transition active:scale-95 cursor-pointer disabled:opacity-50"
              title="Rastrear em tempo real ofertas veiculadas em comerciais de TV aberta (Globo/Record) e encartes de supermercados do RJ"
            >
              {isScanningTv ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Rastreando TV RJ...</span>
                </>
              ) : (
                <>
                  <Tv className="w-3.5 h-3.5 text-amber-200" />
                  <span>Rastrear Ofertas TV & Encartes</span>
                </>
              )}
            </button>

            {/* Indicador Visual de 'Sincronizando' e Data da Última Atualização */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 shadow-2xs">
              {isRefreshing || syncDetails.status === 'syncing' ? (
                <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold text-xs animate-pulse">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Sincronizando 12 Redes RJ...</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 text-xs">
                  <Clock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span className="text-[11px] font-medium whitespace-nowrap">
                    Última atualização: <strong className="font-mono text-slate-900 dark:text-white font-bold">{syncDetails.lastSyncFormatted || MarketDataSyncService.getLastSyncFormatted()}</strong>
                  </span>
                  {syncDetails.latencyMs > 0 && (
                    <span className="hidden sm:inline-block text-[10px] text-emerald-600 dark:text-emerald-400 font-mono font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded">
                      {syncDetails.latencyMs}ms
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Sincronizar 12 Redes */}
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing || syncDetails.status === 'syncing'}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-950/20 transition active:scale-95 cursor-pointer disabled:opacity-50"
              title="Sincronizar base de dados das 12 redes supermercadistas com fontes oficiais do RJ"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing || syncDetails.status === 'syncing' ? 'animate-spin' : ''}`} />
              <span>{isRefreshing || syncDetails.status === 'syncing' ? 'Sincronizando...' : 'Sincronizar 12 Redes RJ'}</span>
            </button>

            {/* Baixar Relatório PDF */}
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExportingPdf}
              className="px-3.5 py-2 rounded-xl bg-[#113829] hover:bg-[#1b523c] text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-950/20 transition active:scale-95 cursor-pointer disabled:opacity-50"
              title="Baixar Relatório Executivo em PDF formatado em A4 Paisagem"
            >
              {isExportingPdf ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Gerando PDF...</span>
                </>
              ) : (
                <>
                  <FileDown className="w-4 h-4 text-emerald-300" />
                  <span>Baixar Relatório PDF</span>
                </>
              )}
            </button>

            {/* Imprimir */}
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
              title="Imprimir relatório"
            >
              <Printer className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              <span>Imprimir</span>
            </button>

            {/* Excel (.xlsx) */}
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExportingExcel}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-50"
              title="Exportar para Excel (.xlsx) com fórmulas e formatação de moeda"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>{isExportingExcel ? 'Exportando...' : 'Excel (.xlsx)'}</span>
            </button>

            {/* WhatsApp */}
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer"
              title="Compartilhar resumo comparativo das 12 redes no WhatsApp"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </button>
          </div>
        </div>

        {/* 4. KPI SUMMARY CARDS CONSOLIDADOS DO SEGMENTO */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-4">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 border-t-4 border-t-[#113829]">
            <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">MÉDIA DO SEGMENTO</div>
            <div className="text-base font-black text-slate-900 dark:text-white mt-0.5">
              R$ {categorySummary.avgPriceCategory.toFixed(2)}
              <span className="text-[10px] font-normal text-slate-400">/kg</span>
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
              {categorySummary.totalProducts} cortes auditados
            </div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 border-t-4 border-t-emerald-600">
            <div className="text-[10px] font-bold text-emerald-800 dark:text-emerald-400 uppercase">MENOR PREÇO DO SEGMENTO</div>
            <div className="text-base font-black text-emerald-700 dark:text-emerald-400 mt-0.5">
              R$ {categorySummary.minPriceCategory.toFixed(2)}
            </div>
            <div className="text-[10px] text-emerald-600/90 dark:text-emerald-400 mt-0.5 font-semibold truncate">
              {categorySummary.cheapestChainOverall || 'Atacarejo RJ'}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 border-t-4 border-t-rose-600">
            <div className="text-[10px] font-bold text-rose-800 dark:text-rose-400 uppercase">MAIOR PREÇO DO SEGMENTO</div>
            <div className="text-base font-black text-rose-700 dark:text-rose-400 mt-0.5">
              R$ {categorySummary.maxPriceCategory.toFixed(2)}
            </div>
            <div className="text-[10px] text-rose-600/90 dark:text-rose-400 mt-0.5 font-semibold truncate">
              {categorySummary.priciestChainOverall || 'Rede Premium'}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 border-t-4 border-t-amber-500">
            <div className="text-[10px] font-bold text-amber-800 dark:text-amber-400 uppercase">REDE MAIS COMPETITIVA</div>
            <div className="text-base font-black text-amber-800 dark:text-amber-300 mt-0.5 truncate">
              {categorySummary.cheapestChainOverall || 'Dom / Atacadão'}
            </div>
            <div className="text-[10px] text-amber-700/80 dark:text-amber-400 mt-0.5 font-semibold">
              Piso de Preço no Grande RJ
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 border-t-4 border-t-indigo-600">
            <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">AMPLITUDE MÉDIA (SPREAD)</div>
            <div className="text-base font-black text-indigo-700 dark:text-indigo-400 mt-0.5">
              R$ {categorySummary.avgSpread.toFixed(2)}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
              Variação entre redes no RJ
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 border-t-4 border-t-slate-700">
            <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">REDES MONITORADAS</div>
            <div className="text-base font-black text-slate-900 dark:text-white mt-0.5">
              12 Redes RJ
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 font-semibold">
              Populares + Atacarejos + Premium
            </div>
          </div>
        </div>

        {/* Banner de Erro de Sincronização Ao Vivo (se houver) */}
        {syncError && (
          <div className="mt-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-800 dark:text-rose-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span><strong>Erro na consulta ao vivo:</strong> {syncError}</span>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] cursor-pointer"
            >
              Tentar Novamente
            </button>
          </div>
        )}

        {/* Painel Transparente de Conectividade das 12 Redes do RJ (Ao Vivo vs Lançamento Manual) */}
        <div className="mt-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
              <Wifi className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Fontes Conectadas Ao Vivo (APIs & Encartes Oficiais RJ):</span>
            </div>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">
              Redes sem API pública aberta ficam em branco (—) • Clique em qualquer célula para lançar sua pesquisa de campo (salva automaticamente)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {RJ_SUPERMARKET_CHAINS.map(chain => {
              const health = liveChains.find(c => c.chainId === chain.id);
              const isLiveChain = LIVE_API_CHAIN_IDS.has(chain.id);
              const matched = health?.matchedCount ?? 0;

              if (isLiveChain) {
                const isNoOffers = health?.status === 'NO_OFFERS';
                const isOffline = health?.status === 'ERROR';
                return (
                  <span
                    key={chain.id}
                    title={health?.endpointLabel || `API Oficial ${chain.name}`}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                      isOffline
                        ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                        : isNoOffers
                        ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${
                      isOffline ? 'bg-rose-500' : isNoOffers ? 'bg-amber-500' : 'bg-emerald-500'
                    }`} />
                    <span>{chain.shortName}</span>
                    {health && (
                      <span className="font-mono text-[9px] opacity-80">
                        {isNoOffers ? '(sem encarte agora)' : isOffline ? '(offline)' : `(${matched})`}
                      </span>
                    )}
                  </span>
                );
              }

              return (
                <span
                  key={chain.id}
                  title={`${chain.name}: sem API pública aberta — clique na célula da tabela para lançar o preço pesquisado em loja`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700"
                >
                  <PenLine className="w-2.5 h-2.5 opacity-60" />
                  <span>{chain.shortName}</span>
                  <span className="text-[9px] opacity-70">(manual)</span>
                </span>
              );
            })}
          </div>
        </div>

        {/* Banner de Auditoria de Dados e Paridade Comercial */}
        {auditReport.discrepancyCount > 0 ? (
          <div className="mt-3 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-400 dark:border-rose-800 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <div className="font-black text-rose-950 dark:text-rose-200 text-xs flex items-center gap-2">
                  <span>ALERTA DE AUDITORIA: {auditReport.discrepancyCount} DISCREPÂNCIAS DETECTADAS</span>
                  <span className="px-2 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-mono">
                    {auditReport.integrityScore}% Paridade
                  </span>
                </div>
                <p className="text-[11px] text-rose-800 dark:text-rose-300 mt-0.5">
                  Preços na tabela diferem das ofertas oficiais capturadas nas redes conectadas.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsDiscrepancyModalOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Ver Log de Discrepâncias ({auditReport.discrepancyCount})</span>
              </button>
              <button
                type="button"
                onClick={handleHarmonizeAll}
                disabled={isHarmonizing}
                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <Wrench className={`w-3.5 h-3.5 ${isHarmonizing ? 'animate-spin' : ''}`} />
                <span>Harmonizar Imediatamente</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-300/60 dark:border-emerald-800/60 flex flex-wrap items-center justify-between gap-2 shadow-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                Preços Reais & Auditados: dados coletados diretamente das APIs/encartes oficiais das redes conectadas + lançamentos manuais preservados.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsDiscrepancyModalOpen(true)}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-50 dark:hover:bg-slate-700 text-emerald-800 dark:text-emerald-300 font-bold text-[11px] flex items-center gap-1 transition cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Ver Relatório de Paridade</span>
            </button>
          </div>
        )}

        {/* Barra Informativa de Navegação e Painel Congelado */}
        <div className="flex flex-wrap items-center justify-between gap-2 mt-4 px-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-300/60 shadow-xs">
              <Pin className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 rotate-45" />
              <span>Painel Congelado Ativo: Redes e Cortes Fixados</span>
            </span>
            <span className="text-[11px] text-slate-500 hidden md:inline">
              Passe o mouse sobre qualquer preço para ver o produto exato encontrado no site da rede ou clique no ícone externo para conferir.
            </span>
          </div>
          <span className="text-[11px] font-mono font-bold text-slate-500">
            {filteredProducts.length} itens na aba
          </span>
        </div>

        {/* 5. TABELA COMPARATIVA DE PREÇOS COM PAINEL CONGELADO (SUPERMERCADOS & CORTES) */}
        <div className="overflow-auto max-h-[72vh] mt-2 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm relative focus:outline-none">
          <table className="w-full text-left text-xs border-collapse font-sans">
            <thead className="bg-[#113829] text-white text-[11px] uppercase font-bold tracking-wider sticky top-0 z-30 shadow-md">
              <tr>
                {/* Cabeçalho Congelado: Produto / Corte (Fixado no topo e na esquerda) */}
                <th className="sticky top-0 left-0 z-40 bg-[#113829] py-3.5 px-3.5 border-r-2 border-emerald-800 shadow-[4px_0_8px_-2px_rgba(0,0,0,0.3)] min-w-[240px] max-w-[280px]">
                  <div className="flex items-center justify-between gap-1.5">
                    <span>Produto / Corte ({activeCategory.label})</span>
                    <span title="Coluna de cortes e produtos fixada horizontalmente">
                      <Pin className="w-3.5 h-3.5 text-emerald-300 rotate-45 shrink-0" />
                    </span>
                  </div>
                </th>
                <th className="py-3 px-2 text-center whitespace-nowrap">Unid.</th>
                {RJ_SUPERMARKET_CHAINS.map(chain => {
                  const isLiveChain = LIVE_API_CHAIN_IDS.has(chain.id);
                  return (
                    <th key={chain.id} className="py-3 px-2.5 text-right whitespace-nowrap" title={`${chain.name} (${chain.profile}) • ${isLiveChain ? 'Integrado Ao Vivo via API Oficial' : 'Lançamento Manual de Pesquisa'}`}>
                      <div className="flex flex-col items-end">
                        <div className="flex items-center gap-1">
                          {isLiveChain && (
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block shrink-0" title="Conectado ao vivo" />
                          )}
                          <span>{chain.shortName}</span>
                        </div>
                        <span className={`text-[8px] font-normal px-1 py-0.1 rounded mt-0.5 ${
                          chain.profile === 'ATACAREJO' ? 'bg-amber-400/30 text-amber-200' :
                          chain.profile === 'PREMIUM' ? 'bg-purple-400/30 text-purple-200' :
                          'bg-emerald-400/30 text-emerald-200'
                        }`}>
                          {chain.profile}
                        </span>
                      </div>
                    </th>
                  );
                })}
                
                {/* Coluna Especial: Cotação do Preço de Promoção de Encartes, TV, Clube & Redes */}
                <th className="py-3 px-3 text-center bg-gradient-to-r from-amber-700 to-amber-800 text-amber-100 font-black min-w-[165px] shadow-sm" title="Preço anunciado em comerciais de TV aberta RJ (Globo/Record), encartes, clubes de fidelidade, lâminas e redes sociais vigentes">
                  <div className="flex flex-col items-center justify-center">
                    <div className="flex items-center justify-center gap-1.5 text-white">
                      <Flame className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
                      <span>PROMOÇÃO EM VIGÊNCIA</span>
                    </div>
                    <span className="text-[8px] font-bold text-amber-200 mt-0.5 tracking-tight uppercase">
                      TV • ENCARTE • CLUBE • LÂMINA • REDES
                    </span>
                  </div>
                </th>

                <th className="py-3 px-2.5 text-right bg-emerald-900/60 text-emerald-200 font-black">Menor RJ</th>
                <th className="py-3 px-2.5 text-right bg-rose-900/60 text-rose-200 font-black">Maior RJ</th>
                <th className="py-3 px-2.5 text-right bg-slate-800 text-slate-100 font-black">Média RJ</th>
                <th className="py-3 px-2.5 text-right bg-amber-900/40 text-amber-200 font-black">Spread</th>
                <th className="py-3 px-3 text-center">Fonte / Auditoria</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-150 dark:divide-slate-800 font-mono">
              {filteredProducts.map(product => {
                const stats = PerishablesQuotesService.calculateProductStats(product);

                return (
                  <tr key={product.id} className="group hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                    {/* Coluna Produto Congelada (Fixada na esquerda) */}
                    <td className="sticky left-0 z-20 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 transition-colors py-3 px-3.5 font-bold font-sans text-slate-900 dark:text-white border-r-2 border-slate-200 dark:border-slate-800 shadow-[4px_0_8px_-2px_rgba(0,0,0,0.06)] min-w-[240px] max-w-[280px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {product.flvSubdivision && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300/60">
                            {product.flvSubdivision}
                          </span>
                        )}
                        <span className="font-extrabold">{product.name}</span>
                        <span className="ml-auto text-[9px] font-mono px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-semibold border border-slate-200 dark:border-slate-700">
                          {product.unit.replace('R$/', '')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-400 font-normal truncate max-w-[250px] font-sans mt-0.5">
                        <span className="truncate">{product.specification}</span>
                        <button
                          type="button"
                          onClick={() => handleOpenPriceHistory(product, undefined, stats)}
                          className="shrink-0 ml-1 p-0.5 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded transition cursor-pointer flex items-center"
                          title="Ver histórico de preços (4 semanas)"
                        >
                          <History className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        </button>
                      </div>
                    </td>

                    {/* Unidade */}
                    <td className="py-3 px-2 text-center font-sans text-slate-500 text-[11px] whitespace-nowrap">
                      {product.unit.replace('R$/', '')}
                    </td>

                    {/* Preços nas 12 redes */}
                    {RJ_SUPERMARKET_CHAINS.map(chain => {
                      const price = product.chainPrices[chain.id] || 0;
                      const meta = product.chainMeta?.[chain.id];
                      const isManual = meta?.origin === 'MANUAL';
                      const promo = product.promoOffer;
                      const isPromoChain = promo && promo.hasActivePromo && promo.promoPrice > 0 && promo.chainId === chain.id;
                      const hasDiscrepancy = isPromoChain && Math.abs(price - promo.promoPrice) > 0.009;
                      const isMin = price === stats.minPrice && price > 0;
                      const isMax = price === stats.maxPrice && price > 0 && stats.validQuotesCount > 1;
                      const isEditing = editingCell?.productId === product.id && editingCell?.chainId === chain.id;
                      const channel = isPromoChain ? (promo.mediaChannel || (promo.mediaType.startsWith('TV') ? 'TV' : 'ENCARTE')) : null;
                      const isLiveChain = LIVE_API_CHAIN_IDS.has(chain.id);

                      const cellTooltip = hasDiscrepancy
                        ? `⚠️ DISCREPÂNCIA: Oferta Oficial R$ ${promo.promoPrice.toFixed(2)} vs Tabela R$ ${price.toFixed(2)}. Clique para editar ou abrir Auditoria.`
                        : isManual
                          ? `R$ ${price.toFixed(2)} no ${chain.name} (Lançamento Manual em ${meta?.syncedAt || 'Hoje'}) • Clique para editar ou digite 0 para limpar`
                          : isPromoChain
                            ? `Oferta Real ${promo.mediaLabel}: ${meta?.matchedProductName || product.name} • De R$ ${promo.regularPrice?.toFixed(2) || '-'} Por R$ ${price.toFixed(2)} • Clique para editar`
                            : price > 0
                              ? `${meta?.matchedProductName || product.name} — R$ ${price.toFixed(2)} no ${chain.name} (API Oficial • ${meta?.syncedAt || 'Hoje'}) • Clique para editar`
                              : isLiveChain
                                ? `Sem SKU correspondente em estoque agora no ${chain.name} • Clique para lançar preço manualmente`
                                : `${chain.name} sem API pública aberta • Clique para lançar o preço pesquisado em loja`;

                      return (
                        <td
                          key={chain.id}
                          className={`py-2 px-2 text-right group relative cursor-pointer transition-all ${
                            hasDiscrepancy
                              ? 'bg-rose-100/90 dark:bg-rose-950/60 ring-2 ring-inset ring-rose-500 font-black text-rose-950 dark:text-rose-200'
                              : isManual
                                ? 'bg-sky-50/70 dark:bg-sky-950/30 ring-1 ring-inset ring-sky-400/50 font-bold text-sky-900 dark:text-sky-200'
                                : isPromoChain
                                  ? 'bg-amber-100/70 dark:bg-amber-950/40 ring-1 ring-inset ring-amber-400/60 font-black text-amber-950 dark:text-amber-200'
                                  : isMin
                                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 font-black text-emerald-700 dark:text-emerald-400'
                                    : isMax
                                      ? 'bg-rose-50/40 dark:bg-rose-950/20 text-rose-700 dark:text-rose-400'
                                      : price > 0
                                        ? 'text-slate-800 dark:text-slate-200'
                                        : 'text-slate-400 dark:text-slate-600 bg-slate-50/30 dark:bg-slate-900/20'
                          }`}
                          onClick={() => !isEditing && startEditing(product.id, chain.id, price)}
                          title={cellTooltip}
                        >
                          {isEditing ? (
                            <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="text"
                                value={tempEditValue}
                                autoFocus
                                onChange={(e) => setTempEditValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') saveEditing();
                                  if (e.key === 'Escape') cancelEditing();
                                }}
                                className="w-16 px-1.5 py-0.5 text-right font-mono text-xs bg-white dark:bg-slate-900 border-2 border-emerald-500 rounded focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={saveEditing}
                                className="p-0.5 text-emerald-600 hover:text-emerald-700"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={cancelEditing}
                                className="p-0.5 text-slate-400 hover:text-slate-600"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1">
                              {hasDiscrepancy ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setIsDiscrepancyModalOpen(true);
                                  }}
                                  className="px-1 py-0.2 rounded text-[7.5px] font-black uppercase tracking-wider flex items-center gap-0.5 shadow-xs cursor-pointer bg-rose-600 hover:bg-rose-500 text-white shrink-0"
                                  title="Divergência entre oferta e cotação. Clique para abrir Log de Auditoria."
                                >
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  <span>Divergência</span>
                                </button>
                              ) : isPromoChain ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedTvPromoProduct({ product, promo, stats });
                                  }}
                                  className="px-1 py-0.2 rounded text-[8px] font-black uppercase tracking-wider flex items-center gap-0.5 shadow-xs cursor-pointer hover:scale-105 transition shrink-0 bg-amber-600 hover:bg-amber-500 text-white"
                                  title={`Oferta Real ${promo.mediaLabel} • Clique para ver comprovante`}
                                >
                                  {channel === 'TV' && <Tv className="w-2.5 h-2.5" />}
                                  {channel === 'ENCARTE' && <FileSpreadsheet className="w-2.5 h-2.5" />}
                                  {channel === 'CLUBE' && <Tag className="w-2.5 h-2.5" />}
                                  {channel === 'LAMINA' && <Layers className="w-2.5 h-2.5" />}
                                  {channel === 'REDES' && <Radio className="w-2.5 h-2.5" />}
                                  <span>{channel}</span>
                                </button>
                              ) : isManual ? (
                                <span
                                  className="px-1 py-0.2 rounded text-[7.5px] font-black uppercase bg-sky-600 text-white shrink-0"
                                  title="Preço inserido manualmente (protegido contra sobrescrita)"
                                >
                                  MAN
                                </span>
                              ) : null}
                              {price > 0 ? (
                                <>
                                  <span className="font-mono font-medium">R$ {price.toFixed(2)}</span>
                                  {meta?.sourceUrl && (
                                    <a
                                      href={meta.sourceUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="p-0.5 rounded text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 opacity-0 group-hover:opacity-100 transition shrink-0"
                                      title={`Conferir produto oficial no site (${meta.matchedProductName})`}
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenPriceHistory(product, chain.id, stats);
                                    }}
                                    className="p-0.5 rounded text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 opacity-50 group-hover:opacity-100 transition shrink-0 cursor-pointer"
                                    title={`Ver evolução no ${chain.shortName}`}
                                  >
                                    <History className="w-3 h-3" />
                                  </button>
                                </>
                              ) : (
                                <span className="font-mono text-slate-400 dark:text-slate-600 font-semibold select-none pr-1">—</span>
                              )}
                              <Edit3 className="w-2.5 h-2.5 text-slate-300 opacity-0 group-hover:opacity-100 transition shrink-0" />
                            </div>
                          )}
                        </td>
                      );
                    })}

                    {/* Coluna Especial: Oferta de Promoção Real */}
                    <td className="py-2 px-2.5 text-center bg-amber-50/70 dark:bg-amber-950/25 border-x border-amber-200/50 dark:border-amber-900/30 font-sans">
                      {(() => {
                        const promo = product.promoOffer;
                        if (promo && promo.hasActivePromo && promo.promoPrice > 0) {
                          const channel = promo.mediaChannel || (promo.mediaType.startsWith('TV') ? 'TV' : 'ENCARTE');
                          const badgeConfig = {
                            TV: { bg: 'bg-indigo-600 text-white', label: 'TV RJ', icon: Tv },
                            CLUBE: { bg: 'bg-purple-600 text-white', label: 'CLUBE', icon: Tag },
                            ENCARTE: { bg: 'bg-amber-600 text-white', label: 'OFERTA', icon: FileSpreadsheet },
                            LAMINA: { bg: 'bg-teal-700 text-white', label: 'LÂMINA', icon: Layers },
                            REDES: { bg: 'bg-rose-600 text-white', label: 'REDES', icon: Sparkles }
                          }[channel] || { bg: 'bg-amber-600 text-white', label: 'PROMO', icon: Tag };
                          const IconComponent = badgeConfig.icon;
                          const savingsPct = promo.regularPrice && promo.regularPrice > promo.promoPrice
                            ? Math.round(((promo.regularPrice - promo.promoPrice) / promo.regularPrice) * 100)
                            : (stats.avgPrice > promo.promoPrice ? Math.round(((stats.avgPrice - promo.promoPrice) / stats.avgPrice) * 100) : 0);

                          return (
                            <button
                              type="button"
                              onClick={() => setSelectedTvPromoProduct({
                                product,
                                promo,
                                stats
                              })}
                              className="w-full text-left p-1.5 rounded-xl bg-white hover:bg-amber-50 dark:bg-slate-900 dark:hover:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 transition group cursor-pointer shadow-xs hover:shadow-md"
                              title={`Conferir oferta real: ${promo.chainName} (${promo.mediaLabel})`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-mono font-black text-xs text-amber-950 dark:text-amber-100">
                                  R$ {promo.promoPrice.toFixed(2)}
                                </span>
                                <span className={`text-[8px] font-black uppercase px-1.5 py-0.2 rounded-full flex items-center gap-0.5 ${badgeConfig.bg}`}>
                                  <IconComponent className="w-2.5 h-2.5" />
                                  <span>{badgeConfig.label}</span>
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-[9px] text-slate-600 dark:text-slate-300 font-semibold mt-0.5">
                                <span className="truncate max-w-[85px] font-bold text-slate-800 dark:text-slate-100">
                                  {promo.chainName.split(' ')[0]}
                                </span>
                                {savingsPct > 0 && (
                                  <span className="text-[8px] font-black text-emerald-700 dark:text-emerald-400 font-mono">
                                    -{savingsPct}%
                                  </span>
                                )}
                              </div>
                              <div className="text-[8px] text-amber-800 dark:text-amber-300 truncate font-sans mt-0.5 font-medium border-t border-amber-100 dark:border-amber-900/40 pt-0.5">
                                {promo.validity.split('(')[0].trim()}
                              </div>
                            </button>
                          );
                        }
                        return (
                          <span className="text-[11px] text-slate-400 dark:text-slate-600 font-mono font-medium select-none" title="Sem oferta promocional publicada no momento nas redes conectadas">
                            —
                          </span>
                        );
                      })()}
                    </td>

                    {/* Menor RJ */}
                    <td className="py-3 px-2.5 text-right font-black text-emerald-700 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/40">
                      {stats.minPrice > 0 ? `R$ ${stats.minPrice.toFixed(2)}` : '—'}
                    </td>

                    {/* Maior RJ */}
                    <td className="py-3 px-2.5 text-right font-black text-rose-700 dark:text-rose-400 bg-rose-50/60 dark:bg-rose-950/30">
                      {stats.maxPrice > 0 ? `R$ ${stats.maxPrice.toFixed(2)}` : '—'}
                    </td>

                    {/* Média RJ */}
                    <td className="py-3 px-2.5 text-right font-black text-slate-900 dark:text-white bg-slate-100/70 dark:bg-slate-800/70">
                      <div className="flex items-center justify-end gap-1.5">
                        <span>{stats.avgPrice > 0 ? `R$ ${stats.avgPrice.toFixed(2)}` : '—'}</span>
                        {stats.avgPrice > 0 && (
                          <button
                            type="button"
                            onClick={() => handleOpenPriceHistory(product, undefined, stats)}
                            className="p-1 rounded text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-100/60 dark:hover:bg-emerald-950/60 transition cursor-pointer"
                            title="Ver gráfico de evolução do preço médio no RJ"
                          >
                            <History className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          </button>
                        )}
                      </div>
                    </td>

                    {/* Spread */}
                    <td className="py-3 px-2.5 text-right font-bold text-amber-700 dark:text-amber-300 bg-amber-50/60 dark:bg-amber-950/20">
                      {stats.spread > 0 ? `R$ ${stats.spread.toFixed(2)}` : '—'}
                    </td>

                    {/* Fonte / Auditoria */}
                    <td className="py-3 px-3 font-sans text-center text-[10px] text-slate-500 whitespace-nowrap">
                      {(() => {
                        const liveCount = Object.values(product.chainMeta || {}).filter(m => m?.origin === 'LIVE_API').length;
                        const manualCount = Object.values(product.chainMeta || {}).filter(m => m?.origin === 'MANUAL').length;
                        if (liveCount > 0) {
                          return (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold" title={product.lastSurveyDate}>
                              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                              <span>{liveCount} API{manualCount > 0 ? ` + ${manualCount} Man.` : ' ao vivo'}</span>
                            </span>
                          );
                        }
                        if (manualCount > 0) {
                          return (
                            <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400 font-semibold" title={product.lastSurveyDate}>
                              <PenLine className="w-3 h-3 text-sky-500" />
                              <span>{manualCount} Manual</span>
                            </span>
                          );
                        }
                        return (
                          <span className="text-slate-400 dark:text-slate-500" title="Sem cotação ativa nas APIs conectadas no momento">
                            Sem cotação
                          </span>
                        );
                      })()}
                    </td>
                  </tr>
                );
              })}
            </tbody>

            {/* Linhas de Fechamento Estatístico da Tabela com Painel Congelado */}
            <tfoot className="bg-slate-100/95 dark:bg-slate-800/95 border-t-2 border-slate-300 dark:border-slate-700 font-mono text-xs sticky bottom-0 z-30 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)]">
              {/* Linha 1: Média Geral RJ */}
              <tr className="font-bold text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800">
                <td className="sticky bottom-0 left-0 z-40 bg-slate-100 dark:bg-slate-800 py-2.5 px-3.5 font-sans border-r-2 border-slate-300 dark:border-slate-700 shadow-[4px_0_8px_-2px_rgba(0,0,0,0.12)] min-w-[240px] max-w-[280px]">
                  <div className="flex items-center justify-between">
                    <span>MÉDIA GERAL RJ (12 Redes)</span>
                    <Pin className="w-3 h-3 text-emerald-600 dark:text-emerald-400 rotate-45 shrink-0" />
                  </div>
                </td>
                <td className="py-2.5 px-2 text-center font-sans text-[10px] text-slate-500 whitespace-nowrap">MÉDIA</td>
                {RJ_SUPERMARKET_CHAINS.map(chain => {
                  const ch = chainAverages[chain.id];
                  return (
                    <td key={chain.id} className="py-2.5 px-2.5 text-right font-black whitespace-nowrap">
                      {ch && ch.count > 0 ? `R$ ${ch.avg.toFixed(2)}` : '—'}
                    </td>
                  );
                })}
                <td className="py-2.5 px-3 text-center text-amber-800 dark:text-amber-200 font-black bg-amber-100/60 dark:bg-amber-950/40 whitespace-nowrap">
                  {tvPromoSummary.count > 0 ? `R$ ${tvPromoSummary.avgPromo.toFixed(2)}` : '—'}
                </td>
                <td className="py-2.5 px-2.5 text-right text-emerald-700 dark:text-emerald-300 font-black whitespace-nowrap">
                  {categorySummary.minPriceCategory > 0 ? `R$ ${categorySummary.minPriceCategory.toFixed(2)}` : '—'}
                </td>
                <td className="py-2.5 px-2.5 text-right text-rose-700 dark:text-rose-400 font-black whitespace-nowrap">
                  {categorySummary.maxPriceCategory > 0 ? `R$ ${categorySummary.maxPriceCategory.toFixed(2)}` : '—'}
                </td>
                <td className="py-2.5 px-2.5 text-right text-slate-900 dark:text-white font-black whitespace-nowrap">
                  {categorySummary.avgPriceCategory > 0 ? `R$ ${categorySummary.avgPriceCategory.toFixed(2)}` : '—'}
                </td>
                <td className="py-2.5 px-2.5 text-right text-amber-700 dark:text-amber-300 font-black whitespace-nowrap">
                  {categorySummary.avgSpread > 0 ? `R$ ${categorySummary.avgSpread.toFixed(2)}` : '—'}
                </td>
                <td className="py-2.5 px-3 font-sans text-center text-[10px] text-slate-500 whitespace-nowrap">Média Geral Ponderada</td>
              </tr>

              {/* Linha 2: Menor Preço Registrado */}
              <tr className="text-emerald-800 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/30 font-bold">
                <td className="sticky bottom-0 left-0 z-40 bg-emerald-50 dark:bg-slate-800 py-2 px-3.5 font-sans text-[11px] border-r-2 border-emerald-200 dark:border-slate-700 shadow-[4px_0_8px_-2px_rgba(0,0,0,0.12)] min-w-[240px] max-w-[280px]">
                  MENOR PREÇO REGISTRADO RJ
                </td>
                <td className="py-2 px-2 text-center font-sans text-[10px] whitespace-nowrap">MÍNIMO</td>
                {RJ_SUPERMARKET_CHAINS.map(chain => {
                  const ch = chainAverages[chain.id];
                  return (
                    <td key={chain.id} className="py-2 px-2.5 text-right whitespace-nowrap">
                      {ch && ch.count > 0 ? `R$ ${ch.min.toFixed(2)}` : '—'}
                    </td>
                  );
                })}
                <td className="py-2 px-3 text-center text-amber-900 dark:text-amber-300 font-black bg-amber-100/70 dark:bg-amber-950/50 whitespace-nowrap">
                  {tvPromoSummary.count > 0 ? `R$ ${tvPromoSummary.minPromo.toFixed(2)}` : '—'}
                </td>
                <td className="py-2 px-2.5 text-right text-emerald-700 font-black whitespace-nowrap">
                  {categorySummary.minPriceCategory > 0 ? `R$ ${categorySummary.minPriceCategory.toFixed(2)}` : '—'}
                </td>
                <td className="py-2 px-2.5 text-right whitespace-nowrap">-</td>
                <td className="py-2 px-2.5 text-right whitespace-nowrap">-</td>
                <td className="py-2 px-2.5 text-right whitespace-nowrap">-</td>
                <td className="py-2 px-3 font-sans text-center text-[10px] text-emerald-700 dark:text-emerald-400 whitespace-nowrap">Piso Atacarejo / Popular</td>
              </tr>

              {/* Linha 3: Maior Preço Registrado */}
              <tr className="text-rose-800 dark:text-rose-300 bg-rose-50/80 dark:bg-rose-950/30 font-bold">
                <td className="sticky bottom-0 left-0 z-40 bg-rose-50 dark:bg-slate-800 py-2 px-3.5 font-sans text-[11px] border-r-2 border-rose-200 dark:border-slate-700 shadow-[4px_0_8px_-2px_rgba(0,0,0,0.12)] min-w-[240px] max-w-[280px]">
                  MAIOR PREÇO REGISTRADO RJ
                </td>
                <td className="py-2 px-2 text-center font-sans text-[10px] whitespace-nowrap">MÁXIMO</td>
                {RJ_SUPERMARKET_CHAINS.map(chain => {
                  const ch = chainAverages[chain.id];
                  return (
                    <td key={chain.id} className="py-2 px-2.5 text-right whitespace-nowrap">
                      {ch && ch.count > 0 ? `R$ ${ch.max.toFixed(2)}` : '—'}
                    </td>
                  );
                })}
                <td className="py-2 px-3 text-center text-slate-400 whitespace-nowrap">-</td>
                <td className="py-2 px-2.5 text-right whitespace-nowrap">-</td>
                <td className="py-2 px-2.5 text-right text-rose-700 font-black whitespace-nowrap">
                  {categorySummary.maxPriceCategory > 0 ? `R$ ${categorySummary.maxPriceCategory.toFixed(2)}` : '—'}
                </td>
                <td className="py-2 px-2.5 text-right whitespace-nowrap">-</td>
                <td className="py-2 px-2.5 text-right whitespace-nowrap">-</td>
                <td className="py-2 px-3 font-sans text-center text-[10px] text-rose-700 dark:text-rose-400 whitespace-nowrap">Teto Redes Premium</td>
              </tr>

              {/* Linha 4: Spread / Amplitude */}
              <tr className="text-amber-800 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/30 font-bold">
                <td className="sticky bottom-0 left-0 z-40 bg-amber-50 dark:bg-slate-800 py-2 px-3.5 font-sans text-[11px] border-r-2 border-amber-200 dark:border-slate-700 shadow-[4px_0_8px_-2px_rgba(0,0,0,0.12)] min-w-[240px] max-w-[280px]">
                  SPREAD DE BALCÃO (MÁX - MÍN)
                </td>
                <td className="py-2 px-2 text-center font-sans text-[10px] whitespace-nowrap">SPREAD</td>
                {RJ_SUPERMARKET_CHAINS.map(chain => {
                  const ch = chainAverages[chain.id];
                  const sp = ch && ch.count > 0 ? (ch.max - ch.min) : 0;
                  return (
                    <td key={chain.id} className="py-2 px-2.5 text-right whitespace-nowrap">
                      {ch && ch.count > 0 ? `R$ ${sp.toFixed(2)}` : '—'}
                    </td>
                  );
                })}
                <td className="py-2 px-3 text-center text-slate-400 whitespace-nowrap">-</td>
                <td className="py-2 px-2.5 text-right whitespace-nowrap">-</td>
                <td className="py-2 px-2.5 text-right whitespace-nowrap">-</td>
                <td className="py-2 px-2.5 text-right whitespace-nowrap">-</td>
                <td className="py-2 px-2.5 text-right text-amber-700 font-black whitespace-nowrap">
                  R$ {categorySummary.avgSpread.toFixed(2)}
                </td>
                <td className="py-2 px-3 font-sans text-center text-[10px] text-amber-700 dark:text-amber-400 whitespace-nowrap">Amplitude Praticada no RJ</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* 6. CRITÉRIOS METODOLÓGICOS E PROCEDÊNCIA REAL */}
        <div className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 leading-relaxed space-y-1.5">
          <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Critérios Metodológicos e Procedência Real • Varejo RJ</span>
          </div>
          <p className="text-[11px]">
            • <strong>Coleta Ao Vivo (Zero Simulação):</strong> Os preços exibidos para <em>Prezunic</em>, <em>Atacadão</em>, <em>Supermercados Mundial</em>, <em>Zona Sul</em>, <em>Hortifruti</em> e <em>Guanabara</em> são consultados em tempo real diretamente nas APIs e portais oficiais de ofertas de cada rede.
          </p>
          <p className="text-[11px]">
            • <strong>Transparência e Conferência Direta:</strong> Ao passar o mouse sobre qualquer preço sincronizado você vê o nome exato do produto encontrado na rede e pode clicar no ícone de link externo para conferir o valor direto no site oficial.
          </p>
          <p className="text-[11px]">
            • <strong>Lançamento Manual Preservado:</strong> Redes sem API pública aberta (<em>Supermarket, Rede Economia, Dom Atacadista, Assaí RJ, Princesa e Multi Market</em>) permanecem em branco (—) até que você clique na célula e informe o preço pesquisado em loja; valores manuais ficam marcados com o selo <strong>MAN</strong> e não são sobrescritos ao sincronizar.
          </p>
        </div>
      </div>

      {/* Modal de Detalhes e Auditoria de Veiculação de TV / Encarte */}
      {selectedTvPromoProduct && (
        <TvPromoDetailModal
          isOpen={!!selectedTvPromoProduct}
          onClose={() => setSelectedTvPromoProduct(null)}
          product={selectedTvPromoProduct.product}
          promo={selectedTvPromoProduct.promo}
          stats={selectedTvPromoProduct.stats}
        />
      )}

      {/* Modal / Popover de Histórico de Evolução de Preços (Últimas 4 Semanas) */}
      {selectedHistory.isOpen && selectedHistory.product && (
        <PriceHistoryModal
          isOpen={selectedHistory.isOpen}
          onClose={handleClosePriceHistory}
          product={selectedHistory.product}
          initialChainId={selectedHistory.chainId}
          stats={selectedHistory.stats}
        />
      )}

      {/* Modal de Auditoria e Varredura Executiva do Radar TV & Encartes RJ */}
      {isRadarAuditOpen && (
        <TvRadarAuditModal
          isOpen={isRadarAuditOpen}
          onClose={() => setIsRadarAuditOpen(false)}
          telemetry={radarAuditTelemetry}
          activeCategoryId={activeCategoryId}
        />
      )}

      {/* Modal de Auditoria de Discrepância / Paridade de Preços ERP */}
      {isDiscrepancyModalOpen && (
        <DiscrepancyAuditModal
          isOpen={isDiscrepancyModalOpen}
          onClose={() => setIsDiscrepancyModalOpen(false)}
          report={auditReport}
          onHarmonizeAll={handleHarmonizeAll}
          onHarmonizeSingle={handleHarmonizeSingle}
          isHarmonizing={isHarmonizing}
        />
      )}
    </div>
  );
};
