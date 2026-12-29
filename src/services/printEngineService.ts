import {
  OfficialSupplierOrderOptions,
  PurchaseBatch,
  SheetRowData,
  SlaughterhouseCutCategory,
  SlaughterhouseOrderRecord,
  Store,
  Supplier,
} from '../types/erp';
import { formatCurrencyBRL, formatNumberBR, calculateSheetTotals, calculateSheetFooterRealMetrics } from './calculationService';
import { SLAUGHTERHOUSE_CATEGORY_META, SLAUGHTERHOUSE_CATEGORY_ORDER } from './slaughterhouseOrderService';
import { StorageService } from './storageService';
import { ReportBrandingService } from './reportBrandingService';

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface PrintEngineOptions {
  documentTitle: string;
  landscape?: boolean;
  onBeforePrint?: () => void;
  onAfterPrint?: () => void;
}

/**
 * Motor de Impressão Profissional GIPP
 * Utiliza iframe isolado em alta resolução com estilização CSS nativa para impressão,
 * sem cortes de margem, sem distorção e com quebras de página controladas para A4.
 */
export class PrintEngineService {
  /**
   * Executa a impressão isolada via iframe seguro (sem race condition de onload)
   */
  public static printDocument(htmlContent: string, options: PrintEngineOptions): void {
    if (options.onBeforePrint) options.onBeforePrint();

    // Remove qualquer iframe de impressão anterior existente
    const oldIframe = document.getElementById('gipp-print-engine-iframe');
    if (oldIframe) {
      oldIframe.remove();
    }

    const iframe = document.createElement('iframe');
    iframe.id = 'gipp-print-engine-iframe';
    iframe.title = options.documentTitle || 'Documento de Impressão';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.zIndex = '-9999';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      window.print();
      if (options.onAfterPrint) options.onAfterPrint();
      return;
    }

