import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileSpreadsheet,
  FileText,
  MapPin,
  Printer,
  Save,
  ShieldCheck,
  ThermometerSnowflake,
  Truck,
  X,
} from 'lucide-react';
import {
  OfficialSupplierOrderOptions,
  SlaughterhouseCutCategory,
  SlaughterhouseOrderRecord,
  Store,
} from '../../types/erp';
import { formatCurrencyBRL, formatNumberBR } from '../../services/calculationService';
import { SLAUGHTERHOUSE_CATEGORY_META, SLAUGHTERHOUSE_CATEGORY_ORDER } from '../../services/slaughterhouseOrderService';
import { PdfReportService } from '../../services/pdfReportService';
import { ExcelExportService } from '../../services/excelExportService';
import { PrintEngineService } from '../../services/printEngineService';

interface SupplierPurchaseOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: SlaughterhouseOrderRecord | null;
  stores: Store[];
  onConfirmAndSave?: (
    updatedOrder: SlaughterhouseOrderRecord,
    nextStatus: 'RASCUNHO' | 'ENVIADO' | 'CONFIRMADO'
  ) => void;
  showToast: (msg: string) => void;
}

const ORDER_FIELD_BY_CAT: Record<
  SlaughterhouseCutCategory,
  keyof SlaughterhouseOrderRecord['rows'][number]['order']
> = {
  dianteiro: 'pedidoDianteiro',
  traseiro: 'pedidoTraseiro',
  coxao: 'pedidoCoxao',
  alcatrao: 'pedidoAlcatrao',
  costela: 'pedidoCostela',
};

const formatIsoBr = (iso?: string): string => {
  if (!iso) return '—';
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
};

