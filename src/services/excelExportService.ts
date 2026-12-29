import ExcelJS from 'exceljs';
import {
  SheetRowData,
  Store,
  PurchaseBatch,
  WasteRecord,
  SlaughterhouseOrderRecord,
  OfficialSupplierOrderOptions,
  SlaughterhouseCutCategory,
} from '../types/erp';
import { calculateSheetTotals, calculateSheetFooterRealMetrics, formatCurrencyBRL, formatNumberBR } from './calculationService';
import { StorageService } from './storageService';
import { ReportBrandingService } from './reportBrandingService';
import { SLAUGHTERHOUSE_CATEGORY_META, SLAUGHTERHOUSE_CATEGORY_ORDER } from './slaughterhouseOrderService';

interface ExportExcelOptions {
  sheetRows: SheetRowData[];
  stores?: Store[];
  batches?: PurchaseBatch[];
  wasteRecords?: WasteRecord[];
}

export const ExcelExportService = {
  async exportFullReportToXLSX({ sheetRows, stores = [], batches = [], wasteRecords = [] }: ExportExcelOptions): Promise<void> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'GAPP - PATRICK PESSOA';
    workbook.lastModifiedBy = 'Patrick Pessoa';
    workbook.created = new Date();
    workbook.modified = new Date();

    const totals = calculateSheetTotals(sheetRows);

    // ==========================================
    // ABA 1: PLANILHA MATRIZ v11.1 (COMPRA DO BOI)
    // ==========================================
    const ws1 = workbook.addWorksheet('Planilha Matriz v11.1', {
      views: [{ state: 'frozen', xSplit: 1, ySplit: 5 }],
      properties: { tabColor: { argb: 'FF005A9E' } }
    });

    // Title rows
    ws1.mergeCells('A1:BK1');
    const titleCell = ws1.getCell('A1');
    titleCell.value = 'GAPP - PATRICK PESSOA • PLANILHA DE COMPRA DE BOI DA DIREÇÃO DA EMPRESA v11.1';
    titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF004B87' }
    };
    titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws1.getRow(1).height = 32;

    // Subtitle row
    ws1.mergeCells('A2:BK2');
    const subTitleCell = ws1.getCell('A2');
    subTitleCell.value = `Responsável: Patrick Pessoa • Gestão Integrada de 16 Filiais • Gerado em: ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR')} • Matriz Geral`;
    subTitleCell.font = { name: 'Arial', size: 10, italic: true, color: { argb: 'FF334155' } };
    subTitleCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE2E8F0' }
    };
    subTitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws1.getRow(2).height = 20;

    // Header Groups (Row 3)
    ws1.getRow(3).height = 24;
    ws1.mergeCells('A3:A4');
    ws1.getCell('A3').value = 'FILIAL / LOJA';
    ws1.getCell('A3').alignment = { horizontal: 'center', vertical: 'middle' };
    ws1.getCell('A3').font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    ws1.getCell('A3').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };

    // Group 1: DADOS PARA A GERAÇÃO DE PEDIDO (B3:M3 - 12 colunas)
    ws1.mergeCells('B3:M3');
    const g1 = ws1.getCell('B3');
    g1.value = 'DADOS PARA A GERAÇÃO DE PEDIDO';
    g1.alignment = { horizontal: 'center', vertical: 'middle' };
    g1.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    g1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } }; // Blue

    // Group 2: PEÇA INTEIRA CÂMARA (N3:S3)
    ws1.mergeCells('N3:S3');
    const g2 = ws1.getCell('N3');
    g2.value = 'PEÇA INTEIRA CÂMARA';
    g2.alignment = { horizontal: 'center', vertical: 'middle' };
    g2.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    g2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB45309' } }; // Amber

    // Group 3: BALCÃO / CÂMARA / DESOSSA (T3:AC3 - 10 colunas)
    ws1.mergeCells('T3:AC3');
    const g3 = ws1.getCell('T3');
    g3.value = 'BALCÃO / CÂMARA / DESOSSA';
    g3.alignment = { horizontal: 'center', vertical: 'middle' };
    g3.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    g3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047857' } }; // Emerald

    // Group 4: BALCÃO E DESOSSA - DIANTEIRO (AD3:AL3 - 9 colunas)
    ws1.mergeCells('AD3:AL3');
    const g4 = ws1.getCell('AD3');
    g4.value = 'BALCÃO E DESOSSA (DIANTEIRO)';
    g4.alignment = { horizontal: 'center', vertical: 'middle' };
    g4.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    g4.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6D28D9' } }; // Purple

    // Group 5: BALCÃO E DESOSSA - COXÃO (AM3:AU3 - 9 colunas)
    ws1.mergeCells('AM3:AU3');
    const g5 = ws1.getCell('AM3');
    g5.value = 'BALCÃO E DESOSSA (COXÃO)';
    g5.alignment = { horizontal: 'center', vertical: 'middle' };
    g5.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    g5.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBE123C' } }; // Rose

    // Group 6: CARNE EM CAIXA (AV3:BE3 - 10 colunas)
    ws1.mergeCells('AV3:BE3');
    const gCaixa = ws1.getCell('AV3');
    gCaixa.value = 'CARNE EM CAIXA (23KG / 25KG)';
    gCaixa.alignment = { horizontal: 'center', vertical: 'middle' };
    gCaixa.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    gCaixa.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC2410C' } }; // Orange

    // Group 7: CÂMARA / BALCÃO E DESOSSA - SUÍNO (BF3:BK3 - 6 colunas)
    ws1.mergeCells('BF3:BK3');
    const g6 = ws1.getCell('BF3');
    g6.value = 'CÂMARA / BALCÃO E DESOSSA (SUÍNO)';
    g6.alignment = { horizontal: 'center', vertical: 'middle' };
    g6.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    g6.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } }; // Teal

    // Columns row (Row 4)
    ws1.getRow(4).height = 22;
    const colNames = [
      'Filial',
      // Pedido
      'Ped. Dianteiro', 'Ped. Traseiro', 'Ped. Coxão', 'Alcatrão Estoque', 'PEDIDO ALCATRÃO', 'Costela G. Estoque', 'PEDIDO COSTELA', 'Boi Calc. (D+T+C+A)/2', 'Venda', 'Sugestão', 'Pedido (Qtd)', 'P. Trânsito',
      // Câmara
      'Câm. Dianteiro', 'Câm. Traseiro', 'Câm. Coxão', 'Câm. Alcatrão', 'Soma Traseiro', 'Câm. Costela G.',
      // Balcão / Câmara / Desossa
      'Tot. Alcatrão', 'Alcatra (Kg)', 'Alcatra (Pç)', 'Contra Filé (Kg)', 'Contra Filé (Pç)', 'Picanha (Kg)', 'Picanha (Pç)', 'Filé Mignon (Kg)', 'Filé Mignon (Pç)', 'Cost. Cong.',
      // Dianteiro
      'Tot. Dianteiro', 'Paleta (Kg)', 'Paleta (Pç)', 'Acém (Kg)', 'Acém (Pç)', 'Peito (Kg)', 'Peito (Pç)', 'Músculo (Kg)', 'Músculo (Pç)',
      // Coxão
      'Tot. Coxão', 'Chã (Kg)', 'Chã (Pç)', 'Patinho (Kg)', 'Patinho (Pç)', 'Lag. Red. (Kg)', 'Lag. Red. (Pç)', 'Lag. Plano (Kg)', 'Lag. Plano (Pç)',
      // Carne em Caixa (23kg / 25kg)
      'Alcatra Cx', 'Alcatra Cx (Kg)', 'Contra Filé Cx', 'Contra Filé Cx (Kg)', 'Acém Cx', 'Acém Cx (Kg)', 'Paleta Cx', 'Paleta Cx (Kg)', 'Peito Cx', 'Peito Cx (Kg)',
      // Suíno (Câmara / Balcão e Desossa)
      'Banda (Pç)', 'Venda (Banda)', 'Sugestão (Banda)', 'Pedido (Banda)', 'Costela Suína', 'Pernil'
    ];

    colNames.forEach((name, i) => {
      const colIdx = i + 1;
      const cell = ws1.getCell(4, colIdx);
      cell.value = name;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF1E293B' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'medium', color: { argb: 'FF64748B' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
      };
    });

    // Reference Price Row (Row 5)
    ws1.getRow(5).height = 18;
    const refPrices = [
      'Preço Base (R$/kg)',
      26.00, 26.00, 26.00, 29.00, 29.00, 25.50, 25.50, '', '', '', 26.00, '',
      26.00, 26.00, 26.00, 29.00, 26.00, 25.50,
      '', 39.90, '', 39.90, '', 39.90, '', 39.90, '', 25.00,
      26.00, 26.00, '', 26.00, '', 25.00, '', 26.00, '',
      31.50, 31.50, '', 31.50, '', 31.50, '', 35.00, '',
      '', 39.90, '', 39.90, '', 26.00, '', 26.00, '', 25.00,
      '', '', '', 26.00, 35.00, 9.00
    ];

    refPrices.forEach((val, i) => {
      const cell = ws1.getCell(5, i + 1);
      cell.value = val;
      cell.alignment = { horizontal: typeof val === 'number' ? 'right' : 'center', vertical: 'middle' };
      cell.font = { name: 'Arial', size: 9, italic: true, bold: i === 0, color: { argb: 'FF92400E' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } }; // Soft yellow
      if (typeof val === 'number') {
        cell.numFmt = '"R$ "#,##0.00';
      }
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFF59E0B' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };
    });

    // Store Data Rows (Rows 6 to 6 + sheetRows.length - 1)
    const startDataRow = 6;
    sheetRows.forEach((row, rowIdx) => {
      const currentRowNum = startDataRow + rowIdx;
      ws1.getRow(currentRowNum).height = 20;
      const isEven = rowIdx % 2 === 0;
      const bgHex = isEven ? 'FFFFFFFF' : 'FFF8FAFC';

      const rowValues = [
        row.storeName,
        // Pedido
        row.pedidoDianteiro, row.pedidoTraseiro, row.pedidoCoxao, row.pedidoAlcatrao, row.pedidoAlcatraoReal || 0, row.pedidoCostelaGaucha, row.pedidoCostelaReal || 0, row.boi, row.venda ?? row.boiAVenda, row.sugestaoPedido, row.pedidoFinal, row.pTransito,
        // Câmara
        row.camaraDianteiro, row.camaraTraseiro, row.camaraCoxao, row.camaraAlcatrao, row.somaDoTraseiro, row.camaraCostelaGaucha,
        // Balcão / Câmara / Desossa
        row.totalAlcatrao, row.alcatraKg, row.alcatra || row.alcatraPecas, row.contraFileKg, row.contraFile || row.contraFilePecas, row.picanhaKg, row.picanha || row.picanhaPecas, row.fileMignonKg, row.fileMignon || row.fileMignonPecas, row.costelaCong,
        // Dianteiro
        row.totalDianteiro, row.paletaKg, row.paletaPecas, row.acemKg, row.acemPecas, row.peitoKg, row.peitoPecas, row.musculoKg, row.musculoPecas,
        // Coxão
        row.totalCoxao, row.chaKg, row.chaPecas, row.patinhoKg, row.patinhoPecas, row.lagartoRedondoKg, row.lagartoRedondoPecas, row.lagartoPlanoKg, row.lagartoPlanoPecas,
        // Carne em Caixa (23kg / 25kg)
        row.alcatraCaixa || 0, row.alcatraCaixaKg ?? Math.round((row.alcatraCaixa || 0) * 23),
        row.contraFileCaixa || 0, row.contraFileCaixaKg ?? Math.round((row.contraFileCaixa || 0) * 23),
        row.acemCaixa || 0, row.acemCaixaKg ?? Math.round((row.acemCaixa || 0) * 25),
        row.paletaCaixa || 0, row.paletaCaixaKg ?? Math.round((row.paletaCaixa || 0) * 25),
        row.peitoCaixa || 0, row.peitoCaixaKg ?? Math.round((row.peitoCaixa || 0) * 25),
        // Suíno (Câmara / Balcão e Desossa)
        row.bandaPecas, row.bandaVenda ?? row.vendaSuino ?? 0, row.bandaSugestao ?? 0, row.bandaPedido ?? row.pedidoSuino ?? 0, row.costelaSuinaPecas, row.pernilPecas
      ];

      rowValues.forEach((val, colIdx) => {
        const cell = ws1.getCell(currentRowNum, colIdx + 1);
        cell.value = val;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        };

        if (colIdx === 0) {
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
          cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF1E293B' } };
        } else {
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
          cell.font = { name: 'Arial', size: 9, color: { argb: 'FF334155' } };
          if (typeof val === 'number') {
            cell.numFmt = Number.isInteger(val) ? '#,##0' : '#,##0.0';
          }
        }

        // PEDIDO ALCATRÃO (colIdx === 5) & PEDIDO COSTELA (colIdx === 7)
        if ((colIdx === 5 || colIdx === 7) && typeof val === 'number') {
          cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF3730A3' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2FF' } };
        }

        // Boi Calculado (colIdx === 8)
        if (colIdx === 8 && typeof val === 'number') {
          cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF1D4ED8' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
        }

        // Sugestão pedido highlight (colIdx === 10)
        if (colIdx === 10 && typeof val === 'number') {
          if (val < 0) {
            cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFDC2626' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          } else {
            cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF16A34A' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
          }
        }

        // Pedido Final (colIdx === 11)
        if (colIdx === 11 && typeof val === 'number') {
          cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF4338CA' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E7FF' } };
        }
      });
    });

    const endDataRow = startDataRow + sheetRows.length - 1;

    // Totals Row 1: TOTAL PEÇA (Formula row)
    const totalsRowPeça = endDataRow + 1;
    ws1.getRow(totalsRowPeça).height = 22;
    const totalLabelCell = ws1.getCell(totalsRowPeça, 1);
    totalLabelCell.value = 'Total Peça >>>';
    totalLabelCell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFB45309' } };
    totalLabelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    totalLabelCell.alignment = { horizontal: 'left', vertical: 'middle' };

    for (let c = 2; c <= colNames.length; c++) {
      const colLetter = ws1.getColumn(c).letter;
      const cell = ws1.getCell(totalsRowPeça, c);
      cell.value = { formula: `SUM(${colLetter}${startDataRow}:${colLetter}${endDataRow})` };
      cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFB45309' } };
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      cell.numFmt = '#,##0';
      cell.border = {
        top: { style: 'medium', color: { argb: 'FFB45309' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };
    }

    // Totals Row 2: TOTAL GERAL FINANCEIRO R$ (100% Real com base na Desossa informada)
    const activeYieldParams = StorageService.getYieldParams();
    const footerMetrics = calculateSheetFooterRealMetrics(sheetRows, totals, activeYieldParams);
    const desossaLabel = footerMetrics.basis === 'piece' ? 'Meia Carcaça' : 'Carcaça';
    const totalGeralRow = totalsRowPeça + 1;
    ws1.getRow(totalGeralRow).height = 26;
    ws1.mergeCells(`A${totalGeralRow}:F${totalGeralRow}`);
    const tgCell = ws1.getCell(`A${totalGeralRow}`);
    tgCell.value = `TOTAL GERAL COMPRA: ${formatCurrencyBRL(footerMetrics.totalGeralR$)} (${footerMetrics.totalOrderKg.toLocaleString('pt-BR')} kg)`;
    tgCell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    tgCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } }; // Dark Emerald
    tgCell.alignment = { horizontal: 'left', vertical: 'middle' };

    ws1.mergeCells(`G${totalGeralRow}:BK${totalGeralRow}`);
    const tgNote = ws1.getCell(`G${totalGeralRow}`);
    tgNote.value = `Cálculo Real Oficial Matriz v11.1 • ${sheetRows.length} Filiais • Desossa: ${desossaLabel} ${footerMetrics.effectiveDesossaWeight}kg • Custo Base: ${formatCurrencyBRL(footerMetrics.boiCostKg)}/kg (@ ${formatCurrencyBRL(footerMetrics.boiCostKg * 15)})`;
    tgNote.font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FFFFFFFF' } };
    tgNote.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047857' } };
    tgNote.alignment = { horizontal: 'left', vertical: 'middle' };

    // Column widths
    ws1.getColumn(1).width = 28; // Filial
    for (let c = 2; c <= colNames.length; c++) {
      ws1.getColumn(c).width = 13;
    }

    // ==========================================
    // ABA 2: RENDIMENTO E DESOSSA
    // ==========================================
    const ws2 = workbook.addWorksheet('Rendimento e Desossa', {
      properties: { tabColor: { argb: 'FFD97706' } }
    });

    ws2.mergeCells('A1:G1');
    const yTitle = ws2.getCell('A1');
    yTitle.value = 'ANÁLISE TÉCNICA DE RENDIMENTO E DESOSSA ZOOTÉCNICA (QUARTO BOVINO)';
    yTitle.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    yTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF92400E' } };
    yTitle.alignment = { horizontal: 'center', vertical: 'middle' };
    ws2.getRow(1).height = 28;

    const yieldHeaders = ['Corte / Subproduto', 'Classificação', '% Rendimento Médio', 'Peso Médio Estimado (kg)', 'Preço Custo Limpo (R$/kg)', 'Preço Venda Sugerido (R$/kg)', 'Margem Bruta Projetada'];
    ws2.getRow(3).height = 22;
    yieldHeaders.forEach((h, i) => {
      const cell = ws2.getCell(3, i + 1);
      cell.value = h;
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF78350F' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    const yieldData = [
      ['Dianteiro com Osso', 'Quarto Dianteiro', 0.280, 70.0, 26.00, 31.90, 0.185],
      ['Traseiro Serrote', 'Quarto Traseiro', 0.480, 120.0, 26.00, 38.50, 0.325],
      ['Ponta de Agulha / Costela', 'Costela Gaúcha', 0.140, 35.0, 25.50, 34.90, 0.269],
      ['Picanha / Alcatra Especial', 'Cortes Nobres', 0.085, 21.2, 39.90, 59.90, 0.334],
      ['Contra Filé / Filé Mignon', 'Cortes Nobres', 0.065, 16.3, 39.90, 62.90, 0.366],
      ['Coxão Mole (Chã) / Patinho', 'Cortes de Primeira', 0.155, 38.8, 31.50, 44.90, 0.298],
      ['Acém / Paleta / Peito', 'Cortes de Segunda', 0.180, 45.0, 26.00, 34.90, 0.255],
      ['Sebo e Aparas de Cobertura', 'Subproduto Graxaria', 0.045, 11.2, 3.50, 4.20, 0.167],
      ['Ossos de Descarte', 'Subproduto Graxaria', 0.125, 31.2, 0.80, 1.20, 0.333]
    ];

    yieldData.forEach((item, idx) => {
      const r = 4 + idx;
      ws2.getRow(r).height = 19;
      item.forEach((v, c) => {
        const cell = ws2.getCell(r, c + 1);
        cell.value = v;
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        };
        if (c === 0 || c === 1) {
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
        } else if (c === 2 || c === 6) {
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
          cell.numFmt = '0.0%';
        } else if (c === 3) {
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
          cell.numFmt = '#,##0.0 "kg"';
        } else {
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
          cell.numFmt = '"R$ "#,##0.00';
        }
      });
    });

    ws2.getColumn(1).width = 30;
    ws2.getColumn(2).width = 22;
    ws2.getColumn(3).width = 20;
    ws2.getColumn(4).width = 22;
    ws2.getColumn(5).width = 24;
    ws2.getColumn(6).width = 24;
    ws2.getColumn(7).width = 22;

    // ==========================================
    // ABA 3: DRE E RESULTADOS (MARGENS)
    // ==========================================
    const ws3 = workbook.addWorksheet('DRE e Margens', {
      properties: { tabColor: { argb: 'FF10B981' } }
    });

    ws3.mergeCells('A1:E1');
    const dreTitle = ws3.getCell('A1');
    dreTitle.value = 'DEMONSTRATIVO DE RESULTADOS DO EXERCÍCIO (DRE) - APURAÇÃO DO BOI';
    dreTitle.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    dreTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } };
    dreTitle.alignment = { horizontal: 'center', vertical: 'middle' };
    ws3.getRow(1).height = 28;

    const dreHeaders = ['Linha DRE / Indicador Contábil', 'Valor Consolidado (R$)', '% da Receita', 'Valor Unitário (R$/kg)', 'Observação Operacional'];
    ws3.getRow(3).height = 22;
    dreHeaders.forEach((h, i) => {
      const cell = ws3.getCell(3, i + 1);
      cell.value = h;
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047857' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    const dreRows = [
      ['(+) Receita Bruta com Venda de Carne', 526836.73, 1.00, 36.40, 'Projeção sobre o mix de cortes das 16 lojas'],
      ['(-) Impostos sobre Vendas e Deduções', -36878.57, -0.07, -2.55, 'ICMS, PIS/COFINS e abatimentos'],
      ['(=) RECEITA OPERACIONAL LÍQUIDA', 489958.16, 0.93, 33.85, 'Faturamento líquido realizável'],
      ['(-) Custo da Mercadoria Vendida (CMV)', -376311.95, -0.714, -26.00, 'Matriz oficial de compra v11.1 (Lote de Boi)'],
      ['(=) LUCRO BRUTO OPERACIONAL', 113646.21, 0.216, 7.85, 'Margem bruta de desossa gerencial'],
      ['(-) Custos Operacionais de Desossa & Câmaras', -36183.75, -0.069, -2.50, 'Mão de obra, energia de câmaras e embalagens'],
      ['(+) Receitas de Subprodutos (Graxaria/Sebo/Osso)', 8684.10, 0.016, 0.60, 'Venda de sebo de cobertura e ossos'],
      ['(=) RESULTADO LÍQUIDO OPERACIONAL', 86146.56, 0.163, 5.95, 'Margem líquida gerencial de 16,3%']
    ];

    dreRows.forEach((r, idx) => {
      const rowNum = 4 + idx;
      ws3.getRow(rowNum).height = 20;
      const isHeader = String(r[0]).startsWith('(=)');
      r.forEach((val, c) => {
        const cell = ws3.getCell(rowNum, c + 1);
        cell.value = val;
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        };

        if (isHeader) {
          cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF065F46' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
        } else {
          cell.font = { name: 'Arial', size: 9, color: { argb: 'FF1E293B' } };
        }

        if (c === 0 || c === 4) {
          cell.alignment = { horizontal: 'left', vertical: 'middle' };
        } else if (c === 1) {
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
          cell.numFmt = '"R$ "#,##0.00;[Red]-"R$ "#,##0.00';
        } else if (c === 2) {
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
          cell.numFmt = '0.0%';
        } else if (c === 3) {
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
          cell.numFmt = '"R$ "#,##0.00;[Red]-"R$ "#,##0.00';
        }
      });
    });

    ws3.getColumn(1).width = 42;
    ws3.getColumn(2).width = 24;
    ws3.getColumn(3).width = 16;
    ws3.getColumn(4).width = 22;
    ws3.getColumn(5).width = 46;

    await ReportBrandingService.embedExcelLogoAndFooter(workbook, ws1, 45, 'Planilha Matriz Oficial v11.1 (16 Filiais)');
    await ReportBrandingService.embedExcelLogoAndFooter(workbook, ws2, 10, 'Histórico de Lotes de Compra');
    await ReportBrandingService.embedExcelLogoAndFooter(workbook, ws3, 5, 'Controle de Descarte & Subprodutos');

    // Generate buffer & trigger download
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });

    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const dateStr = new Date().toISOString().slice(0, 10);
    a.download = `Grupo_GAPP_Apuracao_Boi_v11.1_${dateStr}.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  },

  /**
   * Exporta o Relatório Oficial de Pedido (Bovino & Suíno)
   * com as 17 colunas selecionadas da Planilha de Compras:
   * Filial, Dianteiro, Traseiro, Coxão, Alcatrão, Pedido de Alcatrão, Costela G, Pedido de Costela G,
   * Boi Calc, Venda, Sujestão, Pedido do Boi, Suíno, Pernil, Costela Suína, Venda de Suíno e Pedido de Suíno.
   */
  async exportExecutiveReportToXLSX(rows: SheetRowData[], stores: Store[] = []): Promise<void> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'GAPP - PATRICK PESSOA';
    workbook.created = new Date();

    const ws = workbook.addWorksheet('Relatório de Pedido (GAPP)', {
      views: [{ state: 'frozen', xSplit: 1, ySplit: 4 }],
      properties: { tabColor: { argb: 'FF1E40AF' } }
    });

    const totals = calculateSheetTotals(rows);
    const totalBoisPedidos = rows.reduce((acc, r) => acc + (r.pedidoFinal || 0), 0);
    const totalPedAlcatrao = totals.pedidoAlcatraoReal || rows.reduce((acc, r) => acc + (r.pedidoAlcatraoReal || 0), 0);
    const totalPedCostela = totals.pedidoCostelaReal || rows.reduce((acc, r) => acc + (r.pedidoCostelaReal || 0), 0);
    const totalVendaBoi = totals.venda || totals.boiAVenda || 0;
    const totalSuinoBanda = totals.bandaPecas || rows.reduce((acc, r) => acc + (r.bandaPecas || 0), 0);
    const totalPernil = totals.pernilPecas || rows.reduce((acc, r) => acc + (r.pernilPecas || 0), 0);
    const totalCostelaSuina = totals.costelaSuinaPecas || rows.reduce((acc, r) => acc + (r.costelaSuinaPecas || 0), 0);
    const totalVendaSuino = totals.bandaVenda || totals.vendaSuino || rows.reduce((acc, r) => acc + (r.bandaVenda || r.vendaSuino || 0), 0);
    const totalPedidoSuino = totals.bandaPedido || totals.pedidoSuino || rows.reduce((acc, r) => acc + (r.bandaPedido || r.pedidoSuino || 0), 0);

    // Linha 1: Título Geral
    ws.mergeCells('A1:Q1');
    const title = ws.getCell('A1');
    title.value = 'GAPP - PATRICK PESSOA • RELATÓRIO OFICIAL DE PEDIDOS (BOVINO & SUÍNO)';
    title.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF004B87' } };
    title.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(1).height = 28;

    // Linha 2: Subtítulo
    ws.mergeCells('A2:Q2');
    const sub = ws.getCell('A2');
    sub.value = `Base: Planilha de Compras da Direção • 16 Lojas Consolidadas • Emissão: ${new Date().toLocaleDateString('pt-BR')} • Desenvolvedor: Patrick Pessoa`;
    sub.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF334155' } };
    sub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    sub.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(2).height = 18;

    // Linha 3: Cabeçalho Tier 1 (Grupos)
    ws.mergeCells('A3:A4');
    const fCell = ws.getCell('A3');
    fCell.value = 'FILIAL (16)';
    fCell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    fCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    fCell.alignment = { horizontal: 'center', vertical: 'middle' };

    // Grupo 1: Bovino Pedido (B3:H3)
    ws.mergeCells('B3:H3');
    const g1 = ws.getCell('B3');
    g1.value = 'DADOS PARA GERAÇÃO DE PEDIDO (BOVINO)';
    g1.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    g1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } };
    g1.alignment = { horizontal: 'center', vertical: 'middle' };

    // Grupo 2: Apuração Boi (I3:L3)
    ws.mergeCells('I3:L3');
    const g2 = ws.getCell('I3');
    g2.value = 'APURAÇÃO & PEDIDO DO BOI';
    g2.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    g2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4338CA' } };
    g2.alignment = { horizontal: 'center', vertical: 'middle' };

    // Grupo 3: Suíno (M3:Q3)
    ws.mergeCells('M3:Q3');
    const g3 = ws.getCell('M3');
    g3.value = 'CÂMARA / BALCÃO & PEDIDO (SUÍNO)';
    g3.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    g3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
    g3.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(3).height = 20;

    // Linha 4: Cabeçalho Tier 2 (Colunas)
    const colHeaders = [
      'Filial',
      'DIANTEIRO', 'TRASEIRO', 'COXAO', 'ALCATRAO', 'PEDIDO DE ALCATRÃO', 'COSTELA G', 'PEDIDO DE COSTELA G',
      'BOI CALC', 'VENDA', 'SUJESTAO', 'PEDIDO DO BOI',
      'SUÍNO', 'PERNIL', 'COSTELA SUÍNA', 'VENDA DE SUÍNO', 'PEDIDO DE SUÍNO'
    ];

    ws.getRow(4).height = 22;
    colHeaders.forEach((h, i) => {
      if (i === 0) return; // 'Filial' já mesclada
      const cell = ws.getCell(4, i + 1);
      cell.value = h;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.font = { name: 'Arial', size: 8.5, bold: true, color: { argb: 'FF0F172A' } };
      
      // Cores por grupo
      if (i >= 1 && i <= 7) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: (i === 5 || i === 7) ? 'FFEDE9FE' : 'FFDBEAFE' } };
      } else if (i >= 8 && i <= 11) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i === 11 ? 'FFD1FAE5' : 'FFE0E7FF' } };
      } else {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i === 16 ? 'FF99F6E4' : 'FFCCFBF1' } };
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'medium', color: { argb: 'FF64748B' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
      };
    });

    // Linhas de dados (16 Filiais)
    rows.forEach((r, idx) => {
      const rowNum = 5 + idx;
      ws.getRow(rowNum).height = 19;
      const isEven = idx % 2 === 0;
      const rowBg = isEven ? 'FFFFFFFF' : 'FFF8FAFC';

      const boiCalc = r.boi !== undefined ? r.boi : ((r.pedidoDianteiro + r.pedidoTraseiro + r.pedidoCoxao + r.pedidoAlcatrao) / 2);
      const vendaVal = r.venda || r.boiAVenda || 0;
      const sujestaoVal = r.sugestaoPedido !== undefined ? r.sugestaoPedido : (vendaVal - boiCalc);
      const pedidoBoiVal = r.pedidoFinal !== undefined ? r.pedidoFinal : 0;

      const pedAlcatraoVal = r.pedidoAlcatraoReal || 0;
      const pedCostelaVal = r.pedidoCostelaReal || 0;
      const suinoBandaVal = r.bandaPecas || 0;
      const pernilVal = r.pernilPecas || 0;
      const costelaSuinaVal = r.costelaSuinaPecas || 0;
      const vendaSuinoVal = r.bandaVenda || r.vendaSuino || 0;
      const pedidoSuinoVal = r.bandaPedido || r.pedidoSuino || 0;

      const values = [
        r.storeName,
        r.pedidoDianteiro || 0,
        r.pedidoTraseiro || 0,
        r.pedidoCoxao || 0,
        r.pedidoAlcatrao || 0,
        pedAlcatraoVal,
        r.pedidoCostelaGaucha || 0,
        pedCostelaVal,
        Math.round(boiCalc),
        vendaVal,
        Math.round(sujestaoVal),
        pedidoBoiVal,
        suinoBandaVal,
        pernilVal,
        costelaSuinaVal,
        vendaSuinoVal,
        pedidoSuinoVal
      ];

      values.forEach((v, c) => {
        const cell = ws.getCell(rowNum, c + 1);
        cell.value = v;
        cell.alignment = { horizontal: c === 0 ? 'left' : 'center', vertical: 'middle' };
        cell.font = { 
          name: 'Arial', 
          size: 9, 
          bold: c === 0 || c === 5 || c === 7 || c === 8 || c === 11 || c === 16,
          color: { argb: c === 11 ? 'FF065F46' : c === 16 ? 'FF0F766E' : (c === 5 || c === 7) ? 'FF5B21B6' : 'FF0F172A' }
        };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { 
            argb: c === 11 ? 'FFECFDF5' 
                : c === 16 ? 'FFCCFBF1' 
                : (c === 5 || c === 7) ? 'FFFAF5FF' 
                : rowBg 
          }
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
        };
      });
    });

    // Linha de Totais Consolidados
    const totalRowNum = 5 + rows.length;
    ws.getRow(totalRowNum).height = 22;

    const totalValues = [
      'TOTAL GERAL CONSOLIDADO',
      totals.pedidoDianteiro,
      totals.pedidoTraseiro,
      totals.pedidoCoxao,
      totals.pedidoAlcatrao,
      totalPedAlcatrao,
      totals.pedidoCostelaGaucha,
      totalPedCostela,
      Math.round(totals.boi || 0),
      totals.venda || totals.boiAVenda || 0,
      Math.round(totals.sugestaoPedido || 0),
      totalBoisPedidos,
      totalSuinoBanda,
      totalPernil,
      totalCostelaSuina,
      totalVendaSuino,
      totalPedidoSuino
    ];

    totalValues.forEach((v, c) => {
      const cell = ws.getCell(totalRowNum, c + 1);
      cell.value = v;
      cell.alignment = { horizontal: c === 0 ? 'left' : 'center', vertical: 'middle' };
      cell.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF475569' } },
        bottom: { style: 'double', color: { argb: 'FF0F172A' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
      };
    });

    // Largura das colunas
    ws.getColumn(1).width = 22; // Filial
    for (let c = 2; c <= 17; c++) {
      ws.getColumn(c).width = (c === 6 || c === 8 || c === 12 || c === 17) ? 16 : 13;
    }

    await ReportBrandingService.embedExcelLogoAndFooter(workbook, ws, 17, 'Relatório Oficial de Pedidos (Bovino & Suíno)');

    // Trigger download
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });

    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const dateStr = new Date().toISOString().slice(0, 10);
    a.download = `Relatorio_Oficial_Pedido_Boi_Suino_${dateStr}.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  },

  /**
   * Constrói a aba oficial de Pedido ao Fornecedor (SOMENTE campos de pedido em peças — sem estoque, sem venda e sem sugestão)
   */
  async buildOfficialSupplierOrderWorksheet(
    workbook: ExcelJS.Workbook,
    order: SlaughterhouseOrderRecord,
    options: OfficialSupplierOrderOptions = {}
  ): Promise<ExcelJS.Worksheet> {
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

    const ws = workbook.addWorksheet('Pedido Oficial Fornecedor', {
      views: [{ showGridLines: true }],
      properties: { tabColor: { argb: 'FF113829' } },
      pageSetup: {
        orientation: 'landscape',
        paperSize: 9,
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        margins: { left: 0.35, right: 0.35, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
      },
    });

    const totalCols = 11; // A..K
    const thinBorder = {
      top: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
    };

    // Row 1: Título Oficial
    ws.mergeCells('A1:K1');
    const r1 = ws.getCell('A1');
    r1.value = `ORDEM DE COMPRA / PEDIDO OFICIAL AO FORNECEDOR — N° ${order.orderNumber}`;
    r1.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
    r1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF113829' } };
    r1.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(1).height = 34;

    // Row 2: Subtítulo
    ws.mergeCells('A2:K2');
    const r2 = ws.getCell('A2');
    r2.value = `GAPP - PATRICK PESSOA • Departamento de Compras • Emissão: ${formatIsoBr(order.date)} • Previsão de Entrega: ${formatIsoBr(order.deliveryDate)}${options.validityDate ? ` • Validade: ${formatIsoBr(options.validityDate)}` : ''} • Status: ${order.status}`;
    r2.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FF113829' } };
    r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2F4B8' } };
    r2.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(2).height = 20;

    ws.getRow(3).height = 8;

    // Bloco Identificação das Partes (Rows 4..8)
    ws.mergeCells('A4:E4');
    ws.getCell('A4').value = 'DADOS DO FORNECEDOR / FRIGORÍFICO (CONTRATADO)';
    ws.getCell('A4').font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getCell('A4').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    ws.getCell('A4').alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

    ws.mergeCells('F4:K4');
    ws.getCell('F4').value = 'DADOS DO COMPRADOR & CONDIÇÕES COMERCIAIS (CONTRATANTE)';
    ws.getCell('F4').font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    ws.getCell('F4').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF113829' } };
    ws.getCell('F4').alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    ws.getRow(4).height = 21;

    const sup = order.supplierDetails;
    const leftMeta = [
      `Razão Social / Frigorífico: ${sup?.name || order.supplier}${sup?.tradeName ? ` (${sup.tradeName})` : ''}`,
      `CNPJ: ${sup?.cnpj || 'Conforme cadastro'}  |  IE: ${sup?.stateRegistration || '—'}  |  SIF: ${sup?.sifNumber || 'Obrigatório'}`,
      `Planta / Cidade-UF: ${sup ? `${sup.city} / ${sup.state}` : 'Conforme cadastro'}`,
      `Representante / Contato: ${sup?.contactName || 'Comercial'}  |  Tel: ${sup?.phone || '—'}  |  E-mail: ${sup?.email || '—'}`,
    ];
    const rightMeta = [
      `Solicitante: GAPP - Gestão Integral de Compra (Rede 16 Filiais)  |  Comprador: ${order.buyer || 'Patrick Pessoa'}`,
      `N° Pedido: ${order.orderNumber}  |  Emissão: ${formatIsoBr(order.date)}  |  Entrega Prevista: ${formatIsoBr(order.deliveryDate)}`,
      `Condição de Pagamento: ${order.paymentTerms || '14 dias / Boleto'}  |  Frete: ${freightType}`,
      `Local de Descarga: ${deliveryLocation}  |  Temperatura: ${temperatureSpec}`,
    ];

    for (let i = 0; i < 4; i++) {
      const rowNum = 5 + i;
      ws.getRow(rowNum).height = 19;
      ws.mergeCells(`A${rowNum}:E${rowNum}`);
      ws.mergeCells(`F${rowNum}:K${rowNum}`);

      const lc = ws.getCell(`A${rowNum}`);
      lc.value = leftMeta[i];
      lc.font = { name: 'Arial', size: 9, bold: i === 0, color: { argb: 'FF0F172A' } };
      lc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      lc.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

      const rc = ws.getCell(`F${rowNum}`);
      rc.value = rightMeta[i];
      rc.font = { name: 'Arial', size: 9, bold: i === 0, color: { argb: 'FF0F172A' } };
      rc.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      rc.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

      for (let c = 1; c <= totalCols; c++) {
        ws.getCell(rowNum, c).border = thinBorder;
      }
    }

    ws.getRow(9).height = 10;

    // ============================================================
    // QUADRO 1: RESUMO COMERCIAL POR CORTE SOLICITADO
    // ============================================================
    let curRow = 10;
    ws.mergeCells(`A${curRow}:K${curRow}`);
    const q1Title = ws.getCell(`A${curRow}`);
    q1Title.value = '1. ESPECIFICAÇÃO COMERCIAL DOS CORTES SOLICITADOS (RESUMO CONSOLIDADO DO PEDIDO)';
    q1Title.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    q1Title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF113829' } };
    q1Title.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    ws.getRow(curRow).height = 22;
    curRow++;

    // Cabeçalho Quadro 1 (A=Cód, B:D=Descrição, E=Unid, F=Qtd Peças, G=Peso Padrão, H=Peso Total kg, I=Preço R$/kg, J:K=Subtotal R$)
    ws.mergeCells(`B${curRow}:D${curRow}`);
    ws.mergeCells(`J${curRow}:K${curRow}`);
    const q1Headers: Array<{ col: number; label: string }> = [
      { col: 1, label: 'CÓD. CORTE' },
      { col: 2, label: 'DESCRIÇÃO OFICIAL DO CORTE BOVINO' },
      { col: 5, label: 'UNID.' },
      { col: 6, label: 'QTD. PEÇAS' },
      { col: 7, label: 'PESO PADRÃO (KG/PÇ)' },
      { col: 8, label: 'PESO TOTAL EST. (KG)' },
      { col: 9, label: 'PREÇO NEGOC. (R$/KG)' },
      { col: 10, label: 'SUBTOTAL ESTIMADO (R$)' },
    ];
    q1Headers.forEach(({ col, label }) => {
      const cell = ws.getCell(curRow, col);
      cell.value = label;
    });
    for (let c = 1; c <= totalCols; c++) {
      const cell = ws.getCell(curRow, c);
      cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      cell.alignment = { horizontal: c === 2 ? 'left' : 'center', vertical: 'middle', wrapText: true };
      cell.border = thinBorder;
    }
    ws.getRow(curRow).height = 22;
    curRow++;

    const orderFieldByCat: Record<SlaughterhouseCutCategory, keyof SlaughterhouseOrderRecord['rows'][number]['order']> = {
      dianteiro: 'pedidoDianteiro',
      traseiro: 'pedidoTraseiro',
      coxao: 'pedidoCoxao',
      alcatrao: 'pedidoAlcatrao',
      costela: 'pedidoCostela',
    };

    const cutSummaryItems = SLAUGHTERHOUSE_CATEGORY_ORDER.map((cat) => {
      const st = order.standards[cat];
      const meta = SLAUGHTERHOUSE_CATEGORY_META[cat];
      const field = orderFieldByCat[cat];
      const qtyPieces = (order.rows || []).reduce((acc, r) => acc + Math.round(Number(r.order?.[field] || 0)), 0);
      const weightKg = Number((qtyPieces * (st?.standardWeightKg || meta.defaultWeightKg)).toFixed(1));
      const subtotalR$ = Number((weightKg * (st?.costPerKg || 0)).toFixed(2));
      return {
        cat,
        code: meta.mesaCode,
        description: `${st?.label || meta.label} Bovino (${meta.desossaDescription})`,
        qtyPieces,
        standardWeightKg: st?.standardWeightKg || meta.defaultWeightKg,
        weightKg,
        costPerKg: st?.costPerKg || 0,
        subtotalR$,
      };
    });

    const visibleCuts = cutSummaryItems.some((c) => c.qtyPieces > 0)
      ? cutSummaryItems.filter((c) => c.qtyPieces > 0)
      : cutSummaryItems;

    visibleCuts.forEach((item, idx) => {
      ws.mergeCells(`B${curRow}:D${curRow}`);
      ws.mergeCells(`J${curRow}:K${curRow}`);
      ws.getCell(curRow, 1).value = item.code;
      ws.getCell(curRow, 2).value = item.description;
      ws.getCell(curRow, 5).value = 'PEÇA';
      ws.getCell(curRow, 6).value = item.qtyPieces;
      ws.getCell(curRow, 7).value = item.standardWeightKg;
      ws.getCell(curRow, 8).value = item.weightKg;
      ws.getCell(curRow, 9).value = item.costPerKg;
      ws.getCell(curRow, 10).value = item.subtotalR$;

      const rowBg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
      for (let c = 1; c <= totalCols; c++) {
        const cell = ws.getCell(curRow, c);
        cell.font = {
          name: 'Arial',
          size: 9.5,
          bold: c === 1 || c === 6 || c === 10,
          color: { argb: c === 10 ? 'FF065F46' : 'FF0F172A' },
        };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
        cell.alignment = {
          horizontal: c === 2 ? 'left' : c >= 7 ? 'right' : 'center',
          vertical: 'middle',
        };
        cell.border = thinBorder;
      }
      ws.getCell(curRow, 6).numFmt = '#,##0';
      ws.getCell(curRow, 7).numFmt = '#,##0.0" kg"';
      ws.getCell(curRow, 8).numFmt = '#,##0.0" kg"';
      ws.getCell(curRow, 9).numFmt = '"R$ "#,##0.00';
      ws.getCell(curRow, 10).numFmt = '"R$ "#,##0.00';
      ws.getRow(curRow).height = 20;
      curRow++;
    });

    // Total Quadro 1
    const avgCostKg = order.totalWeightKg > 0 ? order.totalCostR$ / order.totalWeightKg : 0;
    ws.mergeCells(`A${curRow}:E${curRow}`);
    ws.mergeCells(`J${curRow}:K${curRow}`);
    ws.getCell(curRow, 1).value = `TOTAL GERAL DOS CORTES PEDIDOS (Equiv. ~${order.totalBois} carcaças · ${formatCurrencyBRL(avgCostKg * 15)}/@)`;
    ws.getCell(curRow, 6).value = order.totalPieces;
    ws.getCell(curRow, 7).value = '—';
    ws.getCell(curRow, 8).value = Number(order.totalWeightKg.toFixed(1));
    ws.getCell(curRow, 9).value = Number(avgCostKg.toFixed(2));
    ws.getCell(curRow, 10).value = Number(order.totalCostR$.toFixed(2));

    for (let c = 1; c <= totalCols; c++) {
      const cell = ws.getCell(curRow, c);
      cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: c >= 10 ? 'FF065F46' : 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c >= 10 ? 'FFD1FAE5' : 'FFE2E8F0' } };
      cell.alignment = { horizontal: c === 1 ? 'left' : c >= 8 ? 'right' : 'center', vertical: 'middle' };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF334155' } },
        bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    }
    ws.getCell(curRow, 6).numFmt = '#,##0';
    ws.getCell(curRow, 8).numFmt = '#,##0.0" kg"';
    ws.getCell(curRow, 9).numFmt = '"R$ "#,##0.00';
    ws.getCell(curRow, 10).numFmt = '"R$ "#,##0.00';
    ws.getRow(curRow).height = 23;
    curRow += 2;

    // ============================================================
    // QUADRO 2: ROMANEIO DE ENTREGA POR FILIAL (SOMENTE CAMPOS DE PEDIDO — PEÇAS)
    // ============================================================
    const rowsToDisplay = onlyStoresWithOrder
      ? (order.rows || []).filter((r) => (r.order?.totalPieces || 0) > 0)
      : (order.rows || []);
    const finalRows = rowsToDisplay.length > 0 ? rowsToDisplay : (order.rows || []);

    ws.mergeCells(`A${curRow}:K${curRow}`);
    const q2Title = ws.getCell(`A${curRow}`);
    q2Title.value = `2. ROMANEIO OFICIAL DE ENTREGA POR FILIAL — CAMPOS DE PEDIDO (PEÇAS) • ${finalRows.length} FILIAL(IS) ATENDIDA(S)`;
    q2Title.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    q2Title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF113829' } };
    q2Title.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    ws.getRow(curRow).height = 22;
    curRow++;

    const q2Headers = [
      '#',
      'FILIAL / DESTINO',
      'CIDADE / GERENTE',
      'DIANTEIRO (PÇ)',
      'TRASEIRO (PÇ)',
      'COXÃO (PÇ)',
      'ALCATRÃO (PÇ)',
      'COSTELA (PÇ)',
      'TOTAL PEÇAS',
      'PESO EST. (KG)',
      'VALOR EST. (R$)',
    ];
    q2Headers.forEach((h, idx) => {
      const col = idx + 1;
      const cell = ws.getCell(curRow, col);
      cell.value = h;
      const isOrderCut = col >= 4 && col <= 8;
      cell.font = {
        name: 'Arial',
        size: 9,
        bold: true,
        color: { argb: isOrderCut ? 'FF065F46' : 'FF0F172A' },
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isOrderCut ? 'FFD1FAE5' : 'FFE2E8F0' },
      };
      cell.alignment = { horizontal: col <= 3 && col > 1 ? 'left' : 'center', vertical: 'middle', wrapText: true };
      cell.border = thinBorder;
    });
    ws.getRow(curRow).height = 23;
    curRow++;

    finalRows.forEach((r, idx) => {
      const stInfo = storesList.find((s) => s.id === r.storeId);
      const cityMgr = stInfo ? `${stInfo.city}${stInfo.manager ? ` • ${stInfo.manager}` : ''}` : 'Rede GAPP';
      const vals = [
        idx + 1,
        stInfo?.code ? `${stInfo.code} - ${r.storeName}` : r.storeName,
        cityMgr,
        Math.round(r.order?.pedidoDianteiro || 0),
        Math.round(r.order?.pedidoTraseiro || 0),
        Math.round(r.order?.pedidoCoxao || 0),
        Math.round(r.order?.pedidoAlcatrao || 0),
        Math.round(r.order?.pedidoCostela || 0),
        Math.round(r.order?.totalPieces || 0),
        Number((r.order?.totalWeightKg || 0).toFixed(1)),
        Number((r.order?.totalCostR$ || 0).toFixed(2)),
      ];

      vals.forEach((v, i) => {
        const col = i + 1;
        const cell = ws.getCell(curRow, col);
        cell.value = v;
        const isCutCol = col >= 4 && col <= 8;
        const isNonZeroCut = isCutCol && Number(v) > 0;
        const rowBg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';

        cell.font = {
          name: 'Arial',
          size: 9.5,
          bold: col === 2 || col === 9 || col === 11 || isNonZeroCut,
          color: {
            argb: isNonZeroCut ? 'FF065F46' : col === 11 ? 'FF065F46' : isCutCol ? 'FF94A3B8' : 'FF0F172A',
          },
        };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: isNonZeroCut ? 'FFECFDF5' : rowBg },
        };
        cell.alignment = {
          horizontal: col === 2 || col === 3 ? 'left' : col >= 10 ? 'right' : 'center',
          vertical: 'middle',
        };
        cell.border = thinBorder;
      });
      for (let c = 4; c <= 9; c++) ws.getCell(curRow, c).numFmt = '#,##0';
      ws.getCell(curRow, 10).numFmt = '#,##0.0';
      ws.getCell(curRow, 11).numFmt = '"R$ "#,##0.00';
      ws.getRow(curRow).height = 19;
      curRow++;
    });

    // Linha de Totais do Romaneio
    const sumOrd = (fn: (r: SlaughterhouseOrderRecord['rows'][number]) => number) =>
      finalRows.reduce((acc, r) => acc + fn(r), 0);

    const footVals = [
      '',
      'TOTAL GERAL DO PEDIDO AO FORNECEDOR',
      `${finalRows.length} filial(is)`,
      sumOrd((r) => Math.round(r.order?.pedidoDianteiro || 0)),
      sumOrd((r) => Math.round(r.order?.pedidoTraseiro || 0)),
      sumOrd((r) => Math.round(r.order?.pedidoCoxao || 0)),
      sumOrd((r) => Math.round(r.order?.pedidoAlcatrao || 0)),
      sumOrd((r) => Math.round(r.order?.pedidoCostela || 0)),
      sumOrd((r) => Math.round(r.order?.totalPieces || 0)),
      Number(sumOrd((r) => r.order?.totalWeightKg || 0).toFixed(1)),
      Number(sumOrd((r) => r.order?.totalCostR$ || 0).toFixed(2)),
    ];

    footVals.forEach((v, i) => {
      const col = i + 1;
      const cell = ws.getCell(curRow, col);
      cell.value = v;
      cell.font = {
        name: 'Arial',
        size: 10,
        bold: true,
        color: { argb: col >= 4 ? 'FF065F46' : 'FF0F172A' },
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: col >= 4 ? 'FFD1FAE5' : 'FFE2E8F0' },
      };
      cell.alignment = {
        horizontal: col === 2 || col === 3 ? 'left' : col >= 10 ? 'right' : 'center',
        vertical: 'middle',
      };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF334155' } },
        bottom: { style: 'double', color: { argb: 'FF0F172A' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    });
    for (let c = 4; c <= 9; c++) ws.getCell(curRow, c).numFmt = '#,##0';
    ws.getCell(curRow, 10).numFmt = '#,##0.0" kg"';
    ws.getCell(curRow, 11).numFmt = '"R$ "#,##0.00';
    ws.getRow(curRow).height = 24;
    curRow += 2;

    // Cláusulas Comerciais & Observações
    ws.mergeCells(`A${curRow}:K${curRow}`);
    const obsHeader = ws.getCell(`A${curRow}`);
    obsHeader.value = '3. CONDIÇÕES GERAIS DE FORNECIMENTO, RECEBIMENTO E OBSERVAÇÕES';
    obsHeader.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    obsHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
    obsHeader.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    ws.getRow(curRow).height = 20;
    curRow++;

    const clauses = [
      '• Documentação Fiscal & Sanitária: Obrigatória emissão de NF-e referenciando o N° do Pedido, acompanhada de carimbo/certificado SIF vigente.',
      `• Transporte & Temperatura: Veículo frigorificado em perfeitas condições higiênico-sanitárias mantendo temperatura de ${temperatureSpec}.`,
      '• Conferência de Recebimento: O faturamento definitivo considera o peso líquido conferido na balança das câmaras frias no ato da descarga.',
      ...(notesText ? [`• Observações do Comprador: ${notesText}`] : []),
    ];

    clauses.forEach((line) => {
      ws.mergeCells(`A${curRow}:K${curRow}`);
      const cCell = ws.getCell(`A${curRow}`);
      cCell.value = line;
      cCell.font = { name: 'Arial', size: 9, color: { argb: 'FF334155' } };
      cCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      cCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1, wrapText: true };
      for (let c = 1; c <= totalCols; c++) ws.getCell(curRow, c).border = thinBorder;
      ws.getRow(curRow).height = 19;
      curRow++;
    });

    curRow += 1;
    // Bloco de Assinaturas
    ws.mergeCells(`A${curRow}:D${curRow}`);
    ws.mergeCells(`E${curRow}:G${curRow}`);
    ws.mergeCells(`H${curRow}:K${curRow}`);
    ws.getCell(`A${curRow}`).value = `______________________________\nDiretoria de Compras — ${order.buyer || 'Patrick Pessoa'}`;
    ws.getCell(`E${curRow}`).value = `______________________________\nAceite Comercial — ${order.supplier}`;
    ws.getCell(`H${curRow}`).value = `______________________________\nRecepção & Câmara Fria — Conferência`;
    ['A', 'E', 'H'].forEach((colLetter) => {
      const sc = ws.getCell(`${colLetter}${curRow}`);
      sc.font = { name: 'Arial', size: 8.5, bold: true, color: { argb: 'FF334155' } };
      sc.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    });
    ws.getRow(curRow).height = 34;

    // Larguras das 11 colunas
    const widths = [5, 25, 22, 14, 14, 13, 14, 13, 14, 16, 18];
    widths.forEach((w, idx) => {
      ws.getColumn(idx + 1).width = w;
    });

    await ReportBrandingService.embedExcelLogoAndFooter(
      workbook,
      ws,
      totalCols,
      `Pedido Oficial ao Fornecedor N° ${order.orderNumber} • ${order.supplier}`
    );

    return ws;
  },

  /**
   * Exporta exclusivamente o Pedido Oficial ao Fornecedor em Excel (.XLSX)
   * Contém SOMENTE os campos de pedido (peças) — sem estoque, sem venda e sem sugestão.
   */
  async exportOfficialSupplierOrderToXLSX(
    order: SlaughterhouseOrderRecord,
    options: OfficialSupplierOrderOptions = {}
  ): Promise<void> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'GAPP - PATRICK PESSOA';
    workbook.lastModifiedBy = order.buyer || 'Patrick Pessoa';
    workbook.created = new Date();
    workbook.modified = new Date();

    await this.buildOfficialSupplierOrderWorksheet(workbook, order, options);

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeNum = (order.orderNumber || 'PEDIDO').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `Pedido_Oficial_Fornecedor_${safeNum}_${order.date || new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  },

  /**
   * Exporta Relatório Excel Completo do Pedido por Frigorífico (.XLSX):
   * Aba 1: Pedido Oficial ao Fornecedor (pronto para envio — somente colunas de pedido em peças)
   * Aba 2: Matriz Gerencial Completa das 16 Filiais (Estoque, Venda Informada e Pedido por Corte)
   */
  async exportSlaughterhouseOrderReportToXLSX(
    order: SlaughterhouseOrderRecord,
    options: OfficialSupplierOrderOptions = {}
  ): Promise<void> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'GAPP - PATRICK PESSOA';
    workbook.lastModifiedBy = order.buyer || 'Patrick Pessoa';
    workbook.created = new Date();
    workbook.modified = new Date();

    // ABA 1: Pedido Oficial ao Fornecedor (somente campos de pedido)
    await this.buildOfficialSupplierOrderWorksheet(workbook, order, {
      ...options,
      onlyStoresWithOrder: options.onlyStoresWithOrder ?? true,
    });

    // ABA 2: Matriz Gerencial Completa (16 Filiais — Estoque + Venda + Pedido)
    const ws2 = workbook.addWorksheet('Matriz Gerencial (16 Lojas)', {
      views: [{ state: 'frozen', xSplit: 1, ySplit: 5 }],
      properties: { tabColor: { argb: 'FF0F172A' } },
      pageSetup: {
        orientation: 'landscape',
        paperSize: 9,
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });

    const totalCols2 = 18;
    const thinBorder = {
      top: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
    };

    ws2.mergeCells('A1:R1');
    ws2.getCell('A1').value = `MATRIZ GERENCIAL DE PEDIDO POR FRIGORÍFICO — N° ${order.orderNumber} (${order.supplier})`;
    ws2.getCell('A1').font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    ws2.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    ws2.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
    ws2.getRow(1).height = 30;

    ws2.mergeCells('A2:R2');
    ws2.getCell('A2').value = `Uso Interno / Diretoria de Compras • Emissão: ${order.date} • Entrega: ${order.deliveryDate} • Total Pedido: ${formatNumberBR(order.totalPieces, 0)} peças (${formatNumberBR(Math.round(order.totalWeightKg), 0)} kg) • ${formatCurrencyBRL(order.totalCostR$)}`;
    ws2.getCell('A2').font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF334155' } };
    ws2.getCell('A2').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    ws2.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };
    ws2.getRow(2).height = 20;

    ws2.getRow(3).height = 8;

    // Cabeçalho agrupado (Row 4 & Row 5)
    ws2.mergeCells('A4:A5');
    ws2.getCell('A4').value = 'FILIAL (16)';
    ws2.getCell('A4').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    ws2.getCell('A4').font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    ws2.getCell('A4').alignment = { horizontal: 'center', vertical: 'middle' };

    const groups = [
      { range: 'B4:F4', title: 'ESTOQUE PLANILHA (PEÇAS)', bg: 'FFB45309' },
      { range: 'G4:K4', title: 'VENDA INFORMADA (PEÇAS)', bg: 'FF0369A1' },
      { range: 'L4:P4', title: 'CAMPOS DE PEDIDO (PEÇAS)', bg: 'FF113829' },
      { range: 'Q4:R4', title: 'TOTAIS FILIAL', bg: 'FF334155' },
    ];
    groups.forEach((g) => {
      ws2.mergeCells(g.range);
      const cell = ws2.getCell(g.range.split(':')[0]);
      cell.value = g.title;
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: g.bg } };
      cell.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });
    ws2.getRow(4).height = 22;

    const subHeaders = [
      '',
      'Diant', 'Tras', 'Coxão', 'Alcat', 'Cost',
      'V.Diant', 'V.Tras', 'V.Cox', 'V.Alc', 'V.Cost',
      'PED.DIANT', 'PED.TRAS', 'PED.COX', 'PED.ALC', 'PED.COST',
      'Peso (kg)', 'Valor (R$)',
    ];
    for (let c = 2; c <= totalCols2; c++) {
      const cell = ws2.getCell(5, c);
      cell.value = subHeaders[c - 1];
      const bg = c <= 6 ? 'FFFEF3C7' : c <= 11 ? 'FFE0F2FE' : c <= 16 ? 'FFD1FAE5' : 'FFF1F5F9';
      const fg = c <= 6 ? 'FF92400E' : c <= 11 ? 'FF075985' : c <= 16 ? 'FF065F46' : 'FF0F172A';
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.font = { name: 'Arial', size: 8.5, bold: true, color: { argb: fg } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = thinBorder;
    }
    ws2.getCell('A4').border = thinBorder;
    ws2.getCell('A5').border = thinBorder;
    ws2.getRow(5).height = 20;

    let rIdx = 6;
    (order.rows || []).forEach((r, idx) => {
      const vals = [
        r.storeName,
        Math.round(r.stock?.dianteiroPecas || 0),
        Math.round(r.stock?.traseiroPecas || 0),
        Math.round(r.stock?.coxaoPecas || 0),
        Math.round(r.stock?.alcatraoPecas || 0),
        Math.round(r.stock?.costelaPecas || 0),
        Math.round(r.sales?.dianteiroPecas || 0),
        Math.round(r.sales?.traseiroPecas || 0),
        Math.round(r.sales?.coxaoPecas || 0),
        Math.round(r.sales?.alcatraoPecas || 0),
        Math.round(r.sales?.costelaPecas || 0),
        Math.round(r.order?.pedidoDianteiro || 0),
        Math.round(r.order?.pedidoTraseiro || 0),
        Math.round(r.order?.pedidoCoxao || 0),
        Math.round(r.order?.pedidoAlcatrao || 0),
        Math.round(r.order?.pedidoCostela || 0),
        Number((r.order?.totalWeightKg || 0).toFixed(1)),
        Number((r.order?.totalCostR$ || 0).toFixed(2)),
      ];
      vals.forEach((v, i) => {
        const col = i + 1;
        const cell = ws2.getCell(rIdx, col);
        cell.value = v;
        const baseBg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
        const bg = col >= 7 && col <= 11 ? 'FFF0F9FF' : col >= 12 && col <= 16 ? 'FFECFDF5' : baseBg;
        const fg = col >= 7 && col <= 11 ? 'FF075985' : col >= 12 && col <= 16 ? 'FF065F46' : 'FF0F172A';
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        cell.font = { name: 'Arial', size: 9, bold: col === 1 || col >= 12, color: { argb: fg } };
        cell.alignment = { horizontal: col === 1 ? 'left' : col >= 17 ? 'right' : 'center', vertical: 'middle' };
        cell.border = thinBorder;
      });
      for (let c = 2; c <= 16; c++) ws2.getCell(rIdx, c).numFmt = '#,##0';
      ws2.getCell(rIdx, 17).numFmt = '#,##0.0';
      ws2.getCell(rIdx, 18).numFmt = '"R$ "#,##0.00';
      ws2.getRow(rIdx).height = 19;
      rIdx++;
    });

    const sumRow = (fn: (r: SlaughterhouseOrderRecord['rows'][number]) => number) =>
      (order.rows || []).reduce((acc, r) => acc + fn(r), 0);

    const totalsRowVals = [
      'TOTAIS CONSOLIDADOS',
      sumRow((r) => Math.round(r.stock?.dianteiroPecas || 0)),
      sumRow((r) => Math.round(r.stock?.traseiroPecas || 0)),
      sumRow((r) => Math.round(r.stock?.coxaoPecas || 0)),
      sumRow((r) => Math.round(r.stock?.alcatraoPecas || 0)),
      sumRow((r) => Math.round(r.stock?.costelaPecas || 0)),
      sumRow((r) => Math.round(r.sales?.dianteiroPecas || 0)),
      sumRow((r) => Math.round(r.sales?.traseiroPecas || 0)),
      sumRow((r) => Math.round(r.sales?.coxaoPecas || 0)),
      sumRow((r) => Math.round(r.sales?.alcatraoPecas || 0)),
      sumRow((r) => Math.round(r.sales?.costelaPecas || 0)),
      sumRow((r) => Math.round(r.order?.pedidoDianteiro || 0)),
      sumRow((r) => Math.round(r.order?.pedidoTraseiro || 0)),
      sumRow((r) => Math.round(r.order?.pedidoCoxao || 0)),
      sumRow((r) => Math.round(r.order?.pedidoAlcatrao || 0)),
      sumRow((r) => Math.round(r.order?.pedidoCostela || 0)),
      Number((order.totalWeightKg || 0).toFixed(1)),
      Number((order.totalCostR$ || 0).toFixed(2)),
    ];

    totalsRowVals.forEach((v, i) => {
      const col = i + 1;
      const cell = ws2.getCell(rIdx, col);
      cell.value = v;
      const bg = col >= 7 && col <= 11 ? 'FFE0F2FE' : col >= 12 && col <= 16 || col === 18 ? 'FFD1FAE5' : 'FFE2E8F0';
      const fg = col >= 7 && col <= 11 ? 'FF075985' : col >= 12 && col <= 16 || col === 18 ? 'FF065F46' : 'FF0F172A';
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: fg } };
      cell.alignment = { horizontal: col === 1 ? 'left' : col >= 17 ? 'right' : 'center', vertical: 'middle' };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF334155' } },
        bottom: { style: 'double', color: { argb: 'FF0F172A' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    });
    for (let c = 2; c <= 16; c++) ws2.getCell(rIdx, c).numFmt = '#,##0';
    ws2.getCell(rIdx, 17).numFmt = '#,##0.0" kg"';
    ws2.getCell(rIdx, 18).numFmt = '"R$ "#,##0.00';
    ws2.getRow(rIdx).height = 23;

    ws2.getColumn(1).width = 24;
    for (let c = 2; c <= 16; c++) ws2.getColumn(c).width = 10;
    ws2.getColumn(17).width = 14;
    ws2.getColumn(18).width = 17;

    await ReportBrandingService.embedExcelLogoAndFooter(
      workbook,
      ws2,
      totalCols2,
      `Relatório Gerencial de Pedido por Frigorífico N° ${order.orderNumber}`
    );

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeNum = (order.orderNumber || 'PEDIDO').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `Relatorio_Pedido_Frigorifico_${safeNum}_${order.date || new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  }
};