    let hasTriggered = false;
    const triggerPrint = () => {
      if (hasTriggered) return;
      hasTriggered = true;
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch (e) {
          console.error('Erro ao acionar motor de impressão GIPP:', e);
          window.print();
        } finally {
          if (options.onAfterPrint) options.onAfterPrint();
          setTimeout(() => {
            if (iframe.parentNode) {
              iframe.remove();
            }
          }, 2500);
        }
      }, 250);
    };

    // Registra onload ANTES de escrever o HTML para evitar perda do evento em navegadores rápidos
    iframe.onload = triggerPrint;

    doc.open();
    doc.write(htmlContent);
    doc.close();

    // Garantia de disparo caso o navegador conclua o parsing sincronamente sem disparar onload
    setTimeout(triggerPrint, 600);
  }

  /**
   * Gera o layout oficial GIPP para Pedido de Compra Padrão
   */
  public static generatePurchaseOrderHtml(params: {
    supplierName: string;
    supplierDetails?: Supplier;
    orderNumber: string;
    todayStr: string;
    deliveryDateStr: string;
    arrobaPrice: number;
    pricePerKg: number;
    alcatraoCostKg?: number;
    costelaCostKg?: number;
    bandaCostKg?: number;
    carcassWeightPerBoiKg: number;
    notes: string;
    orderItems: {
      storeId: string;
      storeName: string;
      dianteiro: number;
      traseiro: number;
      coxao: number;
      alcatrao: number;
      pedidoAlcatraoReal?: number;
      costela: number;
      pedidoCostelaReal?: number;
      boi: number;
      venda: number;
      sugestao: number;
      pedido: number;
      estimatedWeightKg: number;
      estimatedTotalR$: number;
      bandaKg?: number;
      bandaPecas?: number;
      bandaVenda?: number;
      bandaSugestao?: number;
      bandaPedido?: number;
      costelaSuina?: number;
      pernil?: number;
    }[];
  }): string {
    const {
      supplierName,
      supplierDetails,
      orderNumber,
      todayStr,
      deliveryDateStr,
      arrobaPrice,
      pricePerKg,
      alcatraoCostKg = 29.00,
      costelaCostKg = 25.50,
      bandaCostKg = 26.00,
      carcassWeightPerBoiKg,
      notes,
      orderItems,
    } = params;

    // Bovino totals
    const totalBoisPedidos = orderItems.reduce((acc, i) => acc + i.pedido, 0);
    const totalDianteiro = orderItems.reduce((acc, i) => acc + i.dianteiro, 0);
    const totalTraseiro = orderItems.reduce((acc, i) => acc + i.traseiro, 0);
    const totalCoxao = orderItems.reduce((acc, i) => acc + i.coxao, 0);
    const totalAlcatrao = orderItems.reduce((acc, i) => acc + i.alcatrao, 0);
    const totalPedAlcatrao = orderItems.reduce((acc, i) => acc + (i.pedidoAlcatraoReal || 0), 0);
    const totalCostela = orderItems.reduce((acc, i) => acc + i.costela, 0);
    const totalPedCostela = orderItems.reduce((acc, i) => acc + (i.pedidoCostelaReal || 0), 0);
    const totalBoiEquivalente = orderItems.reduce((acc, i) => acc + i.boi, 0);
    const totalVenda = orderItems.reduce((acc, i) => acc + i.venda, 0);
    const totalSugestao = orderItems.reduce((acc, i) => acc + i.sugestao, 0);
    const totalWeightKg = orderItems.reduce((acc, i) => acc + i.estimatedWeightKg, 0);
    const totalCostR$ = orderItems.reduce((acc, i) => acc + i.estimatedTotalR$, 0);

    // Suíno totals
    const totalBandaPecas = orderItems.reduce((acc, i) => acc + (i.bandaPecas || 0), 0);
    const totalBandaVenda = orderItems.reduce((acc, i) => acc + (i.bandaVenda || 0), 0);
    const totalBandaSugestao = orderItems.reduce((acc, i) => acc + (i.bandaSugestao || 0), 0);
    const totalBandasPedidas = orderItems.reduce((acc, i) => acc + (i.bandaPedido || 0), 0);
    const totalCostelaSuina = orderItems.reduce((acc, i) => acc + (i.costelaSuina || 0), 0);
    const totalPernil = orderItems.reduce((acc, i) => acc + (i.pernil || 0), 0);

    const hashAuth = `GIPP-SEC-${Math.random().toString(36).substring(2, 9).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Pedido de Compra - ${orderNumber} - ${supplierName}</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 6mm 8mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      font-size: 8pt;
      line-height: 1.2;
      color: #0f172a;
      background: #ffffff;
      padding: 2mm;
    }
    .header-table {
      width: 100%;
      border-bottom: 2px solid #004b87;
      margin-bottom: 5px;
      padding-bottom: 4px;
    }
    .company-title {
      font-size: 14pt;
      font-weight: 900;
      color: #004b87;
      letter-spacing: -0.5px;
    }
    .badge {
      display: inline-block;
      padding: 2px 6px;
      font-size: 7pt;
      font-weight: bold;
      border-radius: 3px;
      text-transform: uppercase;
    }
    .badge-primary {
      background: #004b87;
      color: #ffffff;
    }
    .badge-amber {
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fcd34d;
    }
    .card-grid {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 4px;
      margin-bottom: 6px;
    }
    .card-box {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      padding: 4px 6px;
      border-radius: 4px;
    }
    .card-label {
      font-size: 6.5pt;
      text-transform: uppercase;
      color: #64748b;
      font-weight: bold;
      display: block;
    }
    .card-value {
      font-size: 9pt;
      font-weight: 800;
      color: #0f172a;
      font-family: "Courier New", Courier, monospace;
    }
    .card-value.highlight {
      color: #004b87;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 6px;
      font-size: 7.2pt;
    }
    .data-table th, .data-table td {
      border: 1px solid #cbd5e1;
      padding: 2.5px 3.5px;
      text-align: center;
    }
    .data-table th {
      background: #e2e8f0;
      color: #1e293b;
      font-weight: 800;
      font-size: 6.8pt;
      text-transform: uppercase;
    }
    .data-table th.bg-bovino {
      background: #dbeafe;
      color: #1e40af;
      border-bottom: 1.5px solid #1e40af;
    }
    .data-table th.bg-suino {
      background: #ccfbf1;
      color: #115e59;
      border-bottom: 1.5px solid #115e59;
    }
    .data-table th.bg-financeiro {
      background: #dcfce7;
      color: #166534;
      border-bottom: 1.5px solid #166534;
    }
    .data-table td.store-name {
      text-align: left;
      font-weight: 700;
      background: #f8fafc;
      white-space: nowrap;
    }
    .data-table tr.total-row {
      background: #f1f5f9;
      font-weight: 900;
      border-top: 2px solid #0f172a;
    }
    .data-table tr.total-row td {
      background: #e2e8f0;
      color: #0f172a;
    }
    .font-mono {
      font-family: "Courier New", Courier, monospace;
    }
    .footer-grid {
      display: grid;
      grid-template-columns: 2fr 1fr 1fr;
      gap: 6px;
      margin-top: 4px;
      page-break-inside: avoid;
    }
    .signatures-box {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 8px;
      margin-top: 8px;
      page-break-inside: avoid;
    }
    .sig-line {
      border-top: 1px dashed #64748b;
      padding-top: 3px;
      text-align: center;
      font-size: 6.5pt;
      color: #475569;
    }
    .sec-hash {
      font-family: monospace;
      font-size: 6pt;
      color: #94a3b8;
    }
  </style>
</head>
<body>
  <!-- Header Oficial Padronizado com Logo -->
  ${ReportBrandingService.getHtmlHeader({
    title: `PEDIDO DE COMPRA Nº ${orderNumber} • ${supplierName}`,
    subtitle: 'ERP Apuração do Boi v11.1 • Documento Oficial de Fornecimento • Matriz Operacional 16 Lojas',
    departmentTag: 'DIRETORIA DE COMPRAS & SUPRIMENTOS FRIGORÍFICOS',
    rightMetaHtml: `
      <div><strong>Pedido Nº:</strong> <span style="font-family:monospace;color:#b5e550;font-weight:900;">${orderNumber}</span></div>
      <div><strong>Emissão:</strong> ${todayStr} | <strong>Entrega:</strong> ${deliveryDateStr}</div>
      <div><strong>Sistema:</strong> GAPP - PATRICK PESSOA</div>
    `,
    themeColor: 'forest'
  })}

  <!-- Fornecedor & Condições -->
  <div class="card-grid" style="grid-template-columns: repeat(6, 1fr);">
    <div class="card-box" style="grid-column: span 2;">
      <span class="card-label">Frigorífico / Fornecedor</span>
      <span class="card-value highlight" style="font-size: 8.5pt;">${supplierName}</span>
      <div style="font-size: 6.5pt; color: #64748b; margin-top: 1px;">
        ${supplierDetails?.cnpj ? `CNPJ: ${supplierDetails.cnpj}` : ''} 
        ${supplierDetails?.sifNumber ? `• ${supplierDetails.sifNumber}` : ''}
        ${supplierDetails?.phone ? `• Tel: ${supplierDetails.phone}` : ''}
      </div>
    </div>
    <div class="card-box">
      <span class="card-label">Preço @ / Custo Boi</span>
      <span class="card-value highlight" style="color: #dc2626; font-weight: 900;">${formatCurrencyBRL(arrobaPrice)}</span>
      <div style="font-size: 6.5pt; color: #64748b;">${formatCurrencyBRL(pricePerKg)}/kg</div>
    </div>
    <div class="card-box">
      <span class="card-label">Custo Alcatrão / Costela</span>
      <span class="card-value highlight" style="color: #4338ca;">${formatCurrencyBRL(alcatraoCostKg)}/kg</span>
      <div style="font-size: 6.5pt; color: #64748b;">Costela: ${formatCurrencyBRL(costelaCostKg)}/kg</div>
    </div>
    <div class="card-box">
      <span class="card-label">Custo Banda Suína</span>
      <span class="card-value highlight" style="color: #0f766e;">${formatCurrencyBRL(bandaCostKg)}/kg</span>
      <div style="font-size: 6.5pt; color: #64748b;">36kg por banda</div>
    </div>
    <div class="card-box">
      <span class="card-label">Valor Total Previsto</span>
      <span class="card-value highlight" style="color: #166534;">${formatCurrencyBRL(totalCostR$)}</span>
      <div style="font-size: 6.5pt; color: #64748b;">${totalBoisPedidos} bois • ${totalBandasPedidas} bandas</div>
    </div>
  </div>

  <!-- Tabela Oficial de Distribuição das Lojas (com Pedido Alcatrão e Costela) -->
  <div style="margin-bottom: 6px; border: 1px solid #cbd5e1; border-radius: 4px; overflow: hidden;">
    <div style="background: #f1f5f9; padding: 4px 8px; font-weight: 800; font-size: 7.5pt; text-transform: uppercase; color: #1e293b; display: flex; justify-content: space-between; border-bottom: 1px solid #cbd5e1;">
      <span>AJUSTAR QUANTIDADES PEDIDAS POR FILIAL</span>
      <span style="color: #64748b;">${orderItems.length} LOJAS</span>
    </div>
    <table class="data-table" style="margin-bottom: 0;">
      <thead>
        <tr>
          <th style="width: 22%; text-align: left; padding: 4px 6px;">LOJA</th>
          <th style="width: 13%; background: #e0e7ff; color: #312e81; font-weight: 800;">BOI (PEDIDO)</th>
          <th style="width: 13%; background: #ede9fe; color: #4338ca; font-weight: 800;">PED. ALCATRÃO</th>
          <th style="width: 13%; background: #ede9fe; color: #4338ca; font-weight: 800;">PED. COSTELA</th>
          <th style="width: 13%; background: #ccfbf1; color: #115e59; font-weight: 800;">SUÍNO / BANDA</th>
          <th style="width: 13%; text-align: right; padding-right: 6px;">PESO ESTIMADO</th>
          <th style="width: 13%; text-align: right; padding-right: 6px; background: #dcfce7; color: #14532d;">VALOR ESTIMADO</th>
        </tr>
      </thead>
      <tbody class="font-mono">
        ${orderItems.map((item, idx) => `
          <tr style="background: ${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
            <td class="store-name" style="padding: 3.5px 6px; font-size: 7.8pt;">${item.storeName}</td>
            <td style="background: #eef2ff; font-weight: 900; color: #1e40af; font-size: 8.5pt;">${item.pedido}</td>
            <td style="background: #f5f3ff; font-weight: 900; color: #4338ca; font-size: 8.5pt;">${item.pedidoAlcatraoReal || 0}</td>
            <td style="background: #f5f3ff; font-weight: 900; color: #4338ca; font-size: 8.5pt;">${item.pedidoCostelaReal || 0}</td>
            <td style="background: #f0fdfa; font-weight: 900; color: #0f766e; font-size: 8.5pt;">${item.bandaPedido || 0}</td>
            <td style="text-align: right; padding-right: 6px; font-weight: 700; color: #334155;">${formatNumberBR(item.estimatedWeightKg, 0)} kg</td>
            <td style="text-align: right; padding-right: 6px; font-weight: 900; color: #15803d;">${formatCurrencyBRL(item.estimatedTotalR$)}</td>
          </tr>
        `).join('')}
      </tbody>
      <tfoot>
        <tr class="total-row font-mono">
          <td style="text-align: left; font-family: sans-serif; font-size: 8pt; font-weight: 900; padding: 4px 6px;">TOTAL GERAL (${orderItems.length} LOJAS)</td>
          <td style="background: #c7d2fe; color: #1e1b4b; font-size: 9pt; font-weight: 900;">${totalBoisPedidos}</td>
          <td style="background: #ddd6fe; color: #2e1065; font-size: 9pt; font-weight: 900;">${totalPedAlcatrao}</td>
          <td style="background: #ddd6fe; color: #2e1065; font-size: 9pt; font-weight: 900;">${totalPedCostela}</td>
          <td style="background: #99f6e4; color: #042f2e; font-size: 9pt; font-weight: 900;">${totalBandasPedidas}</td>
          <td style="text-align: right; padding-right: 6px; font-size: 8.5pt; font-weight: 900; color: #0f172a;">${formatNumberBR(totalWeightKg, 0)} kg</td>
          <td style="text-align: right; padding-right: 6px; font-size: 9pt; font-weight: 900; color: #14532d; background: #bbf7d0;">${formatCurrencyBRL(totalCostR$)}</td>
        </tr>
      </tfoot>
    </table>
  </div>

  <!-- Informações de Entrega e Assinaturas -->
  <div class="footer-grid">
    <div style="font-size: 6.8pt; color: #475569; background: #f8fafc; border: 1px solid #cbd5e1; padding: 4px 6px; border-radius: 4px;">
      <strong>Observações / Instruções de Transporte:</strong> ${notes || 'Entrega com caminhão frigorificado com termômetro calibrado (0°C a 4°C). Guia de Trânsito Animal (GTA) e Certificado SIF obrigatórios no descarregamento.'}
    </div>
    <div style="font-size: 6.8pt; color: #475569; background: #f8fafc; border: 1px solid #cbd5e1; padding: 4px 6px; border-radius: 4px;">
      <strong>Condições Comerciais:</strong> ${supplierDetails?.paymentTerms || '7 / 14 / 21 dias'} • <strong>Base Carcaça:</strong> ${carcassWeightPerBoiKg}kg
    </div>
    <div style="font-size: 6.5pt; color: #64748b; text-align: right; background: #f8fafc; border: 1px solid #cbd5e1; padding: 4px 6px; border-radius: 4px;">
      <div>Autenticação Digital GIPP:</div>
      <div class="sec-hash">${hashAuth}</div>
    </div>
  </div>

  <div class="signatures-box">
    <div class="sig-line">
      <strong>Direção de Compras / GAPP - PATRICK PESSOA</strong><br>
      Patrick Pessoa • Comprador Autorizado
    </div>
    <div class="sig-line">
      <strong>Conferência de Recebimento / Logística</strong><br>
      Encarregado de Câmara / Descarregamento
    </div>
    <div class="sig-line">
      <strong>Frigorífico Fornecedor / Motorista</strong><br>
      Nome Legível e RG / Assinatura
    </div>
  </div>

  ${ReportBrandingService.getHtmlFooter({
    documentCode: hashAuth,
    extraRightText: `Pedido Nº ${orderNumber} • Emitido em ${todayStr}`
  })}
</body>
</html>`;
  }

  /**
   * Gera o layout oficial GIPP para Apuração do Boi / Matriz da Planilha
   */
  public static generateSheetReportHtml(params: {
    rows: SheetRowData[];
    stores: Store[];
    yieldBasis: 'carcass' | 'piece';
    title?: string;
  }): string {
    const { rows, yieldBasis, title } = params;

    const totalPedDianteiro = rows.reduce((a, b) => a + (b.pedidoDianteiro || 0), 0);
    const totalPedTraseiro = rows.reduce((a, b) => a + (b.pedidoTraseiro || 0), 0);
    const totalPedCoxao = rows.reduce((a, b) => a + (b.pedidoCoxao || 0), 0);
    const totalPedAlcatrao = rows.reduce((a, b) => a + (b.pedidoAlcatrao || 0), 0);
    const totalPedAlcatraoReal = rows.reduce((a, b) => a + (b.pedidoAlcatraoReal || 0), 0);
    const totalPedCostelaGaucha = rows.reduce((a, b) => a + (b.pedidoCostelaGaucha || 0), 0);
    const totalPedCostelaReal = rows.reduce((a, b) => a + (b.pedidoCostelaReal || 0), 0);
    const totalVendaBoi = rows.reduce((a, b) => a + (b.venda || b.boiAVenda || 0), 0);
    const totalBoi = rows.reduce((a, b) => a + (b.boi || 0), 0);
    const totalSugestao = rows.reduce((a, b) => a + (b.sugestaoPedido || 0), 0);
    const totalBoisPedidos = rows.reduce((a, b) => a + (b.pedidoFinal || 0), 0);

    const totalSuinoBanda = rows.reduce((a, b) => a + (b.bandaPecas || 0), 0);
    const totalPernil = rows.reduce((a, b) => a + (b.pernilPecas || 0), 0);
    const totalCostelaSuina = rows.reduce((a, b) => a + (b.costelaSuinaPecas || 0), 0);
    const totalVendaSuino = rows.reduce((a, b) => a + (b.bandaVenda || b.vendaSuino || 0), 0);
    const totalPedidoSuino = rows.reduce((a, b) => a + (b.bandaPedido || b.pedidoSuino || 0), 0);

    const now = new Date();
    const emissionDateFormatted = now.toLocaleDateString('pt-BR', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
    const emissionTimeFormatted = now.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    const hashAuth = `GAPP-MATRIZ-${Date.now().toString(36).toUpperCase()}`;

    const totalPecas = totalPedDianteiro + totalPedTraseiro + totalPedCoxao + totalPedAlcatrao + totalPedCostelaGaucha;
    const estimatedBoiWeight = (totalBoisPedidos > 0 ? totalBoisPedidos : totalBoi) * 240;
    const estimatedBoiTotal = estimatedBoiWeight * 26.0;
    const estimatedSuinoTotal = totalPedidoSuino * 36 * 26.0;
    const estimatedTotal = estimatedBoiTotal + estimatedSuinoTotal;

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>${title || 'Relatório Gerencial de Apuração do Boi & Suíno'}</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 4mm 6mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 7.5pt;
      color: #0f172a;
      background: #ffffff;
      padding: 1.5mm;
    }
    .header-box {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #004b87;
      padding-bottom: 4px;
      margin-bottom: 6px;
    }
    .brand-section {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .brand-logo {
      width: 40px;
      height: 40px;
      object-fit: contain;
    }
    .title {
      font-size: 12pt;
      font-weight: 900;
      color: #004b87;
      letter-spacing: -0.3px;
    }
    .kpi-row {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 5px;
      margin-bottom: 6px;
    }
    .kpi-card {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      padding: 3.5px 5px;
    }
    .kpi-label {
      font-size: 6pt;
      font-weight: 700;
      color: #64748b;
      text-transform: uppercase;
    }
    .kpi-val {
      font-size: 9pt;
      font-weight: 900;
      font-family: monospace;
      color: #0f172a;
    }
    .table-data {
      width: 100%;
      border-collapse: collapse;
      font-size: 6.8pt;
      margin-bottom: 6px;
    }
    .table-data th, .table-data td {
      border: 1px solid #cbd5e1;
      padding: 2.5px 3px;
      text-align: center;
    }
    .table-data th {
      background: #004b87;
      color: #ffffff;
      font-weight: 800;
      text-transform: uppercase;
      font-size: 6.2pt;
    }
    .table-data th.group-head-pedido {
      background: #1e40af;
      color: #ffffff;
      font-size: 6.6pt;
    }
    .table-data th.group-head-apuracao {
      background: #4338ca;
      color: #ffffff;
      font-size: 6.6pt;
    }
    .table-data th.group-head-suino {
      background: #0f766e;
      color: #ffffff;
      font-size: 6.6pt;
    }
    .sub-head th {
      font-size: 6pt;
      font-weight: 800;
    }
    .total-row {
      background: #e2e8f0;
      font-weight: 900;
    }
    .total-row td {
      background: #e2e8f0;
      color: #0f172a;
      font-weight: 900;
      font-size: 6.8pt;
    }
    .signatures {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
      margin-top: 10px;
      padding-top: 8px;
      border-top: 1px solid #cbd5e1;
      text-align: center;
      font-size: 6.5pt;
      color: #475569;
    }
    .sig-line {
      border-top: 1px dashed #64748b;
      margin-top: 16px;
      padding-top: 2px;
    }
  </style>
</head>
<body>
  ${ReportBrandingService.getHtmlHeader({
    title: 'ERP APURAÇÃO DO BOI • RELATÓRIO DE PEDIDOS (BOVINO & SUÍNO)',
    subtitle: 'Demonstrativo Oficial com base na Planilha de Compras • 16 Filiais Consolidadas',
    departmentTag: 'RELATÓRIO GERENCIAL DE PEDIDOS DA MATRIZ',
    rightMetaHtml: `
      <div><strong>Data de Emissão:</strong> ${emissionDateFormatted} às ${emissionTimeFormatted}</div>
      <div><strong>Sistema:</strong> GAPP - PATRICK PESSOA (v11.1)</div>
      <div style="font-family: monospace; font-size: 6pt; color: #b5e550;">Autenticação: ${hashAuth}</div>
    `,
    themeColor: 'forest'
  })}

  <div class="kpi-row">
    <div class="kpi-card">
      <div class="kpi-label">Pedido do Boi</div>
      <div class="kpi-val" style="color: #1e40af;">${totalBoisPedidos} cab.</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Pedido de Suíno</div>
      <div class="kpi-val" style="color: #0f766e;">${totalPedidoSuino} band.</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Pedidos Cortes</div>
      <div class="kpi-val" style="color: #6b21a8;">${totalPedAlcatraoReal + totalPedCostelaReal} pç</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Venda Projetada</div>
      <div class="kpi-val" style="color: #b45309;">${totalVendaBoi} bois</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Valor Total Compra</div>
      <div class="kpi-val" style="color: #166534;">${formatCurrencyBRL(estimatedTotal)}</div>
    </div>
  </div>

  <table class="table-data">
    <thead>
      <tr>
        <th rowspan="2" style="text-align: left; width: 14%; background: #004b87;">FILIAL (16)</th>
        <th colspan="7" class="group-head-pedido">DADOS PARA GERAÇÃO DE PEDIDO (BOVINO)</th>
        <th colspan="4" class="group-head-apuracao">APURAÇÃO & PEDIDO DO BOI</th>
        <th colspan="5" class="group-head-suino">CÂMARA / BALCÃO & PEDIDO (SUÍNO)</th>
      </tr>
      <tr class="sub-head">
        <th style="background: #dbeafe; color: #1e3a8a;">DIANT</th>
        <th style="background: #dbeafe; color: #1e3a8a;">TRAS</th>
        <th style="background: #dbeafe; color: #1e3a8a;">COXAO</th>
        <th style="background: #dbeafe; color: #1e3a8a;">ALCAT</th>
        <th style="background: #ede9fe; color: #5b21b6;">PEDIDO DE<br/>ALCATRÃO</th>
        <th style="background: #dbeafe; color: #1e3a8a;">COST. G</th>
        <th style="background: #ede9fe; color: #5b21b6;">PEDIDO DE<br/>COSTELA G</th>
        <th style="background: #e0e7ff; color: #312e81;">BOI CALC</th>
        <th style="background: #fef3c7; color: #92400e;">VENDA</th>
        <th style="background: #ede9fe; color: #5b21b6;">SUJESTAO</th>
        <th style="background: #d1fae5; color: #065f46;">PEDIDO DO<br/>BOI</th>
        <th style="background: #ccfbf1; color: #0f766e;">SUÍNO</th>
        <th style="background: #ccfbf1; color: #0f766e;">PERNIL</th>
        <th style="background: #ccfbf1; color: #0f766e;">COSTELA<br/>SUÍNA</th>
        <th style="background: #fef3c7; color: #92400e;">VENDA DE<br/>SUÍNO</th>
        <th style="background: #99f6e4; color: #115e59;">PEDIDO DE<br/>SUÍNO</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map((r, i) => {
        const boiCalc = Math.round(r.boi !== undefined ? r.boi : ((r.pedidoDianteiro + r.pedidoTraseiro + r.pedidoCoxao + r.pedidoAlcatrao) / 2));
        const vendaVal = Math.round(r.venda || r.boiAVenda || 0);
        const sujestaoVal = Math.round(r.sugestaoPedido !== undefined ? r.sugestaoPedido : (vendaVal - boiCalc));
        const pedidoBoiVal = r.pedidoFinal !== undefined ? r.pedidoFinal : 0;

        const pedAlcatraoVal = r.pedidoAlcatraoReal || 0;
        const pedCostelaVal = r.pedidoCostelaReal || 0;
        const suinoBandaVal = r.bandaPecas || 0;
        const pernilVal = r.pernilPecas || 0;
        const costelaSuinaVal = r.costelaSuinaPecas || 0;
        const vendaSuinoVal = r.bandaVenda || r.vendaSuino || 0;
        const pedidoSuinoVal = r.bandaPedido || r.pedidoSuino || 0;

        return `
        <tr style="background: ${i % 2 === 0 ? '#ffffff' : '#f8fafc'};">
          <td style="text-align: left; font-weight: 700; color: #0f172a;">${r.storeName}</td>
          <td>${r.pedidoDianteiro}</td>
          <td>${r.pedidoTraseiro}</td>
          <td>${r.pedidoCoxao}</td>
          <td>${r.pedidoAlcatrao}</td>
          <td style="font-weight: bold; color: #5b21b6; background: #faf5ff;">${pedAlcatraoVal}</td>
          <td>${r.pedidoCostelaGaucha}</td>
          <td style="font-weight: bold; color: #5b21b6; background: #faf5ff;">${pedCostelaVal}</td>
          <td style="font-weight: bold; color: #1e3a8a; background: #eff6ff;">${boiCalc}</td>
          <td style="color: #b45309; font-weight: bold; background: #fffbeb;">${vendaVal}</td>
          <td style="font-weight: bold; color: ${sujestaoVal < 0 ? '#b91c1c' : '#047857'}; background: #faf5ff;">${sujestaoVal}</td>
          <td style="font-weight: 900; color: #065f46; background: #ecfdf5;">${pedidoBoiVal}</td>
          <td style="font-weight: bold; color: #0f766e; background: #f0fdfa;">${suinoBandaVal}</td>
          <td>${pernilVal}</td>
          <td>${costelaSuinaVal}</td>
          <td style="color: #b45309; font-weight: bold; background: #fffbeb;">${vendaSuinoVal}</td>
          <td style="font-weight: 900; color: #115e59; background: #ccfbf1;">${pedidoSuinoVal}</td>
        </tr>`;
      }).join('')}
    </tbody>
    <tfoot>
      <tr class="total-row">
        <td style="text-align: left;">TOTAL GERAL CONSOLIDADO</td>
        <td>${totalPedDianteiro}</td>
        <td>${totalPedTraseiro}</td>
        <td>${totalPedCoxao}</td>
        <td>${totalPedAlcatrao}</td>
        <td style="color: #5b21b6; background: #ede9fe; font-weight: 900;">${totalPedAlcatraoReal}</td>
        <td>${totalPedCostelaGaucha}</td>
        <td style="color: #5b21b6; background: #ede9fe; font-weight: 900;">${totalPedCostelaReal}</td>
        <td>${Math.round(totalBoi)}</td>
        <td style="color: #92400e;">${totalVendaBoi}</td>
        <td style="color: #047857;">${Math.round(totalSugestao)}</td>
        <td style="font-weight: 900; color: #065f46; background: #a7f3d0;">${totalBoisPedidos}</td>
        <td style="color: #0f766e; background: #ccfbf1; font-weight: 900;">${totalSuinoBanda}</td>
        <td>${totalPernil}</td>
        <td>${totalCostelaSuina}</td>
        <td style="color: #92400e;">${totalVendaSuino}</td>
        <td style="font-weight: 900; color: #115e59; background: #5eead4;">${totalPedidoSuino}</td>
      </tr>
    </tfoot>
  </table>

  <div class="signatures">
    <div>
      <div class="sig-line"><strong>Diretoria Operacional</strong><br>GAPP - PATRICK PESSOA</div>
    </div>
    <div>
      <div class="sig-line"><strong>Gerência de Carnes & Desossa</strong><br>Patrick Pessoa</div>
    </div>
    <div>
      <div class="sig-line"><strong>Controladoria & Matriz</strong><br>Auditoria Oficial</div>
    </div>
  </div>

  ${ReportBrandingService.getHtmlFooter({
    documentCode: hashAuth,
    extraRightText: `Emissão Oficial em ${new Date().toLocaleDateString('pt-BR')} • Página 1 de 1`
  })}
</body>
</html>`;
  }

  /**
   * Gera o layout completo da Planilha de Compras Oficial com todas as colunas e grupos
   * para visualização em alta fidelidade e impressão limpa A4 Paisagem (Landscape)
   */
  public static generateFullSpreadsheetPrintHtml(params: {
    rows: SheetRowData[];
    stores: Store[];
    title?: string;
    currentUser?: string;
  }): string {
    const { rows, stores, title = 'PLANILHA OFICIAL DE COMPRAS E APURAÇÃO DO BOI', currentUser = 'Patrick Pessoa (Direção de Carnes)' } = params;
    const totals = calculateSheetTotals(rows);
    const yieldParams = StorageService.getYieldParams();
    const footerMetrics = calculateSheetFooterRealMetrics(rows, totals, yieldParams);
    const desossaLabel = footerMetrics.basis === 'piece' ? 'Meia Carcaça' : 'Carcaça';
    const alcatraoCost = yieldParams.alcatraoCostKg || 29.00;
    const costelaCost = yieldParams.costelaCostKg || 25.50;
    const bandaCost = yieldParams.bandaCostKg || 26.00;
    const boiCost = yieldParams.costPerKg || 26.00;

    const now = new Date();
    const emissionDateFormatted = now.toLocaleDateString('pt-BR', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
    const emissionTimeFormatted = now.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    const hashAuth = `GAPP-SHEET-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>${title} - ${now.toLocaleDateString('pt-BR')}</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 5mm 6mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      font-size: 6.5pt;
      line-height: 1.15;
      color: #0f172a;
      background: #ffffff;
      padding: 2mm;
    }
    .header-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #047857;
      padding-bottom: 3px;
      margin-bottom: 4px;
    }
    .title-main {
      font-size: 11pt;
      font-weight: 900;
      color: #065f46;
      letter-spacing: -0.3px;
    }
    .sub-brand {
      font-size: 6.5pt;
      font-weight: 800;
      color: #b45309;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .meta-box {
      font-size: 6pt;
      color: #475569;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      padding: 3px 6px;
      text-align: right;
    }
    .matrix-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 6pt;
      margin-bottom: 4px;
      table-layout: auto;
    }
    .matrix-table th, .matrix-table td {
      border: 1px solid #cbd5e1;
      padding: 2px 2px;
      text-align: center;
      white-space: nowrap;
    }
    .matrix-table th {
      font-weight: 800;
      font-size: 5.8pt;
      text-transform: uppercase;
    }
    .matrix-table td.store-col {
      text-align: left;
      font-weight: 700;
      font-size: 6pt;
      padding-left: 4px;
      background: #f8fafc;
    }
    .group-pedido { background: #dbeafe; color: #1e40af; border-bottom: 1.5px solid #1e40af; }
    .group-camara { background: #fef3c7; color: #92400e; border-bottom: 1.5px solid #92400e; }
    .group-nobres { background: #d1fae5; color: #065f46; border-bottom: 1.5px solid #065f46; }
    .group-diant  { background: #f3e8ff; color: #6b21a8; border-bottom: 1.5px solid #6b21a8; }
    .group-tras   { background: #ffe4e6; color: #9f1239; border-bottom: 1.5px solid #9f1239; }
    .group-caixa  { background: #ffedd5; color: #9a3412; border-bottom: 1.5px solid #9a3412; }
    .group-suino  { background: #ccfbf1; color: #115e59; border-bottom: 1.5px solid #115e59; }

    .sub-th-pedido { background: #eff6ff; color: #1e3a8a; }
    .sub-th-camara { background: #fef08a; color: #713f12; font-weight: 800; }
    .sub-th-nobres { background: #ecfdf5; color: #064e3b; }
    .sub-th-diant  { background: #faf5ff; color: #581c87; }
    .sub-th-tras   { background: #fff1f2; color: #881337; }
    .sub-th-caixa  { background: #fff7ed; color: #9a3412; }
    .sub-th-suino  { background: #f0fdfa; color: #134e4a; }

    .cell-camara   { background: #fefce8 !important; color: #713f12; font-weight: 600; }
    .cell-caixa    { background: #fff7ed !important; color: #9a3412; font-weight: 600; }

    .badge-ok {
      display: inline-block;
      background: #dcfce7;
      color: #15803d;
      font-weight: 800;
      padding: 0.5px 3px;
      border-radius: 2px;
      border: 1px solid #86efac;
    }
    .badge-no {
      display: inline-block;
      background: #fee2e2;
      color: #b91c1c;
      font-weight: 800;
      padding: 0.5px 3px;
      border-radius: 2px;
      border: 1px solid #fca5a5;
    }
    .row-even { background: #ffffff; }
    .row-odd  { background: #f8fafc; }
    .row-ref  { background: #f1f5f9; font-weight: 700; color: #475569; font-size: 5.6pt; }
    .row-tot1 { background: #f8fafc; font-weight: 800; border-top: 1.5px solid #64748b; }
    .row-tot2 { background: #f1f5f9; font-weight: 800; color: #334155; }
    .row-grand {
      background: #d1fae5;
      color: #065f46;
      font-weight: 900;
      font-size: 7.5pt;
      border-top: 1.5px solid #059669;
    }
    .footer-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 4px;
      padding-top: 3px;
      border-top: 1px solid #cbd5e1;
      font-size: 5.5pt;
      color: #64748b;
    }
    .signatures {
      display: flex;
      justify-content: space-around;
      margin-top: 4px;
      font-size: 6pt;
      text-align: center;
    }
    .sig-col {
      width: 28%;
      border-top: 1px solid #94a3b8;
      padding-top: 2px;
    }
  </style>
</head>
<body>
  ${ReportBrandingService.getHtmlHeader({
    title: title,
    subtitle: 'Matriz Oficial Consolidada de 16 Filiais • v11.1 • Validação de Compra & Apuração',
    departmentTag: 'PLANILHA MATRIZ DE COMPRAS DA DIREÇÃO',
    rightMetaHtml: `
      <div><strong>Emissão:</strong> ${emissionDateFormatted} às ${emissionTimeFormatted}</div>
      <div><strong>Operador:</strong> ${currentUser}</div>
      <div style="font-family: monospace; font-size: 6pt; color: #b5e550;">Auth: ${hashAuth}</div>
    `,
    themeColor: 'forest'
  })}

  <table class="matrix-table">
    <thead>
      <!-- Tier 1: Group Headers -->
      <tr>
        <th rowspan="2" style="width: 110px; background: #e2e8f0; color: #1e293b;">FILIAL (16)</th>
        <th colspan="12" class="group-pedido">DADOS PARA A GERAÇÃO DE PEDIDO</th>
        <th colspan="5" class="group-camara">PEÇA INTEIRA CÂMARA</th>
        <th colspan="5" class="group-nobres">BALCÃO / CÂMARA / DESOSSA (NOBRES)</th>
        <th colspan="4" class="group-diant">BALCÃO DE DESOSSA (DIANTEIRO)</th>
        <th colspan="4" class="group-tras">BALCÃO DE DESOSSA (TRASEIRO)</th>
        <th colspan="5" class="group-caixa">CARNE EM CAIXA</th>
        <th colspan="6" class="group-suino">CÂMARA / BALCÃO E DESOSSA</th>
      </tr>
      <!-- Tier 2: Column Names -->
      <tr>
        <!-- Pedido -->
        <th class="sub-th-pedido">Diant</th>
        <th class="sub-th-pedido">Tras</th>
        <th class="sub-th-pedido">Coxão</th>
        <th class="sub-th-pedido">Alcat</th>
        <th class="sub-th-pedido" style="background:#e0e7ff; color:#312e81; font-weight:800;">Ped.Alc</th>
        <th class="sub-th-pedido">Cost.G</th>
        <th class="sub-th-pedido" style="background:#e0e7ff; color:#312e81; font-weight:800;">Ped.Cost</th>
        <th class="sub-th-pedido" style="background:#bfdbfe;">Boi</th>
        <th class="sub-th-pedido">Venda</th>
        <th class="sub-th-pedido">Sugest</th>
        <th class="sub-th-pedido" style="background:#c7d2fe; font-weight:900;">Pedido</th>
        <th class="sub-th-pedido">Trâns.</th>

        <!-- Peça Inteira Câmara -->
        <th class="sub-th-camara">Diant</th>
        <th class="sub-th-camara">Tras</th>
        <th class="sub-th-camara">Coxão</th>
        <th class="sub-th-camara">Alcat</th>
        <th class="sub-th-camara">Cost.G</th>

        <!-- Nobres -->
        <th class="sub-th-nobres">Alc.Pç</th>
        <th class="sub-th-nobres">CF.Pç</th>
        <th class="sub-th-nobres">Pic.Pç</th>
        <th class="sub-th-nobres">Mig.Pç</th>
        <th class="sub-th-nobres">Cost.C</th>

        <!-- Dianteiro -->
        <th class="sub-th-diant">Pal.Pç</th>
        <th class="sub-th-diant">Acém.Pç</th>
        <th class="sub-th-diant">Peito.Pç</th>
        <th class="sub-th-diant">Músc.Pç</th>

        <!-- Traseiro -->
        <th class="sub-th-tras">Chã.Pç</th>
        <th class="sub-th-tras">Pat.Pç</th>
        <th class="sub-th-tras">LagR.Pç</th>
        <th class="sub-th-tras">LagP.Pç</th>

        <!-- Carne em Caixa -->
        <th class="sub-th-caixa">Alc.Cx</th>
        <th class="sub-th-caixa">CF.Cx</th>
        <th class="sub-th-caixa">Acé.Cx</th>
        <th class="sub-th-caixa">Pal.Cx</th>
        <th class="sub-th-caixa">Pei.Cx</th>

        <!-- Suíno -->
        <th class="sub-th-suino">Banda.Pç</th>
        <th class="sub-th-suino">Venda</th>
        <th class="sub-th-suino">Sugest</th>
        <th class="sub-th-suino" style="background:#99f6e4;">Pedido</th>
        <th class="sub-th-suino">C.Suína</th>
        <th class="sub-th-suino">Pernil</th>
      </tr>
      <!-- Preço Referência -->
      <tr class="row-ref">
        <td class="store-col">PREÇO BASE R$</td>
        <td>26,00</td><td>26,00</td><td>26,00</td><td>29,00</td><td style="font-weight:bold;color:#312e81;">${alcatraoCost.toFixed(2).replace('.', ',')}</td><td>25,50</td><td style="font-weight:bold;color:#312e81;">${costelaCost.toFixed(2).replace('.', ',')}</td><td>-</td><td>-</td><td>-</td><td style="font-weight:bold;color:#1e3a8a;">${boiCost.toFixed(2).replace('.', ',')}</td><td>-</td>
        <td>26,00</td><td>26,00</td><td>26,00</td><td>29,00</td><td>25,50</td>
        <td>39,90</td><td>39,90</td><td>39,90</td><td>39,90</td><td>25,00</td>
        <td>26,00</td><td>26,00</td><td>25,00</td><td>26,00</td>
        <td>31,50</td><td>31,50</td><td>31,50</td><td>31,50</td>
        <td>39,90</td><td>39,90</td><td>26,00</td><td>26,00</td><td>25,00</td>
        <td>-</td><td>-</td><td>-</td><td style="font-weight:bold;color:#115e59;">${bandaCost.toFixed(2).replace('.', ',')}</td><td>35,00</td><td>9,00</td>
      </tr>
    </thead>
    <tbody>
      ${rows.map((r, i) => `
        <tr class="${i % 2 === 0 ? 'row-even' : 'row-odd'}">
          <td class="store-col">${r.storeName}</td>
          <!-- Pedido -->
          <td>${r.pedidoDianteiro || 0}</td>
          <td>${r.pedidoTraseiro || 0}</td>
          <td>${r.pedidoCoxao || 0}</td>
          <td>${r.pedidoAlcatrao || 0}</td>
          <td style="font-weight:bold; background:#e0e7ff; color:#312e81;">${r.pedidoAlcatraoReal || 0}</td>
          <td>${r.pedidoCostelaGaucha || 0}</td>
          <td style="font-weight:bold; background:#e0e7ff; color:#312e81;">${r.pedidoCostelaReal || 0}</td>
          <td style="font-weight:bold; color:#1e40af;">${r.boi || 0}</td>
          <td>${r.venda || r.boiAVenda || 0}</td>
          <td style="font-weight:bold; color:${(r.sugestaoPedido || 0) < 0 ? '#b91c1c' : '#047857'};">${(r.sugestaoPedido || 0) > 0 ? `+${r.sugestaoPedido}` : (r.sugestaoPedido || 0)}</td>
          <td style="font-weight:bold; background:#e0e7ff; color:#312e81;">${r.pedidoFinal || 0}</td>
          <td>${r.pTransito || 0}</td>

          <!-- Câmara (Fundo Amarelo Claro Suave) -->
          <td class="cell-camara">${r.camaraDianteiro || 0}</td>
          <td class="cell-camara">${r.camaraTraseiro || 0}</td>
          <td class="cell-camara">${r.camaraCoxao || 0}</td>
          <td class="cell-camara">${r.camaraAlcatrao || 0}</td>
          <td class="cell-camara">${r.camaraCostelaGaucha || 0}</td>

          <!-- Nobres -->
          <td>${r.alcatra || 0}</td>
          <td>${r.contraFile || 0}</td>
          <td>${r.picanha || 0}</td>
          <td>${r.fileMignon || 0}</td>
          <td>${r.costelaCong || 0}</td>

          <!-- Dianteiro -->
          <td>${r.paletaPecas || 0}</td>
          <td>${r.acemPecas || 0}</td>
          <td>${r.peitoPecas || 0}</td>
          <td>${r.musculoPecas || 0}</td>

          <!-- Traseiro -->
          <td>${r.chaPecas || 0}</td>
          <td>${r.patinhoPecas || 0}</td>
          <td>${r.lagartoRedondoPecas || 0}</td>
          <td>${r.lagartoPlanoPecas || 0}</td>

          <!-- Carne em Caixa -->
          <td class="cell-caixa">${r.alcatraCaixa || 0}</td>
          <td class="cell-caixa">${r.contraFileCaixa || 0}</td>
          <td class="cell-caixa">${r.acemCaixa || 0}</td>
          <td class="cell-caixa">${r.paletaCaixa || 0}</td>
          <td class="cell-caixa">${r.peitoCaixa || 0}</td>

          <!-- Suíno -->
          <td>${r.bandaPecas || 0}</td>
          <td>${r.bandaVenda || 0}</td>
          <td>${Math.round(r.bandaSugestao || 0)}</td>
          <td style="font-weight:bold; color:#115e59;">${r.bandaPedido || 0}</td>
          <td>${r.costelaSuinaPecas || 0}</td>
          <td>${r.pernilPecas || 0}</td>
        </tr>
      `).join('')}
    </tbody>
    <tfoot>
      <!-- Totais em Peças -->
      <tr class="row-tot1">
        <td class="store-col">TOTAL PEÇAS</td>
        <td>${totals.pedidoDianteiro}</td><td>${totals.pedidoTraseiro}</td><td>${totals.pedidoCoxao}</td><td>${totals.pedidoAlcatrao}</td><td style="color:#312e81; font-weight:900;">${totals.pedidoAlcatraoReal || 0}</td><td>${totals.pedidoCostelaGaucha}</td><td style="color:#312e81; font-weight:900;">${totals.pedidoCostelaReal || 0}</td>
        <td style="color:#1e40af;">${totals.boi}</td><td>${totals.venda}</td><td>${Math.round(totals.sugestaoPedido)}</td>
        <td style="color:#312e81; font-weight:900;">${totals.pedidoFinal}</td>
        <td>${totals.pTransito}</td>
        <td class="cell-camara" style="font-weight:bold;">${totals.camaraDianteiro}</td><td class="cell-camara" style="font-weight:bold;">${totals.camaraTraseiro}</td><td class="cell-camara" style="font-weight:bold;">${totals.camaraCoxao}</td><td class="cell-camara" style="font-weight:bold;">${totals.camaraAlcatrao}</td>
        <td class="cell-camara" style="font-weight:bold;">${totals.camaraCostelaGaucha}</td>
        <td>${totals.alcatra}</td><td>${totals.contraFile}</td><td>${totals.picanha}</td><td>${totals.fileMignon}</td><td>${totals.costelaCong}</td>
        <td>${totals.paletaPecas}</td><td>${totals.acemPecas}</td><td>${totals.peitoPecas}</td><td>${totals.musculoPecas}</td>
        <td>${totals.chaPecas}</td><td>${totals.patinhoPecas}</td><td>${totals.lagartoRedondoPecas}</td><td>${totals.lagartoPlanoPecas}</td>
        <td class="cell-caixa" style="font-weight:bold;">${totals.alcatraCaixa}</td><td class="cell-caixa" style="font-weight:bold;">${totals.contraFileCaixa}</td><td class="cell-caixa" style="font-weight:bold;">${totals.acemCaixa}</td><td class="cell-caixa" style="font-weight:bold;">${totals.paletaCaixa}</td><td class="cell-caixa" style="font-weight:bold;">${totals.peitoCaixa}</td>
        <td>${totals.bandaPecas}</td><td>${totals.bandaVenda}</td><td>${Math.round(totals.bandaSugestao)}</td>
        <td style="color:#115e59; font-weight:900;">${totals.bandaPedido}</td><td>${totals.costelaSuinaPecas}</td><td>${totals.pernilPecas}</td>
      </tr>
      <!-- Totais em KG (100% Real com base na Desossa informada) -->
      <tr class="row-tot2">
        <td class="store-col">TOTAL EM KG (${footerMetrics.effectiveDesossaWeight}kg)</td>
        <td>${footerMetrics.pedidoDianteiroKg.toLocaleString('pt-BR')}</td><td>${footerMetrics.pedidoTraseiroKg.toLocaleString('pt-BR')}</td><td>${footerMetrics.pedidoCoxaoKg.toLocaleString('pt-BR')}</td><td>${footerMetrics.pedidoAlcatraoKg.toLocaleString('pt-BR')}</td><td>${footerMetrics.pedidoAlcatraoRealKg.toLocaleString('pt-BR')}</td><td>${footerMetrics.pedidoCostelaGauchaKg.toLocaleString('pt-BR')}</td><td>${footerMetrics.pedidoCostelaRealKg.toLocaleString('pt-BR')}</td>
        <td style="color:#1e40af;">${footerMetrics.boiKg.toLocaleString('pt-BR')}</td><td>${footerMetrics.vendaKg.toLocaleString('pt-BR')}</td><td>${footerMetrics.sugestaoPedidoKg.toLocaleString('pt-BR')}</td>
        <td style="color:#312e81; font-weight:900;">${footerMetrics.pedidoFinalKg.toLocaleString('pt-BR')}</td>
        <td>${footerMetrics.pTransitoKg.toLocaleString('pt-BR')}</td>
        <td>${footerMetrics.camaraDianteiroKg.toLocaleString('pt-BR')}</td><td>${footerMetrics.camaraTraseiroKg.toLocaleString('pt-BR')}</td><td>${footerMetrics.camaraCoxaoKg.toLocaleString('pt-BR')}</td><td>${footerMetrics.camaraAlcatraoKg.toLocaleString('pt-BR')}</td><td>${footerMetrics.camaraCostelaGauchaKg.toLocaleString('pt-BR')}</td>
        <td>${Math.round(totals.alcatraKg).toLocaleString('pt-BR')}</td><td>${Math.round(totals.contraFileKg).toLocaleString('pt-BR')}</td><td>${Math.round(totals.picanhaKg).toLocaleString('pt-BR')}</td><td>${Math.round(totals.fileMignonKg).toLocaleString('pt-BR')}</td><td>${footerMetrics.costelaCongKg.toLocaleString('pt-BR')}</td>
        <td>${Math.round(totals.paletaKg).toLocaleString('pt-BR')}</td><td>${Math.round(totals.acemKg).toLocaleString('pt-BR')}</td><td>${Math.round(totals.peitoKg).toLocaleString('pt-BR')}</td><td>${Math.round(totals.musculoKg).toLocaleString('pt-BR')}</td>
        <td>${Math.round(totals.chaKg).toLocaleString('pt-BR')}</td><td>${Math.round(totals.patinhoKg).toLocaleString('pt-BR')}</td><td>${Math.round(totals.lagartoRedondoKg).toLocaleString('pt-BR')}</td><td>${Math.round(totals.lagartoPlanoKg).toLocaleString('pt-BR')}</td>
        <td class="cell-caixa">${Math.round(totals.alcatraCaixaKg).toLocaleString('pt-BR')}</td><td class="cell-caixa">${Math.round(totals.contraFileCaixaKg).toLocaleString('pt-BR')}</td><td class="cell-caixa">${Math.round(totals.acemCaixaKg).toLocaleString('pt-BR')}</td><td class="cell-caixa">${Math.round(totals.paletaCaixaKg).toLocaleString('pt-BR')}</td><td class="cell-caixa">${Math.round(totals.peitoCaixaKg).toLocaleString('pt-BR')}</td>
        <td>-</td><td>-</td><td>-</td><td style="color:#115e59; font-weight:900;">${footerMetrics.bandaPedidoKg.toLocaleString('pt-BR')}</td><td>-</td><td>-</td>
      </tr>
      <!-- Total Geral R$ -->
      <tr class="row-grand">
        <td class="store-col" style="background:#a7f3d0; color:#065f46; font-size:7pt;">TOTAL GERAL R$</td>
        <td colspan="41" style="text-align: right; padding-right: 8px;">
          Total Real do Pedido (${desossaLabel} ${footerMetrics.effectiveDesossaWeight}kg • ${footerMetrics.totalOrderKg.toLocaleString('pt-BR')} kg): <strong>${formatCurrencyBRL(footerMetrics.totalGeralR$)}</strong> (Consolidado ${rows.length} Lojas)
        </td>
      </tr>
    </tfoot>
  </table>

  <div class="signatures">
    <div class="sig-col">
      <strong>Diretoria Operacional & Matriz</strong><br>GAPP - PATRICK PESSOA
    </div>
    <div class="sig-col">
      <strong>Gerência de Carnes & Desossa</strong><br>Patrick Pessoa
    </div>
    <div class="sig-col">
      <strong>Controladoria & Compras</strong><br>Auditoria Oficial
    </div>
  </div>

  ${ReportBrandingService.getHtmlFooter({
    documentCode: hashAuth,
    extraRightText: `Emissão Oficial em ${new Date().toLocaleDateString('pt-BR')} • Documento Gerencial A4 Paisagem`
  })}
</body>
</html>`;
  }

  /**
   * Layout oficial A4 Paisagem para Impressão Direta do Pedido por Frigorífico
   */
  public static generateSlaughterhouseOrderHtml(order: SlaughterhouseOrderRecord): string {
    const sumCol = (fn: (r: typeof order.rows[number]) => number) =>
      order.rows.reduce((acc, r) => acc + fn(r), 0);

    const avgCostKg = order.totalWeightKg > 0 ? order.totalCostR$ / order.totalWeightKg : 0;
    const stdSummaryHtml = SLAUGHTERHOUSE_CATEGORY_ORDER.map(cat => {
      const st = order.standards[cat];
      return `<span style="display:inline-block; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:4px; padding:2px 6px; margin-right:6px;">
        <strong>${st.label}:</strong> ${st.standardWeightKg} kg/pç · ${formatCurrencyBRL(st.costPerKg)}/kg
      </span>`;
    }).join('');

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Pedido por Frigorífico #${order.orderNumber} - GAPP</title>
  <style>
    @page { size: A4 landscape; margin: 7mm 8mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; font-size: 7.2pt; color: #0f172a; background: #fff; }
    .meta-grid { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: 6px; margin-bottom: 8px; }
    .meta-card { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 8px; }
    .meta-label { font-size: 6pt; font-weight: 800; color: #64748b; text-transform: uppercase; margin-bottom: 2px; }
    .meta-val { font-size: 8.5pt; font-weight: 800; color: #0f172a; }
    .std-bar { margin-bottom: 8px; font-size: 6.8pt; color: #334155; }
    table { width: 100%; border-collapse: collapse; font-size: 6.4pt; margin-bottom: 10px; }
    th, td { border: 1px solid #cbd5e1; padding: 3px 3px; text-align: center; white-space: nowrap; }
    th { font-weight: 800; text-transform: uppercase; font-size: 5.9pt; }
    td.store { text-align: left; font-weight: 700; padding-left: 5px; background: #f8fafc; }
    td.ped { background: #ecfdf5; color: #065f46; font-weight: 800; }
    td.num { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    tfoot td { background: #f1f5f9; font-weight: 900; border-top: 2px solid #334155; }
    .signatures { display: flex; justify-content: space-around; margin-top: 16px; text-align: center; font-size: 6.8pt; }
    .sig { width: 28%; border-top: 1px solid #94a3b8; padding-top: 4px; }
  </style>
</head>
<body>
  ${ReportBrandingService.getHtmlHeader({
    title: `PEDIDO POR FRIGORÍFICO N° ${order.orderNumber}`,
    subtitle: `${order.supplier} • Entrega Prevista: ${order.deliveryDate} • Condição: ${order.paymentTerms || 'A combinar'}`,
    departmentTag: 'PEDIDO POR FRIGORÍFICO • ESTOQUE, VENDA & CORTES DESOSSA',
    rightMetaHtml: `
      <div><strong>Data Pedido:</strong> ${order.date}</div>
      <div><strong>Comprador:</strong> ${order.buyer || 'Patrick Pessoa'}</div>
      <div><strong>Status:</strong> ${order.status}</div>
    `,
    themeColor: 'forest'
  })}

  <div class="meta-grid">
    <div class="meta-card">
      <div class="meta-label">Frigorífico / Fornecedor</div>
      <div class="meta-val">${order.supplier}</div>
      <div style="font-size:6.4pt;color:#475569;margin-top:2px;">
        ${order.supplierDetails ? `${order.supplierDetails.sifNumber || ''} · CNPJ ${order.supplierDetails.cnpj || '-'} · ${order.supplierDetails.city}/${order.supplierDetails.state}` : 'Fornecedor cadastrado no ERP'}
      </div>
    </div>
    <div class="meta-card">
      <div class="meta-label">Total Peças Pedidas</div>
      <div class="meta-val">${order.totalPieces} peças</div>
      <div style="font-size:6.4pt;color:#475569;margin-top:2px;">Equiv. ${order.totalBois} carcaças</div>
    </div>
    <div class="meta-card">
      <div class="meta-label">Peso Total Estimado</div>
      <div class="meta-val">${formatNumberBR(Math.round(order.totalWeightKg), 0)} kg</div>
      <div style="font-size:6.4pt;color:#475569;margin-top:2px;">Custo médio ${formatCurrencyBRL(avgCostKg)}/kg</div>
    </div>
    <div class="meta-card" style="background:#ecfdf5;border-color:#6ee7b7;">
      <div class="meta-label" style="color:#065f46;">Valor Total do Pedido</div>
      <div class="meta-val" style="color:#065f46;font-size:10pt;">${formatCurrencyBRL(order.totalCostR$)}</div>
      <div style="font-size:6.4pt;color:#047857;margin-top:2px;">${order.paymentTerms || 'Condição padrão'}</div>
    </div>
  </div>

  <div class="std-bar">${stdSummaryHtml}</div>

  <table>
    <thead>
      <tr>
        <th rowspan="2" style="background:#e2e8f0;color:#0f172a;">Filial (16)</th>
        <th colspan="5" style="background:#fef3c7;color:#92400e;">Estoque Atual Planilha (Peças)</th>
        <th colspan="5" style="background:#e0f2fe;color:#075985;">Venda Informada (Peças)</th>
        <th colspan="5" style="background:#d1fae5;color:#065f46;">Pedido Frigorífico (Peças)</th>
        <th colspan="2" style="background:#113829;color:#ffffff;">Totais Filial</th>
      </tr>
      <tr>
        <th style="background:#fef9c3;">Diant</th>
        <th style="background:#fef9c3;">Tras</th>
        <th style="background:#fef9c3;">Coxão</th>
        <th style="background:#fef9c3;">Alcat</th>
        <th style="background:#fef9c3;">Cost</th>
        <th style="background:#f0f9ff;">V.Diant</th>
        <th style="background:#f0f9ff;">V.Tras</th>
        <th style="background:#f0f9ff;">V.Coxão</th>
        <th style="background:#f0f9ff;">V.Alcat</th>
        <th style="background:#f0f9ff;">V.Cost</th>
        <th style="background:#ecfdf5;color:#065f46;">Ped.Diant</th>
        <th style="background:#ecfdf5;color:#065f46;">Ped.Tras</th>
        <th style="background:#ecfdf5;color:#065f46;">Ped.Cox</th>
        <th style="background:#ecfdf5;color:#065f46;">Ped.Alc</th>
        <th style="background:#ecfdf5;color:#065f46;">Ped.Cost</th>
        <th style="background:#f8fafc;">Peso (kg)</th>
        <th style="background:#f8fafc;">Total (R$)</th>
      </tr>
    </thead>
    <tbody>
      ${order.rows.map(r => `
        <tr>
          <td class="store">${r.storeName}</td>
          <td class="num">${Math.round(r.stock.dianteiroPecas || 0)}</td>
          <td class="num">${Math.round(r.stock.traseiroPecas || 0)}</td>
          <td class="num">${Math.round(r.stock.coxaoPecas || 0)}</td>
          <td class="num">${Math.round(r.stock.alcatraoPecas || 0)}</td>
          <td class="num">${Math.round(r.stock.costelaPecas || 0)}</td>
          <td class="num" style="background:#f0f9ff;color:#075985;font-weight:700;">${Math.round(r.sales.dianteiroPecas || 0)}</td>
          <td class="num" style="background:#f0f9ff;color:#075985;font-weight:700;">${Math.round(r.sales.traseiroPecas || 0)}</td>
          <td class="num" style="background:#f0f9ff;color:#075985;font-weight:700;">${Math.round(r.sales.coxaoPecas || 0)}</td>
          <td class="num" style="background:#f0f9ff;color:#075985;font-weight:700;">${Math.round(r.sales.alcatraoPecas || 0)}</td>
          <td class="num" style="background:#f0f9ff;color:#075985;font-weight:700;">${Math.round(r.sales.costelaPecas || 0)}</td>
          <td class="num ped">${Math.round(r.order.pedidoDianteiro || 0)}</td>
          <td class="num ped">${Math.round(r.order.pedidoTraseiro || 0)}</td>
          <td class="num ped">${Math.round(r.order.pedidoCoxao || 0)}</td>
          <td class="num ped">${Math.round(r.order.pedidoAlcatrao || 0)}</td>
          <td class="num ped">${Math.round(r.order.pedidoCostela || 0)}</td>
          <td class="num">${formatNumberBR(Math.round(r.order.totalWeightKg || 0), 0)}</td>
          <td class="num" style="text-align:right;font-weight:700;">${formatCurrencyBRL(r.order.totalCostR$)}</td>
        </tr>
      `).join('')}
    </tbody>
    <tfoot>
      <tr>
        <td class="store">TOTAIS GERAIS</td>
        <td>${sumCol(r => Math.round(r.stock.dianteiroPecas || 0))}</td>
        <td>${sumCol(r => Math.round(r.stock.traseiroPecas || 0))}</td>
        <td>${sumCol(r => Math.round(r.stock.coxaoPecas || 0))}</td>
        <td>${sumCol(r => Math.round(r.stock.alcatraoPecas || 0))}</td>
        <td>${sumCol(r => Math.round(r.stock.costelaPecas || 0))}</td>
        <td style="background:#e0f2fe;color:#075985;">${sumCol(r => Math.round(r.sales.dianteiroPecas || 0))}</td>
        <td style="background:#e0f2fe;color:#075985;">${sumCol(r => Math.round(r.sales.traseiroPecas || 0))}</td>
        <td style="background:#e0f2fe;color:#075985;">${sumCol(r => Math.round(r.sales.coxaoPecas || 0))}</td>
        <td style="background:#e0f2fe;color:#075985;">${sumCol(r => Math.round(r.sales.alcatraoPecas || 0))}</td>
        <td style="background:#e0f2fe;color:#075985;">${sumCol(r => Math.round(r.sales.costelaPecas || 0))}</td>
        <td class="ped">${sumCol(r => Math.round(r.order.pedidoDianteiro || 0))}</td>
        <td class="ped">${sumCol(r => Math.round(r.order.pedidoTraseiro || 0))}</td>
        <td class="ped">${sumCol(r => Math.round(r.order.pedidoCoxao || 0))}</td>
        <td class="ped">${sumCol(r => Math.round(r.order.pedidoAlcatrao || 0))}</td>
        <td class="ped">${sumCol(r => Math.round(r.order.pedidoCostela || 0))}</td>
        <td>${formatNumberBR(Math.round(order.totalWeightKg), 0)} kg</td>
        <td style="text-align:right;background:#d1fae5;color:#065f46;">${formatCurrencyBRL(order.totalCostR$)}</td>
      </tr>
    </tfoot>
  </table>

  ${order.notes ? `<div style="margin-bottom:8px;padding:5px 8px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:4px;font-size:6.8pt;"><strong>Observações:</strong> ${order.notes}</div>` : ''}

  <div class="signatures">
    <div class="sig"><strong>Diretoria de Compras</strong><br>${order.buyer || 'Patrick Pessoa'}</div>
    <div class="sig"><strong>Frigorífico / Fornecedor</strong><br>${order.supplier}</div>
    <div class="sig"><strong>Recepção & Câmara Fria</strong><br>Conferência de Descarga</div>
  </div>

  ${ReportBrandingService.getHtmlFooter({
    documentCode: `PF-${order.orderNumber}`,
    extraRightText: `Pedido por Frigorífico • ${order.supplier}`
  })}
</body>
</html>`;
  }

  /**
   * Layout oficial A4 Retrato para Impressão Direta da ORDEM DE COMPRA / PEDIDO OFICIAL AO FORNECEDOR.
   * Exibe SOMENTE os campos de pedido (peças), sem estoque, sem venda e sem sugestão.
   */
  public static generateOfficialSupplierOrderHtml(
    order: SlaughterhouseOrderRecord,
    options: OfficialSupplierOrderOptions = {}
  ): string {
    const onlyStoresWithOrder = options.onlyStoresWithOrder !== false;
    const freightType = options.freightType || 'CIF (Entrega pelo Fornecedor)';
    const deliveryLocation = options.deliveryLocation || 'Câmaras Frias das Filiais conforme Romaneio';
    const temperatureSpec = options.temperatureSpec || '0°C a 4°C — Resfriado c/ Carimbo SIF';
    const notesText = (options.customNotes !== undefined ? options.customNotes : order.notes) || '';
    const storesList = options.stores || StorageService.getStores();

    const formatIsoBr = (iso?: string) => {
      if (!iso) return '—';
      const parts = iso.split('-');
      return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
    };

    const orderFieldByCat: Record<SlaughterhouseCutCategory, keyof SlaughterhouseOrderRecord['rows'][number]['order']> = {
      dianteiro: 'pedidoDianteiro',
      traseiro: 'pedidoTraseiro',
      coxao: 'pedidoCoxao',
      alcatrao: 'pedidoAlcatrao',
      costela: 'pedidoCostela',
    };

    const cutItems = SLAUGHTERHOUSE_CATEGORY_ORDER.map((cat) => {
      const st = order.standards[cat];
      const meta = SLAUGHTERHOUSE_CATEGORY_META[cat];
      const field = orderFieldByCat[cat];
      const qtyPieces = (order.rows || []).reduce((acc, r) => acc + Math.round(Number(r.order?.[field] || 0)), 0);
      const weightKg = qtyPieces * (st?.standardWeightKg || meta.defaultWeightKg);
      const subtotalR$ = weightKg * (st?.costPerKg || 0);
      return {
        code: meta.mesaCode,
        label: `${st?.label || meta.label} Bovino (${meta.desossaDescription})`,
        qtyPieces,
        stdKg: st?.standardWeightKg || meta.defaultWeightKg,
        weightKg,
        costPerKg: st?.costPerKg || 0,
        subtotalR$,
      };
    });
    const visibleCuts = cutItems.some((c) => c.qtyPieces > 0) ? cutItems.filter((c) => c.qtyPieces > 0) : cutItems;

    const filteredRows = onlyStoresWithOrder
      ? (order.rows || []).filter((r) => (r.order?.totalPieces || 0) > 0)
      : (order.rows || []);
    const finalRows = filteredRows.length > 0 ? filteredRows : (order.rows || []);

    const sumRow = (fn: (r: SlaughterhouseOrderRecord['rows'][number]) => number) =>
      finalRows.reduce((acc, r) => acc + fn(r), 0);

    const avgCostKg = order.totalWeightKg > 0 ? order.totalCostR$ / order.totalWeightKg : 0;
    const sup = order.supplierDetails;

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Ordem de Compra Oficial #${escapeHtml(order.orderNumber)} - GAPP</title>
  <style>
    @page { size: A4 portrait; margin: 8mm 9mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; font-size: 7.5pt; color: #0f172a; background: #fff; }
    .parties-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px; }
    .party-box { border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; background: #f8fafc; }
    .party-head { padding: 4px 8px; font-size: 6.5pt; font-weight: 800; letter-spacing: 0.4px; text-transform: uppercase; color: #fff; background: #0f172a; }
    .party-head.buyer { background: #113829; color: #b5e550; }
    .party-body { padding: 6px 8px; font-size: 6.9pt; line-height: 1.5; color: #334155; }
    .party-name { font-size: 8.2pt; font-weight: 800; color: #0f172a; margin-bottom: 2px; }
    .section-title { font-size: 7.5pt; font-weight: 900; color: #113829; text-transform: uppercase; letter-spacing: 0.3px; margin: 8px 0 4px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 6.9pt; margin-bottom: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 3.5px 4px; text-align: center; }
    th { font-weight: 800; text-transform: uppercase; font-size: 6.2pt; background: #113829; color: #fff; }
    th.sub-ped { background: #d1fae5; color: #065f46; }
    th.sub-dark { background: #e2e8f0; color: #0f172a; }
    td.left { text-align: left; }
    td.right { text-align: right; }
    td.store { text-align: left; font-weight: 700; background: #f8fafc; }
    td.ped { background: #ecfdf5; color: #065f46; font-weight: 800; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    td.ped-zero { color: #94a3b8; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    td.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    tfoot td { background: #e2e8f0; font-weight: 900; border-top: 2px solid #334155; }
    tfoot td.total-val { background: #d1fae5; color: #065f46; }
    .clauses-box { border: 1px solid #cbd5e1; border-radius: 6px; background: #f8fafc; padding: 7px 9px; margin-top: 8px; font-size: 6.7pt; color: #334155; line-height: 1.5; }
    .clauses-title { font-weight: 800; color: #113829; text-transform: uppercase; font-size: 6.8pt; margin-bottom: 3px; }
    .signatures { display: flex; justify-content: space-between; gap: 16px; margin-top: 22px; text-align: center; font-size: 6.8pt; }
    .sig { flex: 1; border-top: 1px solid #64748b; padding-top: 4px; color: #334155; }
  </style>
</head>
<body>
  ${ReportBrandingService.getHtmlHeader({
    title: `ORDEM DE COMPRA N° ${escapeHtml(order.orderNumber)}`,
    subtitle: `PEDIDO OFICIAL AO FORNECEDOR • Emissão: ${escapeHtml(formatIsoBr(order.date))} • Entrega Prevista: ${escapeHtml(formatIsoBr(order.deliveryDate))}`,
    departmentTag: 'DEPARTAMENTO DE COMPRAS • ORDEM OFICIAL DE FORNECIMENTO',
    rightMetaHtml: `
      <div><strong>Status:</strong> ${escapeHtml(order.status)}</div>
      <div><strong>Entrega:</strong> ${escapeHtml(formatIsoBr(order.deliveryDate))}</div>
      <div><strong>Total:</strong> ${escapeHtml(formatCurrencyBRL(order.totalCostR$))}</div>
    `,
    themeColor: 'forest',
  })}

  <div class="parties-grid">
    <div class="party-box">
      <div class="party-head">Fornecedor / Frigorífico (Contratado)</div>
      <div class="party-body">
        <div class="party-name">${escapeHtml(sup?.name || order.supplier)}</div>
        <div><strong>Fantasia:</strong> ${escapeHtml(sup?.tradeName || order.supplier)} &nbsp;•&nbsp; <strong>SIF:</strong> ${escapeHtml(sup?.sifNumber || 'Obrigatório')}</div>
        <div><strong>CNPJ:</strong> ${escapeHtml(sup?.cnpj || 'Conforme cadastro')} &nbsp;•&nbsp; <strong>IE:</strong> ${escapeHtml(sup?.stateRegistration || '—')}</div>
        <div><strong>Planta:</strong> ${escapeHtml(sup ? `${sup.city} / ${sup.state}` : 'Conforme cadastro')}</div>
        <div><strong>Contato:</strong> ${escapeHtml(sup?.contactName || 'Comercial')} &nbsp;•&nbsp; <strong>Tel:</strong> ${escapeHtml(sup?.phone || '—')}</div>
        ${sup?.email ? `<div><strong>E-mail:</strong> ${escapeHtml(sup.email)}</div>` : ''}
      </div>
    </div>
    <div class="party-box">
      <div class="party-head buyer">Comprador & Condições Comerciais (Contratante)</div>
      <div class="party-body">
        <div class="party-name">GAPP — Gestão Integral de Compra (Rede 16 Filiais)</div>
        <div><strong>Comprador:</strong> ${escapeHtml(order.buyer || 'Patrick Pessoa')} &nbsp;•&nbsp; <strong>Emissão:</strong> ${escapeHtml(formatIsoBr(order.date))}</div>
        <div><strong>Pagamento:</strong> ${escapeHtml(order.paymentTerms || '14 dias / Boleto')}${options.validityDate ? ` &nbsp;•&nbsp; <strong>Validade:</strong> ${escapeHtml(formatIsoBr(options.validityDate))}` : ''}</div>
        <div><strong>Frete:</strong> ${escapeHtml(freightType)}</div>
        <div><strong>Descarga:</strong> ${escapeHtml(deliveryLocation)}</div>
        <div><strong>Temperatura:</strong> ${escapeHtml(temperatureSpec)}</div>
      </div>
    </div>
  </div>

  <div class="section-title">1. Especificação Comercial dos Cortes Solicitados</div>
  <table>
    <thead>
      <tr>
        <th style="width:12%;">Cód.</th>
        <th class="left">Descrição Oficial do Corte Bovino</th>
        <th style="width:7%;">Unid.</th>
        <th style="width:9%;">Qtd. Pçs</th>
        <th style="width:12%;">Peso Padrão</th>
        <th style="width:13%;">Peso Total</th>
        <th style="width:12%;">Preço (R$/kg)</th>
        <th style="width:15%;">Subtotal (R$)</th>
      </tr>
    </thead>
    <tbody>
      ${visibleCuts.map((c) => `
        <tr>
          <td class="mono"><strong>${escapeHtml(c.code)}</strong></td>
          <td class="left">${escapeHtml(c.label)}</td>
          <td>PEÇA</td>
          <td class="ped">${escapeHtml(formatNumberBR(c.qtyPieces, 0))}</td>
          <td class="mono right">${escapeHtml(formatNumberBR(c.stdKg, 1))} kg</td>
          <td class="mono right">${escapeHtml(formatNumberBR(c.weightKg, 1))} kg</td>
          <td class="mono right">${escapeHtml(formatCurrencyBRL(c.costPerKg))}</td>
          <td class="mono right" style="font-weight:800;color:#065f46;">${escapeHtml(formatCurrencyBRL(c.subtotalR$))}</td>
        </tr>
      `).join('')}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="3" class="left">TOTAL GERAL DO PEDIDO (Equiv. ~${escapeHtml(order.totalBois)} carcaças · ${escapeHtml(formatCurrencyBRL(avgCostKg * 15))}/@)</td>
        <td class="mono" style="color:#065f46;">${escapeHtml(formatNumberBR(order.totalPieces, 0))}</td>
        <td>—</td>
        <td class="mono right">${escapeHtml(formatNumberBR(order.totalWeightKg, 1))} kg</td>
        <td class="mono right">${escapeHtml(formatCurrencyBRL(avgCostKg))}</td>
        <td class="mono right total-val">${escapeHtml(formatCurrencyBRL(order.totalCostR$))}</td>
      </tr>
    </tfoot>
  </table>

  <div class="section-title">2. Romaneio Oficial de Entrega por Filial — Campos de Pedido (Peças) • ${finalRows.length} Filial(is)</div>
  <table>
    <thead>
      <tr>
        <th rowspan="2" style="width:5%;">#</th>
        <th rowspan="2" class="left" style="width:27%;">Filial / Destino</th>
        <th colspan="5" style="background:#065f46;color:#ffffff;">Campos de Pedido (Peças)</th>
        <th colspan="3" style="background:#0f172a;color:#ffffff;">Resumo Filial</th>
      </tr>
      <tr>
        <th class="sub-ped">Diant</th>
        <th class="sub-ped">Tras</th>
        <th class="sub-ped">Coxão</th>
        <th class="sub-ped">Alcat</th>
        <th class="sub-ped">Cost</th>
        <th class="sub-dark">Total Pç</th>
        <th class="sub-dark">Peso (kg)</th>
        <th class="sub-dark">Valor (R$)</th>
      </tr>
    </thead>
    <tbody>
      ${finalRows.map((r, idx) => {
        const stInfo = storesList.find((s) => s.id === r.storeId);
        const label = stInfo?.code ? `${stInfo.code} - ${r.storeName}` : r.storeName;
        const d = Math.round(r.order?.pedidoDianteiro || 0);
        const t = Math.round(r.order?.pedidoTraseiro || 0);
        const cx = Math.round(r.order?.pedidoCoxao || 0);
        const al = Math.round(r.order?.pedidoAlcatrao || 0);
        const co = Math.round(r.order?.pedidoCostela || 0);
        return `
          <tr>
            <td class="mono">${idx + 1}</td>
            <td class="store">${escapeHtml(label)}</td>
            <td class="${d > 0 ? 'ped' : 'ped-zero'}">${d > 0 ? d : '—'}</td>
            <td class="${t > 0 ? 'ped' : 'ped-zero'}">${t > 0 ? t : '—'}</td>
            <td class="${cx > 0 ? 'ped' : 'ped-zero'}">${cx > 0 ? cx : '—'}</td>
            <td class="${al > 0 ? 'ped' : 'ped-zero'}">${al > 0 ? al : '—'}</td>
            <td class="${co > 0 ? 'ped' : 'ped-zero'}">${co > 0 ? co : '—'}</td>
            <td class="mono"><strong>${Math.round(r.order?.totalPieces || 0)}</strong></td>
            <td class="mono right">${escapeHtml(formatNumberBR(r.order?.totalWeightKg || 0, 1))}</td>
            <td class="mono right" style="font-weight:800;color:#065f46;">${escapeHtml(formatCurrencyBRL(r.order?.totalCostR$ || 0))}</td>
          </tr>
        `;
      }).join('')}
    </tbody>
    <tfoot>
      <tr>
        <td></td>
        <td class="left">TOTAIS DO PEDIDO</td>
        <td class="mono" style="color:#065f46;">${sumRow((r) => Math.round(r.order?.pedidoDianteiro || 0))}</td>
        <td class="mono" style="color:#065f46;">${sumRow((r) => Math.round(r.order?.pedidoTraseiro || 0))}</td>
        <td class="mono" style="color:#065f46;">${sumRow((r) => Math.round(r.order?.pedidoCoxao || 0))}</td>
        <td class="mono" style="color:#065f46;">${sumRow((r) => Math.round(r.order?.pedidoAlcatrao || 0))}</td>
        <td class="mono" style="color:#065f46;">${sumRow((r) => Math.round(r.order?.pedidoCostela || 0))}</td>
        <td class="mono">${sumRow((r) => Math.round(r.order?.totalPieces || 0))}</td>
        <td class="mono right">${escapeHtml(formatNumberBR(sumRow((r) => r.order?.totalWeightKg || 0), 1))} kg</td>
        <td class="mono right total-val">${escapeHtml(formatCurrencyBRL(sumRow((r) => r.order?.totalCostR$ || 0)))}</td>
      </tr>
    </tfoot>
  </table>

  <div class="clauses-box">
    <div class="clauses-title">3. Condições Gerais de Fornecimento, Recebimento e Observações</div>
    <div>• <strong>Documentação Fiscal & Sanitária:</strong> Obrigatória emissão de NF-e referenciando a Ordem N° <strong>${escapeHtml(order.orderNumber)}</strong>, acompanhada de carimbo/laudo SIF vigente.</div>
    <div>• <strong>Transporte Refrigerado:</strong> Veículo frigorificado higienizado mantendo temperatura controlada (${escapeHtml(temperatureSpec)}).</div>
    <div>• <strong>Conferência de Pesagem:</strong> Faturamento definitivo baseado no peso líquido aferido nas balanças de recepção das câmaras frias.</div>
    <div>• <strong>Separação por Filial:</strong> Peças devidamente identificadas conforme o romaneio oficial acima.</div>
    ${notesText ? `<div style="margin-top:4px;padding-top:4px;border-top:1px dashed #cbd5e1;"><strong>Observações do Comprador:</strong> ${escapeHtml(notesText)}</div>` : ''}
  </div>

  <div class="signatures">
    <div class="sig"><strong>Diretoria de Compras</strong><br>${escapeHtml(order.buyer || 'Patrick Pessoa')}</div>
    <div class="sig"><strong>Aceite Comercial Frigorífico</strong><br>${escapeHtml(order.supplier)}</div>
    <div class="sig"><strong>Recepção & Câmara Fria</strong><br>Conferência de Descarga</div>
  </div>

  ${ReportBrandingService.getHtmlFooter({
    documentCode: `OC-${escapeHtml(order.orderNumber)}`,
    extraRightText: `Ordem de Compra Oficial • ${escapeHtml(order.supplier)}`,
  })}
</body>
</html>`;
  }
}