export const SupplierPurchaseOrderModal: React.FC<SupplierPurchaseOrderModalProps> = ({
  isOpen,
  onClose,
  order,
  stores,
  onConfirmAndSave,
  showToast,
}) => {
  const [onlyStoresWithOrder, setOnlyStoresWithOrder] = useState(true);
  const [freightType, setFreightType] = useState<
    'CIF (Entrega pelo Fornecedor)' | 'FOB (Retirada pelo Comprador)'
  >('CIF (Entrega pelo Fornecedor)');
  const [deliveryLocation, setDeliveryLocation] = useState(
    'Câmaras Frias das Filiais conforme Romaneio'
  );
  const [temperatureSpec, setTemperatureSpec] = useState('0°C a 4°C — Resfriado c/ Carimbo SIF');
  const [validityDate, setValidityDate] = useState('');
  const [customNotes, setCustomNotes] = useState('');
  const [status, setStatus] = useState<'RASCUNHO' | 'ENVIADO' | 'CONFIRMADO'>('ENVIADO');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    if (isOpen && order) {
      setCustomNotes(order.notes || '');
      setStatus(order.status || 'ENVIADO');
      setValidityDate(order.deliveryDate || order.date || '');
      setCopiedSummary(false);
    }
  }, [isOpen, order]);

  const effectiveOrder = useMemo<SlaughterhouseOrderRecord | null>(() => {
    if (!order) return null;
    return {
      ...order,
      status,
      notes: customNotes,
    };
  }, [order, status, customNotes]);

  const exportOptions = useMemo<OfficialSupplierOrderOptions>(
    () => ({
      onlyStoresWithOrder,
      freightType,
      deliveryLocation,
      temperatureSpec,
      validityDate: validityDate || undefined,
      customNotes,
      stores,
    }),
    [onlyStoresWithOrder, freightType, deliveryLocation, temperatureSpec, validityDate, customNotes, stores]
  );

  const cutSummaryItems = useMemo(() => {
    if (!effectiveOrder) return [];
    const allItems = SLAUGHTERHOUSE_CATEGORY_ORDER.map((cat) => {
      const st = effectiveOrder.standards[cat];
      const meta = SLAUGHTERHOUSE_CATEGORY_META[cat];
      const field = ORDER_FIELD_BY_CAT[cat];
      const qtyPieces = (effectiveOrder.rows || []).reduce(
        (acc, r) => acc + Math.round(Number(r.order?.[field] || 0)),
        0
      );
      const stdKg = st?.standardWeightKg || meta.defaultWeightKg;
      const weightKg = qtyPieces * stdKg;
      const costPerKg = st?.costPerKg || 0;
      const subtotalR$ = weightKg * costPerKg;
      return {
        cat,
        code: meta.mesaCode,
        label: st?.label || meta.label,
        description: `${st?.label || meta.label} Bovino — ${meta.desossaDescription}`,
        qtyPieces,
        stdKg,
        weightKg,
        costPerKg,
        subtotalR$,
      };
    });
    return allItems.some((c) => c.qtyPieces > 0) ? allItems.filter((c) => c.qtyPieces > 0) : allItems;
  }, [effectiveOrder]);

  const displayedRows = useMemo(() => {
    if (!effectiveOrder) return [];
    const rows = effectiveOrder.rows || [];
    if (!onlyStoresWithOrder) return rows;
    const nonZero = rows.filter((r) => (r.order?.totalPieces || 0) > 0);
    return nonZero.length > 0 ? nonZero : rows;
  }, [effectiveOrder, onlyStoresWithOrder]);

  const totals = useMemo(() => {
    const sum = (fn: (r: SlaughterhouseOrderRecord['rows'][number]) => number) =>
      displayedRows.reduce((acc, r) => acc + fn(r), 0);
    return {
      dianteiro: sum((r) => Math.round(r.order?.pedidoDianteiro || 0)),
      traseiro: sum((r) => Math.round(r.order?.pedidoTraseiro || 0)),
      coxao: sum((r) => Math.round(r.order?.pedidoCoxao || 0)),
      alcatrao: sum((r) => Math.round(r.order?.pedidoAlcatrao || 0)),
      costela: sum((r) => Math.round(r.order?.pedidoCostela || 0)),
      totalPieces: sum((r) => Math.round(r.order?.totalPieces || 0)),
      totalWeightKg: sum((r) => r.order?.totalWeightKg || 0),
      totalCostR$: sum((r) => r.order?.totalCostR$ || 0),
    };
  }, [displayedRows]);

  if (!isOpen || !effectiveOrder) return null;

  const sup = effectiveOrder.supplierDetails;
  const avgCostKg =
    effectiveOrder.totalWeightKg > 0 ? effectiveOrder.totalCostR$ / effectiveOrder.totalWeightKg : 0;

  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    try {
      await PdfReportService.generateAndDownloadOfficialSupplierOrderPdf(effectiveOrder, exportOptions);
      showToast(`Pedido Oficial PDF ${effectiveOrder.orderNumber} gerado com sucesso!`);
    } catch (err: any) {
      showToast(`Erro ao gerar PDF oficial: ${err?.message || 'falha inesperada'}`);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleDownloadExcel = async () => {
    setIsExportingExcel(true);
    try {
      await ExcelExportService.exportOfficialSupplierOrderToXLSX(effectiveOrder, exportOptions);
      showToast(`Pedido Oficial Excel (.XLSX) ${effectiveOrder.orderNumber} exportado com sucesso!`);
    } catch (err: any) {
      showToast(`Erro ao exportar Excel oficial: ${err?.message || 'falha inesperada'}`);
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handlePrint = () => {
    const html = PrintEngineService.generateOfficialSupplierOrderHtml(effectiveOrder, exportOptions);
    PrintEngineService.printDocument(html, {
      documentTitle: `Pedido_Oficial_Fornecedor_${effectiveOrder.orderNumber}`,
      landscape: false,
    });
  };

  const handleCopyWhatsAppText = async () => {
    const lines: string[] = [
      `*ORDEM DE COMPRA / PEDIDO OFICIAL N° ${effectiveOrder.orderNumber}*`,
      `GAPP — Gestão Integral de Compra`,
      `━━━━━━━━━━━━━━━━━━━━━━`,
      `*Fornecedor:* ${sup?.name || effectiveOrder.supplier}${sup?.sifNumber ? ` (${sup.sifNumber})` : ''}`,
      ...(sup?.cnpj ? [`*CNPJ:* ${sup.cnpj}`] : []),
      `*Emissão:* ${formatIsoBr(effectiveOrder.date)}  |  *Entrega:* ${formatIsoBr(effectiveOrder.deliveryDate)}`,
      `*Pagamento:* ${effectiveOrder.paymentTerms || '14 dias / Boleto'}`,
      `*Frete:* ${freightType}`,
      `*Comprador:* ${effectiveOrder.buyer || 'Patrick Pessoa'}`,
      ``,
      `*1. RESUMO POR CORTE SOLICITADO:*`,
      ...cutSummaryItems.map(
        (c) =>
          `• *${c.label}:* ${formatNumberBR(c.qtyPieces, 0)} pçs (~${formatNumberBR(c.weightKg, 1)} kg) — ${formatCurrencyBRL(c.costPerKg)}/kg = *${formatCurrencyBRL(c.subtotalR$)}*`
      ),
      ``,
      `*2. ROMANEIO POR FILIAL (${displayedRows.length} loja(s)):*`,
      ...displayedRows.map((r) => {
        const cuts: string[] = [];
        if ((r.order?.pedidoDianteiro || 0) > 0) cuts.push(`Diant: ${Math.round(r.order.pedidoDianteiro)}`);
        if ((r.order?.pedidoTraseiro || 0) > 0) cuts.push(`Tras: ${Math.round(r.order.pedidoTraseiro)}`);
        if ((r.order?.pedidoCoxao || 0) > 0) cuts.push(`Cox: ${Math.round(r.order.pedidoCoxao)}`);
        if ((r.order?.pedidoAlcatrao || 0) > 0) cuts.push(`Alc: ${Math.round(r.order.pedidoAlcatrao)}`);
        if ((r.order?.pedidoCostela || 0) > 0) cuts.push(`Cost: ${Math.round(r.order.pedidoCostela)}`);
        return `• *${r.storeName}:* ${cuts.join(' | ')} (Total: ${Math.round(r.order?.totalPieces || 0)} pçs)`;
      }),
      ``,
      `━━━━━━━━━━━━━━━━━━━━━━`,
      `*TOTAL PEÇAS:* ${formatNumberBR(totals.totalPieces, 0)} peças`,
      `*PESO TOTAL EST.:* ${formatNumberBR(totals.totalWeightKg, 1)} kg`,
      `*VALOR TOTAL EST.:* ${formatCurrencyBRL(totals.totalCostR$)}`,
      ...(customNotes ? [``, `*Obs.:* ${customNotes}`] : []),
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      showToast('Pedido oficial copiado para área de transferência (pronto para WhatsApp / E-mail).');
      setTimeout(() => setCopiedSummary(false), 3000);
    } catch {
      showToast('Não foi possível copiar automaticamente. Use a opção PDF ou Excel.');
    }
  };

  const handleConfirmSave = () => {
    if (onConfirmAndSave) {
      onConfirmAndSave(effectiveOrder, status);
    }
  };

  return (
    <div className="fixed inset-0 z-[10040] flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-slate-100 dark:bg-slate-950 w-full max-w-[1160px] max-h-[95vh] rounded-2xl border border-slate-300 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden">
        {/* Barra Superior de Comando */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#113829] text-white border-b-2 border-[#b5e550] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-[#b5e550]/40 text-[#b5e550] flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-black tracking-tight text-white truncate">
                  Pedido Oficial ao Fornecedor — {effectiveOrder.orderNumber}
                </h3>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-[#b5e550] text-[#113829]">
                  DOCUMENTO EXTERNO • SOMENTE PEDIDO (PEÇAS)
                </span>
              </div>
              <p className="text-[11px] text-emerald-100/85 truncate mt-0.5">
                Sem colunas internas de estoque, vendas ou sugestões — pronto para emissão oficial ao frigorífico.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={isExportingExcel}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-xs transition cursor-pointer disabled:opacity-60"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{isExportingExcel ? 'Gerando...' : 'Excel (.XLSX)'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExportingPdf}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white border border-white/15 text-xs font-extrabold shadow-xs transition cursor-pointer disabled:opacity-60"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{isExportingPdf ? 'Gerando...' : 'PDF Oficial'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/12 hover:bg-white/20 text-white border border-white/20 text-xs font-bold transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir</span>
            </button>

            <button
              type="button"
              onClick={handleCopyWhatsAppText}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition cursor-pointer"
              title="Copiar texto formatado do pedido para WhatsApp ou E-mail"
            >
              {copiedSummary ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedSummary ? 'Copiado!' : 'WhatsApp / Texto'}</span>
            </button>

            {onConfirmAndSave && (
              <button
                type="button"
                onClick={handleConfirmSave}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#b5e550] hover:bg-[#c6ee6d] text-[#113829] text-xs font-black shadow-xs transition cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Salvar Pedido</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/10 text-emerald-100 cursor-pointer ml-1"
              title="Fechar Pedido Oficial"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Barra de Configuração Comercial Rápida */}
        <div className="px-4 sm:px-5 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 shrink-0">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-0.5">
              Status Oficial do Pedido
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'RASCUNHO' | 'ENVIADO' | 'CONFIRMADO')}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white outline-none"
            >
              <option value="RASCUNHO">RASCUNHO</option>
              <option value="ENVIADO">ENVIADO AO FORNECEDOR</option>
              <option value="CONFIRMADO">CONFIRMADO / APROVADO</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-0.5">
              Modalidade de Frete
            </label>
            <select
              value={freightType}
              onChange={(e) =>
                setFreightType(
                  e.target.value as 'CIF (Entrega pelo Fornecedor)' | 'FOB (Retirada pelo Comprador)'
                )
              }
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white outline-none"
            >
              <option value="CIF (Entrega pelo Fornecedor)">CIF (Entrega pelo Fornecedor)</option>
              <option value="FOB (Retirada pelo Comprador)">FOB (Retirada pelo Comprador)</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-0.5">
              Validade da Ordem
            </label>
            <input
              type="date"
              value={validityDate}
              onChange={(e) => setValidityDate(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 mb-0.5">
              Local de Entrega / Descarga
            </label>
            <input
              type="text"
              value={deliveryLocation}
              onChange={(e) => setDeliveryLocation(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white outline-none"
            />
          </div>

          <div className="flex items-end">
            <label className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyStoresWithOrder}
                onChange={(e) => setOnlyStoresWithOrder(e.target.checked)}
                className="rounded text-emerald-700 focus:ring-emerald-500"
              />
              <span className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200 leading-tight">
                Apenas filiais com pedido (&gt; 0)
              </span>
            </label>
          </div>
        </div>

        {/* Documento Oficial (Visualização A4 Executiva) */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-6">
          <div className="bg-white text-slate-900 rounded-xl border border-slate-300 shadow-lg max-w-[980px] mx-auto overflow-hidden">
            {/* Cabeçalho do Documento Oficial */}
            <div className="bg-[#113829] text-white px-5 sm:px-7 py-5 border-b-4 border-[#b5e550] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-13 h-13 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 shadow-sm">
                  <img
                    src="/patrick-pessoa-brand.png"
                    alt="GAPP - Patrick Pessoa"
                    className="w-full h-full object-contain"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/brand-logo.svg';
                    }}
                  />
                </div>
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#b5e550]">
                    GAPP - PATRICK PESSOA • DEPARTAMENTO DE COMPRAS
                  </div>
                  <h1 className="text-lg sm:text-xl font-black tracking-tight text-white leading-tight mt-0.5">
                    ORDEM DE COMPRA / PEDIDO OFICIAL N° {effectiveOrder.orderNumber}
                  </h1>
                  <div className="text-xs text-emerald-100/85 mt-0.5">
                    Fornecimento de Cortes Bovinos • Emissão: {formatIsoBr(effectiveOrder.date)} • Entrega Prevista:{' '}
                    <strong>{formatIsoBr(effectiveOrder.deliveryDate)}</strong>
                  </div>
                </div>
              </div>

              <div className="bg-white/10 border border-white/20 rounded-xl px-4 py-2.5 text-left sm:text-right text-xs space-y-0.5 shrink-0">
                <div className="text-[10px] uppercase tracking-wider text-emerald-200 font-bold">
                  Autenticação: OC-{effectiveOrder.orderNumber}
                </div>
                <div className="font-black text-[#b5e550] text-sm">
                  {formatCurrencyBRL(totals.totalCostR$)}
                </div>
                <div className="text-[11px] text-white/90 font-semibold">
                  Status: <span className="uppercase">{status}</span>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-7 space-y-6">
              {/* Identificação das Partes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Fornecedor / Frigorífico */}
                <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50/70">
                  <div className="px-3.5 py-2 bg-slate-900 text-white text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#b5e550]" />
                    <span>Fornecedor / Frigorífico (Contratado)</span>
                  </div>
                  <div className="p-3.5 text-xs space-y-1 text-slate-700">
                    <div className="text-sm font-black text-slate-900">
                      {sup?.name || effectiveOrder.supplier}
                    </div>
                    {sup?.tradeName && (
                      <div>
                        <span className="text-slate-500">Nome Fantasia:</span>{' '}
                        <strong className="text-slate-900">{sup.tradeName}</strong>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                      <span>
                        <span className="text-slate-500">CNPJ:</span>{' '}
                        <strong className="font-mono">{sup?.cnpj || 'Conforme cadastro'}</strong>
                      </span>
                      <span>
                        <span className="text-slate-500">IE:</span>{' '}
                        <strong className="font-mono">{sup?.stateRegistration || '—'}</strong>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                      <span>
                        <span className="text-slate-500">Registro SIF:</span>{' '}
                        <strong className="text-emerald-800">{sup?.sifNumber || 'Obrigatório'}</strong>
                      </span>
                      <span>
                        <span className="text-slate-500">Planta:</span>{' '}
                        <strong>{sup ? `${sup.city} / ${sup.state}` : 'Conforme cadastro'}</strong>
                      </span>
                    </div>
                    <div className="pt-1 border-t border-slate-200/80 flex flex-wrap gap-x-4 gap-y-0.5">
                      <span>
                        <span className="text-slate-500">Contato:</span>{' '}
                        <strong>{sup?.contactName || 'Comercial'}</strong>
                      </span>
                      <span>
                        <span className="text-slate-500">Telefone:</span>{' '}
                        <strong className="font-mono">{sup?.phone || '—'}</strong>
                      </span>
                    </div>
                    {sup?.email && (
                      <div>
                        <span className="text-slate-500">E-mail:</span> <strong>{sup.email}</strong>
                      </div>
                    )}
                  </div>
                </div>

                {/* Comprador / Condições Comerciais */}
                <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50/70">
                  <div className="px-3.5 py-2 bg-[#113829] text-[#b5e550] text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Comprador & Condições Comerciais (Contratante)</span>
                  </div>
                  <div className="p-3.5 text-xs space-y-1 text-slate-700">
                    <div className="text-sm font-black text-slate-900">
                      GAPP — Gestão Integral de Compra (Rede 16 Filiais)
                    </div>
                    <div>
                      <span className="text-slate-500">Comprador Responsável:</span>{' '}
                      <strong className="text-slate-900">{effectiveOrder.buyer || 'Patrick Pessoa'}</strong>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        <span className="text-slate-500">Emissão:</span>{' '}
                        <strong>{formatIsoBr(effectiveOrder.date)}</strong>
                      </span>
                      <span>
                        <span className="text-slate-500">Previsão Entrega:</span>{' '}
                        <strong className="text-emerald-800">{formatIsoBr(effectiveOrder.deliveryDate)}</strong>
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Condição de Pagamento:</span>{' '}
                      <strong>{effectiveOrder.paymentTerms || '14 dias / Boleto'}</strong>
                      {validityDate && (
                        <span className="ml-3">
                          <span className="text-slate-500">Validade:</span>{' '}
                          <strong>{formatIsoBr(validityDate)}</strong>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <Truck className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="text-slate-500">Frete:</span> <strong>{freightType}</strong>
                    </div>
                    <div className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="text-slate-500">Descarga:</span> <strong>{deliveryLocation}</strong>
                    </div>
                    <div className="flex items-center gap-1">
                      <ThermometerSnowflake className="w-3 h-3 text-sky-600 shrink-0" />
                      <span className="text-slate-500">Temperatura:</span> <strong>{temperatureSpec}</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* KPIs Executivos do Pedido Oficial */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-[#113829] text-white">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                    Total Peças Pedidas
                  </div>
                  <div className="text-xl font-black font-mono mt-1">
                    {formatNumberBR(totals.totalPieces, 0)} <span className="text-xs font-semibold">peças</span>
                  </div>
                  <div className="text-[10px] text-emerald-200/80 mt-0.5">
                    {displayedRows.length} filial(is) no romaneio
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Peso Total Estimado
                  </div>
                  <div className="text-xl font-black font-mono text-slate-900 mt-1">
                    {formatNumberBR(totals.totalWeightKg, 1)} <span className="text-xs font-semibold">kg</span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Equiv. ~{effectiveOrder.totalBois} carcaças
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Preço Médio Negociado
                  </div>
                  <div className="text-xl font-black font-mono text-slate-900 mt-1">
                    {formatCurrencyBRL(avgCostKg)} <span className="text-xs font-semibold">/kg</span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Equiv. {formatCurrencyBRL(avgCostKg * 15)} / @
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border-2 border-emerald-300 bg-emerald-50">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                    Valor Total do Pedido
                  </div>
                  <div className="text-xl font-black font-mono text-emerald-800 mt-1">
                    {formatCurrencyBRL(totals.totalCostR$)}
                  </div>
                  <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                    {effectiveOrder.paymentTerms || 'Condição negociada'}
                  </div>
                </div>
              </div>

              {/* Quadro 1: Especificação Comercial dos Cortes Solicitados */}
              <div>
                <h2 className="text-xs font-black uppercase tracking-wider text-[#113829] mb-2 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>1. Especificação Comercial dos Cortes Solicitados</span>
                </h2>
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#113829] text-white text-[10px] font-extrabold uppercase tracking-wider">
                        <th className="py-2 px-3 text-center">Cód.</th>
                        <th className="py-2 px-3 text-left">Descrição Oficial do Corte Bovino</th>
                        <th className="py-2 px-2 text-center">Unid.</th>
                        <th className="py-2 px-2.5 text-center">Qtd. Peças</th>
                        <th className="py-2 px-2.5 text-right">Peso Padrão</th>
                        <th className="py-2 px-2.5 text-right">Peso Total (kg)</th>
                        <th className="py-2 px-2.5 text-right">Preço (R$/kg)</th>
                        <th className="py-2 px-3 text-right">Subtotal (R$)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-mono text-[11px] tabular-nums">
                      {cutSummaryItems.map((c) => (
                        <tr key={c.cat} className="hover:bg-slate-50">
                          <td className="py-2 px-3 text-center font-bold text-slate-700">{c.code}</td>
                          <td className="py-2 px-3 font-sans font-semibold text-slate-900">{c.description}</td>
                          <td className="py-2 px-2 text-center font-sans text-[10px] font-bold text-slate-500">
                            PEÇA
                          </td>
                          <td className="py-2 px-2.5 text-center font-black text-emerald-800 bg-emerald-50/60">
                            {formatNumberBR(c.qtyPieces, 0)}
                          </td>
                          <td className="py-2 px-2.5 text-right text-slate-600">
                            {formatNumberBR(c.stdKg, 1)} kg
                          </td>
                          <td className="py-2 px-2.5 text-right font-bold text-slate-900">
                            {formatNumberBR(c.weightKg, 1)} kg
                          </td>
                          <td className="py-2 px-2.5 text-right text-slate-700">
                            {formatCurrencyBRL(c.costPerKg)}
                          </td>
                          <td className="py-2 px-3 text-right font-black text-emerald-800">
                            {formatCurrencyBRL(c.subtotalR$)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 font-mono font-black text-xs border-t-2 border-slate-300">
                        <td colSpan={3} className="py-2.5 px-3 font-sans text-left text-slate-900">
                          TOTAL GERAL DOS CORTES PEDIDOS
                        </td>
                        <td className="py-2.5 px-2.5 text-center text-emerald-900 bg-emerald-100/70">
                          {formatNumberBR(totals.totalPieces, 0)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-slate-500">—</td>
                        <td className="py-2.5 px-2.5 text-right text-slate-900">
                          {formatNumberBR(totals.totalWeightKg, 1)} kg
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-slate-800">
                          {formatCurrencyBRL(avgCostKg)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-emerald-900 bg-emerald-100">
                          {formatCurrencyBRL(totals.totalCostR$)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Quadro 2: Romaneio Oficial de Entrega por Filial — SOMENTE CAMPOS DE PEDIDO (PEÇAS) */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h2 className="text-xs font-black uppercase tracking-wider text-[#113829] flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-emerald-700" />
                    <span>
                      2. Romaneio Oficial de Entrega por Filial — Campos de Pedido (Peças) • {displayedRows.length}{' '}
                      Filial(is)
                    </span>
                  </h2>
                  <span className="text-[10px] font-bold text-slate-500">
                    Exibição limpa ao fornecedor (sem estoque, vendas ou sugestões)
                  </span>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="text-[10px] font-extrabold uppercase text-white">
                        <th rowSpan={2} className="bg-slate-900 py-2 px-2.5 text-center border-r border-slate-700 w-9">
                          #
                        </th>
                        <th rowSpan={2} className="bg-slate-900 py-2 px-3 text-left border-r border-slate-700">
                          Filial / Destino de Entrega
                        </th>
                        <th
                          colSpan={5}
                          className="bg-[#113829] text-[#b5e550] py-1.5 text-center border-r border-emerald-800"
                        >
                          Campos de Pedido (Peças)
                        </th>
                        <th colSpan={3} className="bg-slate-800 py-1.5 text-center">
                          Resumo por Filial
                        </th>
                      </tr>
                      <tr className="text-[10px] font-bold uppercase border-b border-slate-300">
                        <th className="py-1.5 px-2 text-center bg-emerald-100 text-emerald-950 border-r border-emerald-200">
                          Dianteiro
                        </th>
                        <th className="py-1.5 px-2 text-center bg-emerald-100 text-emerald-950 border-r border-emerald-200">
                          Traseiro
                        </th>
                        <th className="py-1.5 px-2 text-center bg-emerald-100 text-emerald-950 border-r border-emerald-200">
                          Coxão
                        </th>
                        <th className="py-1.5 px-2 text-center bg-emerald-100 text-emerald-950 border-r border-emerald-200">
                          Alcatrão
                        </th>
                        <th className="py-1.5 px-2 text-center bg-emerald-100 text-emerald-950 border-r border-slate-300">
                          Costela
                        </th>
                        <th className="py-1.5 px-2 text-center bg-slate-100 text-slate-800 border-r border-slate-200">
                          Total Pçs
                        </th>
                        <th className="py-1.5 px-2.5 text-right bg-slate-100 text-slate-800 border-r border-slate-200">
                          Peso (kg)
                        </th>
                        <th className="py-1.5 px-3 text-right bg-slate-100 text-slate-800">
                          Valor (R$)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-mono text-[11px] tabular-nums">
                      {displayedRows.map((r, idx) => {
                        const stInfo = stores.find((s) => s.id === r.storeId);
                        const d = Math.round(r.order?.pedidoDianteiro || 0);
                        const t = Math.round(r.order?.pedidoTraseiro || 0);
                        const cx = Math.round(r.order?.pedidoCoxao || 0);
                        const al = Math.round(r.order?.pedidoAlcatrao || 0);
                        const co = Math.round(r.order?.pedidoCostela || 0);

                        const renderQty = (val: number, isLastCut = false) => (
                          <td
                            className={`py-2 px-2 text-center ${
                              isLastCut ? 'border-r border-slate-300' : 'border-r border-emerald-100'
                            } ${
                              val > 0
                                ? 'font-black text-emerald-900 bg-emerald-50/70'
                                : 'text-slate-300'
                            }`}
                          >
                            {val > 0 ? val : '—'}
                          </td>
                        );

                        return (
                          <tr key={r.storeId} className="hover:bg-slate-50">
                            <td className="py-2 px-2.5 text-center text-slate-400 border-r border-slate-200">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-3 font-sans border-r border-slate-200">
                              <div className="font-bold text-slate-900">
                                {stInfo?.code ? `${stInfo.code} - ` : ''}
                                {r.storeName}
                              </div>
                              {stInfo && (
                                <div className="text-[10px] text-slate-500">
                                  {stInfo.city}
                                  {stInfo.manager ? ` • Gerente: ${stInfo.manager}` : ''}
                                </div>
                              )}
                            </td>
                            {renderQty(d)}
                            {renderQty(t)}
                            {renderQty(cx)}
                            {renderQty(al)}
                            {renderQty(co, true)}
                            <td className="py-2 px-2 text-center font-black text-slate-900 border-r border-slate-200">
                              {Math.round(r.order?.totalPieces || 0)}
                            </td>
                            <td className="py-2 px-2.5 text-right font-semibold text-slate-700 border-r border-slate-200">
                              {formatNumberBR(r.order?.totalWeightKg || 0, 1)} kg
                            </td>
                            <td className="py-2 px-3 text-right font-black text-emerald-800">
                              {formatCurrencyBRL(r.order?.totalCostR$ || 0)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 font-mono font-black text-xs border-t-2 border-slate-300">
                        <td className="py-2.5 px-2.5 border-r border-slate-200" />
                        <td className="py-2.5 px-3 font-sans text-left text-slate-900 border-r border-slate-300">
                          TOTAIS DO PEDIDO AO FORNECEDOR
                        </td>
                        <td className="py-2.5 px-2 text-center bg-emerald-100 text-emerald-950 border-r border-emerald-200">
                          {totals.dianteiro}
                        </td>
                        <td className="py-2.5 px-2 text-center bg-emerald-100 text-emerald-950 border-r border-emerald-200">
                          {totals.traseiro}
                        </td>
                        <td className="py-2.5 px-2 text-center bg-emerald-100 text-emerald-950 border-r border-emerald-200">
                          {totals.coxao}
                        </td>
                        <td className="py-2.5 px-2 text-center bg-emerald-100 text-emerald-950 border-r border-emerald-200">
                          {totals.alcatrao}
                        </td>
                        <td className="py-2.5 px-2 text-center bg-emerald-100 text-emerald-950 border-r border-slate-300">
                          {totals.costela}
                        </td>
                        <td className="py-2.5 px-2 text-center text-slate-900 border-r border-slate-200">
                          {totals.totalPieces}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-slate-900 border-r border-slate-200">
                          {formatNumberBR(totals.totalWeightKg, 1)} kg
                        </td>
                        <td className="py-2.5 px-3 text-right bg-emerald-100 text-emerald-950">
                          {formatCurrencyBRL(totals.totalCostR$)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Condições Gerais & Observações Editáveis */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="text-[11px] font-black uppercase tracking-wider text-[#113829]">
                  3. Condições Gerais de Fornecimento, Recebimento e Observações
                </div>
                <ul className="text-[11px] text-slate-600 space-y-1 list-disc pl-4">
                  <li>
                    <strong>Documentação Fiscal & Sanitária:</strong> Obrigatória emissão de NF-e referenciando a
                    Ordem N° <strong>{effectiveOrder.orderNumber}</strong>, acompanhada de carimbo/laudo SIF vigente.
                  </li>
                  <li>
                    <strong>Transporte Refrigerado:</strong> Veículo frigorificado higienizado mantendo temperatura
                    controlada (
                    <input
                      type="text"
                      value={temperatureSpec}
                      onChange={(e) => setTemperatureSpec(e.target.value)}
                      className="inline-block w-64 px-1.5 py-0.5 rounded border border-slate-300 bg-white text-[11px] font-semibold text-slate-800 outline-none focus:border-emerald-500"
                    />
                    ).
                  </li>
                  <li>
                    <strong>Conferência de Pesagem:</strong> Faturamento definitivo baseado no peso líquido aferido
                    nas balanças de recepção das câmaras frias.
                  </li>
                  <li>
                    <strong>Separação por Filial:</strong> Peças devidamente identificadas conforme o romaneio oficial
                    acima.
                  </li>
                </ul>

                <div className="pt-2 border-t border-slate-200">
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Observações / Instruções Específicas ao Fornecedor (incluídas no PDF, Excel e Impressão)
                  </label>
                  <textarea
                    rows={2}
                    value={customNotes}
                    onChange={(e) => setCustomNotes(e.target.value)}
                    placeholder="Ex: Entregar até às 07h00 na doca refrigerada. Confirmar embarque com antecedência..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none resize-none"
                  />
                </div>
              </div>

              {/* Assinaturas Oficiais */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 pb-2 text-center text-xs">
                <div className="border-t border-slate-400 pt-2">
                  <div className="font-black text-slate-900">Diretoria de Compras</div>
                  <div className="text-[11px] text-slate-500">{effectiveOrder.buyer || 'Patrick Pessoa'}</div>
                </div>
                <div className="border-t border-slate-400 pt-2">
                  <div className="font-black text-slate-900">Aceite Comercial Frigorífico</div>
                  <div className="text-[11px] text-slate-500">{effectiveOrder.supplier}</div>
                </div>
                <div className="border-t border-slate-400 pt-2">
                  <div className="font-black text-slate-900">Recepção & Câmara Fria</div>
                  <div className="text-[11px] text-slate-500">Conferência de Descarga</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
