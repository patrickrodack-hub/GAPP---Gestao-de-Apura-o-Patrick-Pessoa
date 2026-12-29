import type { SheetRowData, Product, YieldAnalysisCuts, PrimaryDesmembramentoMesa, YieldParams } from '../types/erp.js';
import { INITIAL_PRODUCTS } from '../data/initialData.js';

export const BOX_MEAT_WEIGHTS_KG = {
  alcatraCaixa: 23,
  contraFileCaixa: 23,
  acemCaixa: 25,
  paletaCaixa: 25,
  peitoCaixa: 25,
} as const;

export interface ColumnTotals {
  pedidoDianteiro: number;
  pedidoTraseiro: number;
  pedidoCoxao: number;
  pedidoAlcatrao: number;
  pedidoAlcatraoReal: number;
  pedidoCostelaGaucha: number;
  pedidoCostelaReal: number;
  venda: number;
  boiAVenda: number;
  boi: number;
  sugestaoPedido: number;
  pedidoFinal: number;
  pTransito: number;
  
  camaraDianteiro: number;
  camaraTraseiro: number;
  camaraCoxao: number;
  camaraAlcatrao: number;
  somaDoTraseiro: number;
  camaraCostelaGaucha: number;

  // BALCÃO / CÂMARA / DESOSSA (NOBRES)
  alcatra: number;
  alcatraPecas: number;
  alcatraKg: number;
  contraFile: number;
  contraFilePecas: number;
  contraFileKg: number;
  costelaCong: number;
  totalAlcatrao: number;
  picanha: number;
  picanhaPecas: number;
  picanhaKg: number;
  fileMignon: number;
  fileMignonPecas: number;
  fileMignonKg: number;

  totalDianteiro: number;
  paletaKg: number;
  paletaPecas: number;
  acemKg: number;
  acemPecas: number;
  peitoKg: number;
  peitoPecas: number;
  musculoKg: number;
  musculoPecas: number;

  totalCoxao: number;
  chaKg: number;
  chaPecas: number;
  patinhoKg: number;
  patinhoPecas: number;
  lagartoRedondoKg: number;
  lagartoRedondoPecas: number;
  lagartoPlanoKg: number;
  lagartoPlanoPecas: number;

  // CARNE EM CAIXA
  alcatraCaixa: number;
  alcatraCaixaKg: number;
  contraFileCaixa: number;
  contraFileCaixaKg: number;
  acemCaixa: number;
  acemCaixaKg: number;
  paletaCaixa: number;
  paletaCaixaKg: number;
  peitoCaixa: number;
  peitoCaixaKg: number;

  // CÂMARA / BALCÃO E DESOSSA
  bandaKg: number;
  bandaPecas: number;
  bandaVenda: number;
  vendaSuino: number;
  bandaSugestao: number;
  bandaPedido: number;
  pedidoSuino: number;
  costelaSuinaPecas: number;
  pernilPecas: number;
}

export function calculateSheetTotals(rows: SheetRowData[]): ColumnTotals {
  const initial: ColumnTotals = {
    pedidoDianteiro: 0,
    pedidoTraseiro: 0,
    pedidoCoxao: 0,
    pedidoAlcatrao: 0,
    pedidoAlcatraoReal: 0,
    pedidoCostelaGaucha: 0,
    pedidoCostelaReal: 0,
    venda: 0,
    boiAVenda: 0,
    boi: 0,
    sugestaoPedido: 0,
    pedidoFinal: 0,
    pTransito: 0,
    camaraDianteiro: 0,
    camaraTraseiro: 0,
    camaraCoxao: 0,
    camaraAlcatrao: 0,
    somaDoTraseiro: 0,
    camaraCostelaGaucha: 0,
    alcatra: 0,
    alcatraPecas: 0,
    alcatraKg: 0,
    contraFile: 0,
    contraFilePecas: 0,
    contraFileKg: 0,
    costelaCong: 0,
    totalAlcatrao: 0,
    picanha: 0,
    picanhaPecas: 0,
    picanhaKg: 0,
    fileMignon: 0,
    fileMignonPecas: 0,
    fileMignonKg: 0,
    totalDianteiro: 0,
    paletaKg: 0,
    paletaPecas: 0,
    acemKg: 0,
    acemPecas: 0,
    peitoKg: 0,
    peitoPecas: 0,
    musculoKg: 0,
    musculoPecas: 0,
    totalCoxao: 0,
    chaKg: 0,
    chaPecas: 0,
    patinhoKg: 0,
    patinhoPecas: 0,
    lagartoRedondoKg: 0,
    lagartoRedondoPecas: 0,
    lagartoPlanoKg: 0,
    lagartoPlanoPecas: 0,
    alcatraCaixa: 0,
    alcatraCaixaKg: 0,
    contraFileCaixa: 0,
    contraFileCaixaKg: 0,
    acemCaixa: 0,
    acemCaixaKg: 0,
    paletaCaixa: 0,
    paletaCaixaKg: 0,
    peitoCaixa: 0,
    peitoCaixaKg: 0,
    bandaKg: 0,
    bandaPecas: 0,
    bandaVenda: 0,
    vendaSuino: 0,
    bandaSugestao: 0,
    bandaPedido: 0,
    pedidoSuino: 0,
    costelaSuinaPecas: 0,
    pernilPecas: 0,
  };

  return rows.reduce((acc, row) => {
    (Object.keys(acc) as (keyof ColumnTotals)[]).forEach((key) => {
      acc[key] += Number(row[key as keyof SheetRowData] || 0);
    });
    return acc;
  }, initial);
}

export interface CutYieldWeights {
  paleta: number;
  acem: number;
  peito: number;
  musculo: number;
  cha: number;
  patinho: number;
  lagartoRedondo: number;
  lagartoPlano: number;
  fileMignon: number;
  picanha: number;
  alcatra: number;
  contraFile: number;
}

/**
 * Quantidades padrão da planilha de Detalhamento dos Cortes, Custo Equalizado e Margens
 * Base padrão: Carcaça comercial de 240kg (2 meias carcaças)
 * Filé Mignon: 1.9% de 240kg = 4.56 kg
 * Picanha: 1.6% de 240kg = 3.84 kg
 * Alcatra c/ Maminha: 6.8% de 240kg = 16.32 kg
 * Contra Filé: 7.5% de 240kg = 18.00 kg
 * Paleta: 9.5% de 240kg = 22.80 kg
 * Acém: 12.0% de 240kg = 28.80 kg
 * Peito: 6.2% de 240kg = 14.88 kg
 * Músculo: 4.8% de 240kg = 11.52 kg
 * Chã de Dentro: 8.8% de 240kg = 21.12 kg
 * Patinho: 6.9% de 240kg = 16.56 kg
 * Lagarto Redondo: 3.2% de 240kg = 7.68 kg
 * Lagarto Plano: 5.6% de 240kg = 13.44 kg
 */
export const DEFAULT_CUT_YIELD_WEIGHTS: CutYieldWeights = {
  paleta: 22.80,
  acem: 28.80,
  peito: 14.88,
  musculo: 11.52,
  cha: 21.12,
  patinho: 16.56,
  lagartoRedondo: 7.68,
  lagartoPlano: 13.44,
  fileMignon: 4.56,
  picanha: 3.84,
  alcatra: 16.32,
  contraFile: 18.00,
};

export const HALF_CARCASS_CUT_YIELD_WEIGHTS: CutYieldWeights = {
  paleta: 11.40,
  acem: 14.40,
  peito: 7.44,
  musculo: 5.76,
  cha: 10.56,
  patinho: 8.28,
  lagartoRedondo: 3.84,
  lagartoPlano: 6.72,
  fileMignon: 2.28,
  picanha: 1.92,
  alcatra: 8.16,
  contraFile: 9.00,
};

/**
 * Retorna exatamente o peso ativo exibido em "Desossa: Carcaça XXkg" ou "Desossa: Meia Carcaça XXkg"
 * para que todos os cálculos da planilha respeitem 100% o valor informado nesse campo.
 */
export function getEffectiveDesossaCarcassWeight(
  carcassWeightKg: number = 240,
  basis: 'carcass' | 'piece' = 'carcass'
): number {
  const raw = Number(carcassWeightKg);
  const safeCarcass = Number.isFinite(raw) && raw > 0 ? raw : 240;
  return basis === 'piece'
    ? Math.max(1, Math.round(safeCarcass / 2))
    : Math.max(1, Number(safeCarcass.toFixed(2)));
}

export function getCutYieldWeightsFromSimulation(
  carcassWeightKg: number = 240,
  basis: 'carcass' | 'piece' = 'carcass',
  yieldParams?: Partial<YieldParams> | null,
  productsCatalog?: Product[]
): CutYieldWeights {
  const effectiveWeight = getEffectiveDesossaCarcassWeight(carcassWeightKg, basis);
  const realYield = calculateRealBeefYield(
    effectiveWeight,
    yieldParams?.costPerKg && yieldParams.costPerKg > 0 ? yieldParams.costPerKg : 26.00,
    productsCatalog,
    yieldParams?.fatPriceKg ?? 4.85,
    yieldParams?.bonePriceKg ?? 0.90,
    yieldParams?.targetMargin ?? 28,
    yieldParams?.breakagePercent ?? 25.0,
    yieldParams?.costFormationMode ?? 'VAREJO_PADRAO',
    yieldParams?.mesaCarcassPercents,
    yieldParams?.mesaCostFactors,
    yieldParams?.mesaProfitMargins
  );

  const getWeight = (nameKeyword: string, fallbackPct: number): number => {
    const cut = realYield.cuts.find(
      c => !c.isPrimaryPiece && c.name.toLowerCase().includes(nameKeyword.toLowerCase())
    );
    return cut
      ? Number(cut.weightKg.toFixed(2))
      : Number(((fallbackPct / 100) * effectiveWeight).toFixed(2));
  };

  return {
    paleta: getWeight('Paleta', 9.5),
    acem: getWeight('Acém', 12.0),
    peito: getWeight('Peito', 6.2),
    musculo: getWeight('Músculo', 4.8),
    cha: getWeight('Chã', 8.8),
    patinho: getWeight('Patinho', 6.9),
    lagartoRedondo: getWeight('Lagarto Redondo', 3.2),
    lagartoPlano: getWeight('Lagarto Plano', 5.6),
    fileMignon: getWeight('Filé Mignon', 1.9),
    picanha: getWeight('Picanha', 1.6),
    alcatra: getWeight('Alcatra', 6.8),
    contraFile: getWeight('Contra Filé', 7.5),
  };
}

/**
 * Recalcula todas as linhas da Planilha de Compras quando o peso ou base de Desossa é alterado,
 * garantindo que VENDA, Dianteiro, Coxão, Alcatrão, Boi e Sugestão respeitem sempre o valor informado.
 */
export function recalculateRowsForDesossaChange(
  sourceRows: SheetRowData[],
  prevDivisor: number,
  nextDivisor: number,
  cutWeights: CutYieldWeights
): SheetRowData[] {
  const safePrev = Math.max(1, Number(prevDivisor) || 1);
  const safeNext = Math.max(1, Number(nextDivisor) || 1);

  return sourceRows.map((row) => {
    const currentVenda = Math.round(
      Number(row.venda !== undefined ? row.venda : row.boiAVenda) || 0
    );
    let nextRow = row;

    if (
      safePrev !== safeNext &&
      (!row.vendaReportQtyKg || row.vendaReportQtyKg <= 0) &&
      currentVenda > 0
    ) {
      nextRow = {
        ...row,
        vendaReportQtyKg: Number((currentVenda * safePrev).toFixed(2)),
      };
    }

    return recalculateRowOrderFormulas(nextRow, cutWeights, safeNext);
  });
}

export interface SheetFooterRealMetrics {
  effectiveDesossaWeight: number;
  basis: 'carcass' | 'piece';
  dianteiroPieceKg: number;
  traseiroPieceKg: number;
  coxaoPieceKg: number;
  alcatraoPieceKg: number;
  costelaPieceKg: number;
  camaraDianteiroKg: number;
  camaraTraseiroKg: number;
  camaraCoxaoKg: number;
  camaraAlcatraoKg: number;
  camaraCostelaGauchaKg: number;
  pedidoDianteiroKg: number;
  pedidoTraseiroKg: number;
  pedidoCoxaoKg: number;
  pedidoAlcatraoKg: number;
  pedidoAlcatraoRealKg: number;
  pedidoCostelaGauchaKg: number;
  pedidoCostelaRealKg: number;
  costelaCongKg: number;
  boiKg: number;
  vendaKg: number;
  sugestaoPedidoKg: number;
  pedidoFinalKg: number;
  pTransitoKg: number;
  bandaPedidoKg: number;
  totalOrderKg: number;
  totalGeralR$: number;
  boiCostKg: number;
}

/**
 * Calcula todos os totais reais em KG e R$ do rodapé da Planilha de Compras
 * respeitando estritamente o peso informado em "Desossa: Carcaça / Meia Carcaça" e os custos reais do ERP.
 */
export function calculateSheetFooterRealMetrics(
  rows: SheetRowData[],
  totals: ColumnTotals,
  yieldParams?: Partial<YieldParams> | null,
  basisOverride?: 'carcass' | 'piece'
): SheetFooterRealMetrics {
  const basis: 'carcass' | 'piece' = basisOverride || yieldParams?.basis || 'carcass';
  const effectiveDesossaWeight = getEffectiveDesossaCarcassWeight(
    yieldParams?.carcassWeight ?? 240,
    basis
  );

  const mesaPercents = {
    ...DEFAULT_MESA_CARCASS_PERCENTS,
    ...(yieldParams?.mesaCarcassPercents || {}),
  };

  const dianteiroPieceKg = Number((effectiveDesossaWeight * ((mesaPercents['BOI-DIANT'] ?? 39.0) / 100)).toFixed(2));
  const traseiroPieceKg = Number((effectiveDesossaWeight * ((mesaPercents['BOI-TRAS'] ?? 48.0) / 100)).toFixed(2));
  const coxaoPieceKg = Number((effectiveDesossaWeight * ((mesaPercents['BOI-COXAO'] ?? 30.0) / 100)).toFixed(2));
  const alcatraoPieceKg = Number((effectiveDesossaWeight * ((mesaPercents['BOI-ALCAT'] ?? 18.0) / 100)).toFixed(2));
  const costelaPieceKg = Number((effectiveDesossaWeight * ((mesaPercents['BOI-COST-GAU'] ?? 13.0) / 100)).toFixed(2));

  const camaraDianteiroKg = Math.round(totals.camaraDianteiro * dianteiroPieceKg);
  const camaraTraseiroKg = Math.round(totals.camaraTraseiro * traseiroPieceKg);
  const camaraCoxaoKg = Math.round(totals.camaraCoxao * coxaoPieceKg);
  const camaraAlcatraoKg = Math.round(totals.camaraAlcatrao * alcatraoPieceKg);
  const camaraCostelaGauchaKg = Math.round(totals.camaraCostelaGaucha * costelaPieceKg);

  const debonedDianteiroKg = Math.round(
    totals.paletaKg +
      totals.acemKg +
      totals.peitoKg +
      totals.musculoKg +
      totals.acemCaixaKg +
      totals.paletaCaixaKg +
      totals.peitoCaixaKg
  );
  const debonedCoxaoKg = Math.round(totals.chaKg + totals.patinhoKg + totals.lagartoRedondoKg + totals.lagartoPlanoKg);
  const debonedAlcatraoKg = Math.round(
    totals.alcatraKg +
      totals.contraFileKg +
      totals.picanhaKg +
      totals.fileMignonKg +
      totals.alcatraCaixaKg +
      totals.contraFileCaixaKg
  );

  const pedidoDianteiroKg = camaraDianteiroKg + debonedDianteiroKg;
  const pedidoTraseiroKg = camaraTraseiroKg;
  const pedidoCoxaoKg = camaraCoxaoKg + debonedCoxaoKg;
  const pedidoAlcatraoKg = camaraAlcatraoKg + debonedAlcatraoKg;
  const pedidoCostelaGauchaKg = camaraCostelaGauchaKg;

  const pedidoAlcatraoRealKg = Math.round((totals.pedidoAlcatraoReal || 0) * alcatraoPieceKg);
  const pedidoCostelaRealKg = Math.round((totals.pedidoCostelaReal || 0) * costelaPieceKg);
  const costelaCongKg = Math.round((totals.costelaCong || 0) * costelaPieceKg);

  const boiKg = Math.round(totals.boi * effectiveDesossaWeight);
  const vendaKg = Math.round(
    rows.reduce((sum, r) => {
      if (typeof r.vendaReportQtyKg === 'number' && r.vendaReportQtyKg > 0) {
        return sum + r.vendaReportQtyKg;
      }
      const rowVenda = Number(r.venda !== undefined ? r.venda : r.boiAVenda) || 0;
      return sum + rowVenda * effectiveDesossaWeight;
    }, 0)
  );
  const sugestaoPedidoKg = Math.round(totals.sugestaoPedido * effectiveDesossaWeight);
  const pedidoFinalKg = Math.round(totals.pedidoFinal * effectiveDesossaWeight);
  const pTransitoKg = Math.round(totals.pTransito * effectiveDesossaWeight);
  const bandaPedidoKg = Math.round((totals.bandaPedido || 0) * 36);

  const boiCostKg = yieldParams?.costPerKg && yieldParams.costPerKg > 0 ? yieldParams.costPerKg : 26.00;
  const alcatraoCostKg = yieldParams?.alcatraoCostKg && yieldParams.alcatraoCostKg > 0 ? yieldParams.alcatraoCostKg : 29.00;
  const costelaCostKg = yieldParams?.costelaCostKg && yieldParams.costelaCostKg > 0 ? yieldParams.costelaCostKg : 25.50;
  const bandaCostKg = yieldParams?.bandaCostKg && yieldParams.bandaCostKg > 0 ? yieldParams.bandaCostKg : 26.00;

  const totalOrderKg = pedidoFinalKg + pedidoAlcatraoRealKg + pedidoCostelaRealKg + bandaPedidoKg;
  const totalGeralR$ = Number(
    (
      pedidoFinalKg * boiCostKg +
      pedidoAlcatraoRealKg * alcatraoCostKg +
      pedidoCostelaRealKg * costelaCostKg +
      bandaPedidoKg * bandaCostKg
    ).toFixed(2)
  );

  return {
    effectiveDesossaWeight,
    basis,
    dianteiroPieceKg,
    traseiroPieceKg,
    coxaoPieceKg,
    alcatraoPieceKg,
    costelaPieceKg,
    camaraDianteiroKg,
    camaraTraseiroKg,
    camaraCoxaoKg,
    camaraAlcatraoKg,
    camaraCostelaGauchaKg,
    pedidoDianteiroKg,
    pedidoTraseiroKg,
    pedidoCoxaoKg,
    pedidoAlcatraoKg,
    pedidoAlcatraoRealKg,
    pedidoCostelaGauchaKg,
    pedidoCostelaRealKg,
    costelaCongKg,
    boiKg,
    vendaKg,
    sugestaoPedidoKg,
    pedidoFinalKg,
    pTransitoKg,
    bandaPedidoKg,
    totalOrderKg,
    totalGeralR$,
    boiCostKg,
  };
}

/**
 * Regras operacionais da PLANILHA DE COMPRA DE BOI DA DIREÇÃO DA EMPRESA v10.1:
 * - Cabeçalho: DADOS PARA A GERAÇÃO DE PEDIDO
 *   • Dianteiro: soma (Dianteiro de Peça Inteira Câmara + Tot. Diant de Balcão Desossa Dianteiro)
 *   • Traseiro: soma (Traseiro de Peça Inteira Câmara)
 *   • Coxão: soma (Coxão de Peça Inteira Câmara + Tot. Coxão de Balcão Desossa Traseiro)
 *   • Alcatrão: soma (Alcatrão de Peça Inteira Câmara + Tot. Alcatrão de Balcão / Câmara / Desossa)
 *   • Costela G: soma (Costela G de Peça Inteira Câmara)
 *   • Boi (Calc): somatório de (dianteiro + traseiro + coxão + alcatrão) dividido por 2
 *   • Sugestão: (venda – boi)
 *   • Pedido: quantidade pedida lançada pelo usuário
 * 
 * - Cabeçalho: BALCÃO / CÂMARA / DESOSSA (NOBRES / ALCATRÃO)
 *   • Filé Mignon kg: (filé mignon pç multiplicado pela quantidade da planilha de Detalhamento dos Cortes)
 *   • Picanha kg: (picanha pç multiplicado pela quantidade da planilha de Detalhamento dos Cortes)
 *   • Alcatra kg: (alcatra pç multiplicado pela quantidade da planilha de Detalhamento dos Cortes)
 *   • Contra Filé kg: (contra filé pç multiplicado pela quantidade da planilha de Detalhamento dos Cortes)
 *   • Total de Tot. Alcatrão: soma das colunas (filé mignon kg + alcatra kg + picanha kg + contra filé kg) dividido por 22
 * 
 * - Cabeçalho: BALCÃO DE DESOSSA (DIANTEIRO)
 *   • Paleta kg: (paleta pç multiplicado pela quantidade da planilha de Detalhamento dos Cortes)
 *   • Acém kg: (acém pç multiplicado pela quantidade da planilha de Detalhamento dos Cortes)
 *   • Peito kg: (peito pç multiplicado pela quantidade da planilha de Detalhamento dos Cortes)
 *   • Músculo kg: (músculo pç multiplicado pela quantidade da planilha de Detalhamento dos Cortes)
 *   • Total de Dianteiro: soma das colunas (paleta kg + acém kg + peito kg + músculo kg) dividido por 35
 * 
 * - Cabeçalho: BALCÃO DE DESOSSA (TRASEIRO)
 *   • Chã kg: (chã pç multiplicado pela quantidade da planilha de Detalhamento dos Cortes)
 *   • Patinho kg: (patinho pç multiplicado pela quantidade da planilha de Detalhamento dos Cortes)
 *   • Lagarto redondo kg: (lagarto redondo pç multiplicado pela quantidade da planilha de Detalhamento dos Cortes)
 *   • Lagarto plano kg: (lagarto plano pç multiplicado pela quantidade da planilha de Detalhamento dos Cortes)
 *   • Total de Coxão: soma das colunas (chã kg + patinho kg + lagarto plano kg + lagarto redondo kg) dividido por 35
 */
export function recalculateRowOrderFormulas(
  row: SheetRowData, 
  cutWeights: CutYieldWeights = DEFAULT_CUT_YIELD_WEIGHTS,
  desossaCarcassDivisor?: number
): SheetRowData {
  // 0. --- CARNE EM CAIXA (Alcatra/Contra Filé = 23kg/cx; Acém/Paleta/Peito = 25kg/cx) ---
  const alcatraCaixa = Math.round(Number(row.alcatraCaixa) || 0);
  const alcatraCaixaKg = Math.round(alcatraCaixa * BOX_MEAT_WEIGHTS_KG.alcatraCaixa);

  const contraFileCaixa = Math.round(Number(row.contraFileCaixa) || 0);
  const contraFileCaixaKg = Math.round(contraFileCaixa * BOX_MEAT_WEIGHTS_KG.contraFileCaixa);

  const acemCaixa = Math.round(Number(row.acemCaixa) || 0);
  const acemCaixaKg = Math.round(acemCaixa * BOX_MEAT_WEIGHTS_KG.acemCaixa);

  const paletaCaixa = Math.round(Number(row.paletaCaixa) || 0);
  const paletaCaixaKg = Math.round(paletaCaixa * BOX_MEAT_WEIGHTS_KG.paletaCaixa);

  const peitoCaixa = Math.round(Number(row.peitoCaixa) || 0);
  const peitoCaixaKg = Math.round(peitoCaixa * BOX_MEAT_WEIGHTS_KG.peitoCaixa);

  // 1. --- BALCAO / CAMARA / DESOSSA (NOBRES / ALCATRÃO) ---
  const fileMignonPecas = Number(
    row.fileMignon !== undefined ? row.fileMignon : (row.fileMignonPecas !== undefined ? row.fileMignonPecas : 0)
  ) || 0;
  const fileMignonKg = Math.round(fileMignonPecas * cutWeights.fileMignon);

  const picanhaPecas = Number(
    row.picanha !== undefined ? row.picanha : (row.picanhaPecas !== undefined ? row.picanhaPecas : 0)
  ) || 0;
  const picanhaKg = Math.round(picanhaPecas * cutWeights.picanha);

  const alcatraPecas = Number(
    row.alcatra !== undefined ? row.alcatra : (row.alcatraPecas !== undefined ? row.alcatraPecas : 0)
  ) || 0;
  const alcatraKg = Math.round(alcatraPecas * cutWeights.alcatra);

  const contraFilePecas = Number(
    row.contraFile !== undefined ? row.contraFile : (row.contraFilePecas !== undefined ? row.contraFilePecas : 0)
  ) || 0;
  const contraFileKg = Math.round(contraFilePecas * cutWeights.contraFile);

  // Na coluna total de “Tot. Alcatrão” é a soma das colunas (file mignon kg + alcatra kg + picanha kg + contra file kg + alcatra caixa kg + contra filé caixa kg) dividido por 22
  const sumAlcatraoKg = fileMignonKg + alcatraKg + picanhaKg + contraFileKg + alcatraCaixaKg + contraFileCaixaKg;
  const totalAlcatrao = Math.round(sumAlcatraoKg / 22);

  // 2. --- BALCAO DE DESOSSA (DIANTEIRO) ---
  const paletaPecas = Number(row.paletaPecas) || 0;
  const paletaKg = Math.round(paletaPecas * cutWeights.paleta);

  const acemPecas = Number(row.acemPecas) || 0;
  const acemKg = Math.round(acemPecas * cutWeights.acem);

  const peitoPecas = Number(row.peitoPecas) || 0;
  const peitoKg = Math.round(peitoPecas * cutWeights.peito);

  const musculoPecas = Number(row.musculoPecas) || 0;
  const musculoKg = Math.round(musculoPecas * cutWeights.musculo);

  // Coluna total de dianteiro é a soma das colunas (paleta kg + acem kg + peito kg + musculo kg + acem caixa kg + paleta caixa kg + peito caixa kg) dividido por 35
  const sumDianteiroKg = paletaKg + acemKg + peitoKg + musculoKg + acemCaixaKg + paletaCaixaKg + peitoCaixaKg;
  const totalDianteiro = Math.round(sumDianteiroKg / 35);

  // 3. --- BALCAO DE DESOSSA (TRASEIRO) ---
  const chaPecas = Number(row.chaPecas) || 0;
  const chaKg = Math.round(chaPecas * cutWeights.cha);

  const patinhoPecas = Number(row.patinhoPecas) || 0;
  const patinhoKg = Math.round(patinhoPecas * cutWeights.patinho);

  const lagartoRedondoPecas = Number(row.lagartoRedondoPecas) || 0;
  const lagartoRedondoKg = Math.round(lagartoRedondoPecas * cutWeights.lagartoRedondo);

  const lagartoPlanoPecas = Number(row.lagartoPlanoPecas) || 0;
  const lagartoPlanoKg = Math.round(lagartoPlanoPecas * cutWeights.lagartoPlano);

  // Coluna total de coxão é a soma das colunas (cha kg + patinho kg + lagarto plano kg + lagarto redondo kg) dividido por 35
  const sumCoxaoKg = chaKg + patinhoKg + lagartoPlanoKg + lagartoRedondoKg;
  const totalCoxao = Math.round(sumCoxaoKg / 35);

  // 4. --- PEÇA INTEIRA CÂMARA ---
  const camaraDianteiro = Math.round(Number(row.camaraDianteiro) || 0);
  const camaraTraseiro = Math.round(Number(row.camaraTraseiro) || 0);
  const camaraCoxao = Math.round(Number(row.camaraCoxao) || 0);
  const camaraAlcatrao = Math.round(Number(row.camaraAlcatrao) || 0);
  const camaraCostelaGaucha = Math.round(Number(row.camaraCostelaGaucha) || 0);
  const somaDoTraseiro = Math.round(camaraTraseiro + camaraCoxao + camaraAlcatrao);

  // 5. --- DADOS PARA A GERAÇÃO DE PEDIDO ---
  // Dianteiro: soma (Dianteiro Câmara + Tot. Diant. Desossa)
  const pedidoDianteiro = Math.round(camaraDianteiro + totalDianteiro);

  // Traseiro: soma (Traseiro Câmara)
  const pedidoTraseiro = Math.round(camaraTraseiro);

  // Coxão: soma (Coxão Câmara + Tot. Coxão Desossa)
  const pedidoCoxao = Math.round(camaraCoxao + totalCoxao);

  // Alcatrão: soma (Alcatrão Câmara + Tot. Alcatrão Balcão/Desossa)
  const pedidoAlcatrao = Math.round(camaraAlcatrao + totalAlcatrao);

  // Costela G: soma (Costela G Câmara)
  const pedidoCostelaGaucha = Math.round(camaraCostelaGaucha);

  // Coluna Boi: somatório de (dianteiro + traseiro + coxão + alcatrão) dividido por 2
  const boi = Math.round((pedidoDianteiro + pedidoTraseiro + pedidoCoxao + pedidoAlcatrao) / 2);
  
  // Coluna Venda: se houver QTDE base do relatório e divisor de Desossa ativo, recalcula dinamicamente (QTDE ÷ Desossa Carcaça) arredondado
  const hasReportQtyBase =
    typeof desossaCarcassDivisor === 'number' &&
    desossaCarcassDivisor > 0 &&
    typeof row.vendaReportQtyKg === 'number' &&
    row.vendaReportQtyKg > 0;
  const venda = hasReportQtyBase
    ? Math.round(row.vendaReportQtyKg! / desossaCarcassDivisor!)
    : Math.round(Number(row.venda !== undefined ? row.venda : row.boiAVenda) || 0);
  // Coluna Sugestão: (venda – boi)
  const sugestaoPedido = Math.round(venda - boi);

  // Coluna "Pedido" para o usuário adicionar a quantidade pedida (assume a quantidade real lançada)
  const pedidoFinal = row.pedidoFinal !== undefined 
    ? Math.round(Number(row.pedidoFinal)) 
    : 0;

  // 6. --- CÂMARA / BALCÃO E DESOSSA (SUÍNO / BANDA) ---
  // Na coluna de Banda kg: banda pç multiplicado por 36
  const bandaPecas = Math.round(Number(row.bandaPecas) || 0);
  const bandaKg = Math.round(bandaPecas * 36);
  const bandaVenda = Math.round(Number(row.bandaVenda !== undefined ? row.bandaVenda : (row.vendaSuino !== undefined ? row.vendaSuino : 0)) || 0);
  // A coluna de sugestão: banda pç menos venda
  const bandaSugestao = Math.round(bandaPecas - bandaVenda);
  const bandaPedido = Math.round(Number(row.bandaPedido !== undefined ? row.bandaPedido : (row.pedidoSuino !== undefined ? row.pedidoSuino : 0)) || 0);
  const costelaSuinaPecas = Math.round(Number(row.costelaSuinaPecas) || 0);
  const pernilPecas = Math.round(Number(row.pernilPecas) || 0);

  return {
    ...row,
    // DADOS PARA A GERAÇÃO DE PEDIDO
    pedidoDianteiro,
    pedidoTraseiro,
    pedidoCoxao,
    pedidoAlcatrao,
    pedidoAlcatraoReal: Math.round(Number(row.pedidoAlcatraoReal || 0)),
    pedidoCostelaGaucha,
    pedidoCostelaReal: Math.round(Number(row.pedidoCostelaReal || 0)),
    venda,
    boiAVenda: venda,
    boi,
    sugestaoPedido,
    pedidoFinal,
    pTransito: Math.round(Number(row.pTransito) || 0),

    // PEÇA INTEIRA CÂMARA
    camaraDianteiro,
    camaraTraseiro,
    camaraCoxao,
    camaraAlcatrao,
    somaDoTraseiro,
    camaraCostelaGaucha,

    // BALCÃO / CÂMARA / DESOSSA (NOBRES)
    alcatra: alcatraPecas,
    alcatraPecas,
    alcatraKg,
    contraFile: contraFilePecas,
    contraFilePecas,
    contraFileKg,
    costelaCong: Math.round(Number(row.costelaCong) || 0),
    totalAlcatrao,
    picanha: picanhaPecas,
    picanhaPecas,
    picanhaKg,
    fileMignon: fileMignonPecas,
    fileMignonPecas,
    fileMignonKg,

    // BALCÃO DE DESOSSA (DIANTEIRO)
    paletaPecas,
    paletaKg,
    acemPecas,
    acemKg,
    peitoPecas,
    peitoKg,
    musculoPecas,
    musculoKg,
    totalDianteiro,

    // BALCÃO DE DESOSSA (TRASEIRO)
    chaPecas,
    chaKg,
    patinhoPecas,
    patinhoKg,
    lagartoRedondoPecas,
    lagartoRedondoKg,
    lagartoPlanoPecas,
    lagartoPlanoKg,
    totalCoxao,

    // CARNE EM CAIXA
    alcatraCaixa,
    alcatraCaixaKg,
    contraFileCaixa,
    contraFileCaixaKg,
    acemCaixa,
    acemCaixaKg,
    paletaCaixa,
    paletaCaixaKg,
    peitoCaixa,
    peitoCaixaKg,

    // CÂMARA / BALCÃO E DESOSSA (SUÍNO / BANDA)
    bandaKg,
    bandaPecas,
    bandaVenda,
    vendaSuino: bandaVenda,
    bandaSugestao,
    bandaPedido,
    pedidoSuino: bandaPedido,
    costelaSuinaPecas,
    pernilPecas,
  };
}

/**
 * Cálculo oficial das margens
 */
export function calculateMarginOnCost(sellingPrice: number, costPrice: number): number {
  if (costPrice <= 0) return 0;
  return ((sellingPrice - costPrice) / costPrice) * 100;
}

export function calculateMarginOnSale(sellingPrice: number, costPrice: number): number {
  if (sellingPrice <= 0) return 0;
  return ((sellingPrice - costPrice) / sellingPrice) * 100;
}

/**
 * Conversão Arroba (@) para Kg
 * 1 Arroba bovina no frigorífico comercial = 15 kg de carcaça
 */
export function arrobaToKg(arrobaPrice: number): number {
  return arrobaPrice / 15;
}

export function kgToArroba(kgPrice: number): number {
  return kgPrice * 15;
}

/**
 * Definição dos Cortes Reais da Base de Dados do Boi (GAPP - PATRICK PESSOA)
 */
export interface RealBeefYieldResult {
  cuts: YieldAnalysisCuts[];
  primaryMesas: PrimaryDesmembramentoMesa[];
  totalCleanMeatKg: number;
  totalWasteKg: number;
  breakagePercent: number; // % de quebra total padrão (padrão 25.0%, faixa 20% a 30%)
  cleanMeatYieldPercent: number; // % de aproveitamento de carne limpa (ex: 75.0%)
  breakageMultiplier: number; // Multiplicador de quebra (ex: 1.3333)
  baseCleanMeatCostPerKg: number; // Custo base varejo pela quebra (sem graxaria): R$ 26,00 / 0,75 = R$ 34,67/kg
  graxariaDiscountPerKg: number; // Abatimento auxiliar da graxaria: R$ 0,62/kg
  netCleanMeatCostPerKg: number; // Custo efetivo com graxaria auxiliar: R$ 34,04/kg
  effectiveCleanMeatCostPerKg: number; // Custo efetivo vigente conforme modo ativo
  costFormationMode: 'VAREJO_PADRAO' | 'COM_GRAXARIA_AUXILIAR';
  totalRevenue: number;
  totalCost: number;
  grossProfit: number;
  globalMarginSalePercent: number;
  globalMarginCostPercent: number;
  wasteRevenue: number;
  fatRevenue: number;
  boneRevenue: number;
  isRealDatabase: boolean;
}

export const DEFAULT_MESA_CARCASS_PERCENTS: Record<string, number> = {
  'BOI-DIANT': 39.0,
  'BOI-TRAS': 48.0,
  'BOI-COXAO': 30.0,
  'BOI-ALCAT': 18.0,
  'BOI-COST-GAU': 13.0
};

export const DEFAULT_MESA_COST_FACTORS: Record<string, number> = {
  'BOI-DIANT': 0.810,
  'BOI-TRAS': 1.246,
  'BOI-COXAO': 1.160,
  'BOI-ALCAT': 1.390,
  'BOI-COST-GAU': 0.730
};

export const DEFAULT_MESA_PROFIT_MARGINS: Record<string, number> = {
  'BOI-DIANT': 25.0,
  'BOI-TRAS': 30.0,
  'BOI-COXAO': 28.0,
  'BOI-ALCAT': 34.0,
  'BOI-COST-GAU': 22.0
};

/**
 * Apuração Técnica REAL de Rendimento e Desossa do Boi
 * Integração 100% direta com a Base de Dados Oficial de Produtos (ERP) e Lotes de Compra.
 * Considera a quebra técnica padrão do varejo supermercadista (20% a 30%, padrão 25%)
 * para formação do custo efetivo da carne limpa, com a graxaria atuando como crédito auxiliar.
 */
export function calculateRealBeefYield(
  carcassWeightKg: number,
  costPerKg: number,
  productsCatalog?: Product[],
  fatSalePriceKg: number = 4.85,
  boneSalePriceKg: number = 0.90,
  targetGlobalMarginSalePercent: number = 28,
  breakagePercent: number = 25.0,
  costFormationMode: 'VAREJO_PADRAO' | 'COM_GRAXARIA_AUXILIAR' = 'VAREJO_PADRAO',
  customMesaCarcassPercents?: Record<string, number>,
  customMesaCostFactors?: Record<string, number>,
  customMesaProfitMargins?: Record<string, number>
): RealBeefYieldResult {
  const catalog = (productsCatalog && productsCatalog.length > 0) ? productsCatalog : INITIAL_PRODUCTS;
  const findProduct = (code: string) => catalog.find(p => p.code === code);

  // Validação da faixa de quebra técnica do varejo (20% a 30%, padrão 25%)
  const clampedBreakage = Math.max(15, Math.min(35, breakagePercent || 25.0));
  const cleanMeatYieldPercent = Number((100 - clampedBreakage).toFixed(2)); // Padrão: 75.0%
  const breakageMultiplier = Number((100 / cleanMeatYieldPercent).toFixed(4)); // Padrão: 1.3333 (+33.33%)
  const breakageRatio = breakageMultiplier / (100 / 75.0);

  // Distribuição Zootécnica Canônica dos Cortes na Carne Limpa (soma base = 75.0% da carcaça)
  const baseScaleFactor = cleanMeatYieldPercent / 75.0;

  // Subprodutos da Quebra Técnica:
  // Sebo: ~6.5% | Quebra/Evaporação: ~1.5% | Osso: restante da quebra (ex: 25 - 6.5 - 1.5 = 17.0%)
  const fatYieldPercent = 6.5;
  const evaporationYieldPercent = 1.5;
  const boneYieldPercent = Math.max(0, clampedBreakage - fatYieldPercent - evaporationYieldPercent);

  // =========================================================================
  // 1. PARÂMETROS DAS MESAS DE DESMEMBRAMENTO PRIMÁRIO (PEÇAS INTEIRAS)
  // =========================================================================
  const primaryMesasDefinitions = [
    {
      id: 'BOI-DIANT',
      code: 'BOI-DIANT',
      name: 'Peça Dianteiro c/ Osso (Mesa Dianteiro)',
      alias: 'PEÇA DIANTEIRO' as const,
      carcassPercent: (customMesaCarcassPercents && customMesaCarcassPercents['BOI-DIANT'] !== undefined) 
        ? customMesaCarcassPercents['BOI-DIANT'] 
        : 39.0, // 39% da carcaça do boi casado
      marketCostFactor: (customMesaCostFactors && customMesaCostFactors['BOI-DIANT'] !== undefined) 
        ? customMesaCostFactors['BOI-DIANT'] 
        : 0.81, // 81.0% do custo do boi casado no atacado
      derivedCutCodes: ['COR-PALETA', 'COR-ACEM', 'COR-PEITO', 'COR-MUSCULO'],
      derivedCutNames: ['Paleta Desossada', 'Acém', 'Peito Bovino', 'Músculo Dianteiro'],
      description: 'Mesa do Dianteiro: Desossa de Paleta, Acém, Peito e Músculo do Dianteiro'
    },
    {
      id: 'BOI-TRAS',
      code: 'BOI-TRAS',
      name: 'Peça Traseiro c/ Osso (Serrote / Traseiro Especial)',
      alias: 'PEÇA TRAZEIRO' as const,
      carcassPercent: (customMesaCarcassPercents && customMesaCarcassPercents['BOI-TRAS'] !== undefined) 
        ? customMesaCarcassPercents['BOI-TRAS'] 
        : 48.0, // 48% da carcaça do boi casado
      marketCostFactor: (customMesaCostFactors && customMesaCostFactors['BOI-TRAS'] !== undefined) 
        ? customMesaCostFactors['BOI-TRAS'] 
        : 1.246, // 124.6% do custo do boi casado (ponderação Traseiro Alto + Perna)
      derivedCutCodes: ['COR-PICANHA', 'COR-MIGNON', 'COR-CONTRA', 'COR-ALCATRA', 'COR-CHA', 'COR-PATINHO', 'COR-LAG-RED', 'COR-LAG-PLA'],
      derivedCutNames: ['Picanha', 'Filé Mignon', 'Contra Filé', 'Alcatra c/ Maminha', 'Coxão Mole', 'Patinho', 'Lagarto Redondo', 'Coxão Duro'],
      description: 'Mesa do Traseiro Especial: Cortes nobres de lombo e perna (Alcatrão + Coxão)'
    },
    {
      id: 'BOI-COXAO',
      code: 'BOI-COXAO',
      name: 'Peça Coxão Completo (Mesa de Coxão / Perna)',
      alias: 'PEÇA COXAO' as const,
      carcassPercent: (customMesaCarcassPercents && customMesaCarcassPercents['BOI-COXAO'] !== undefined) 
        ? customMesaCarcassPercents['BOI-COXAO'] 
        : 30.0, // 30% da carcaça do boi casado (62.5% do Traseiro Especial)
      marketCostFactor: (customMesaCostFactors && customMesaCostFactors['BOI-COXAO'] !== undefined) 
        ? customMesaCostFactors['BOI-COXAO'] 
        : 1.16, // 116.0% do custo do boi casado
      derivedCutCodes: ['COR-CHA', 'COR-PATINHO', 'COR-LAG-RED', 'COR-LAG-PLA'],
      derivedCutNames: ['Chã de Dentro (Coxão Mole)', 'Patinho', 'Lagarto Redondo', 'Lagarto Plano (Coxão Duro)'],
      description: 'Mesa de Coxão: Chã de Dentro, Chã de Fora, Patinho e Lagarto'
    },
    {
      id: 'BOI-ALCAT',
      code: 'BOI-ALCAT',
      name: 'Peça Alcatrão c/ Osso (Mesa de Alcatrão / Traseiro Alto)',
      alias: 'PEÇA ALCATRAO' as const,
      carcassPercent: (customMesaCarcassPercents && customMesaCarcassPercents['BOI-ALCAT'] !== undefined) 
        ? customMesaCarcassPercents['BOI-ALCAT'] 
        : 18.0, // 18% da carcaça do boi casado (37.5% do Traseiro Especial)
      marketCostFactor: (customMesaCostFactors && customMesaCostFactors['BOI-ALCAT'] !== undefined) 
        ? customMesaCostFactors['BOI-ALCAT'] 
        : 1.39, // 139.0% do custo do boi casado
      derivedCutCodes: ['COR-PICANHA', 'COR-MIGNON', 'COR-CONTRA', 'COR-ALCATRA'],
      derivedCutNames: ['Picanha', 'Filé Mignon', 'Contra Filé', 'Alcatra c/ Maminha'],
      description: 'Mesa de Alcatrão: Cortes nobres de grelha (Picanha, Filé Mignon, Alcatra e Contra Filé)'
    },
    {
      id: 'BOI-COST-GAU',
      code: 'BOI-COST-GAU',
      name: 'Costela Gaúcha / Ponta de Agulha',
      alias: 'PONTA DE AGULHA' as const,
      carcassPercent: (customMesaCarcassPercents && customMesaCarcassPercents['BOI-COST-GAU'] !== undefined) 
        ? customMesaCarcassPercents['BOI-COST-GAU'] 
        : 13.0, // 13% da carcaça do boi casado
      marketCostFactor: (customMesaCostFactors && customMesaCostFactors['BOI-COST-GAU'] !== undefined) 
        ? customMesaCostFactors['BOI-COST-GAU'] 
        : 0.73, // 73.0% do custo do boi casado
      derivedCutCodes: ['COR-COST-CONG'],
      derivedCutNames: ['Costela Gaúcha'],
      description: 'Ponta de Agulha: Costela Gaúcha com osso e entrecosto'
    }
  ];

  // Mapa rápido de proporção de % Carcaça de cada Mesa frente ao padrão zootécnico
  const mesaCarcassRatios: Record<string, number> = {};
  primaryMesasDefinitions.forEach(def => {
    const basePct = DEFAULT_MESA_CARCASS_PERCENTS[def.code] || def.carcassPercent;
    mesaCarcassRatios[def.code] = basePct > 0 ? def.carcassPercent / basePct : 1.0;
  });

  // Se o usuário alterou o Traseiro Especial (BOI-TRAS), propaga proporcionalmente para as mesas filhas do Traseiro
  const trasCarcassRatio = mesaCarcassRatios['BOI-TRAS'] || 1.0;
  const trasFactorRatio = ((customMesaCostFactors && customMesaCostFactors['BOI-TRAS'] !== undefined)
    ? customMesaCostFactors['BOI-TRAS']
    : DEFAULT_MESA_COST_FACTORS['BOI-TRAS']) / DEFAULT_MESA_COST_FACTORS['BOI-TRAS'];
  const trasMargin = (customMesaProfitMargins && customMesaProfitMargins['BOI-TRAS'] !== undefined)
    ? customMesaProfitMargins['BOI-TRAS']
    : DEFAULT_MESA_PROFIT_MARGINS['BOI-TRAS'];
  const trasMarginCostRatio = (1 - trasMargin / 100) / (1 - DEFAULT_MESA_PROFIT_MARGINS['BOI-TRAS'] / 100);

  const realCutDefinitions: {
    code?: string;
    name: string;
    category: YieldAnalysisCuts['category'];
    defaultPercent: number;
    fallbackSellingPrice: number;
    parentMesaCode?: string;
    parentMesaName?: string;
    isWaste?: boolean;
  }[] = [
    // Mesa Alcatrão / Traseiro Nobre (~16.2% com quebra 25%)
    { code: 'COR-PICANHA', name: 'Picanha', category: 'NOBRE', defaultPercent: 1.5 * baseScaleFactor, fallbackSellingPrice: 79.90, parentMesaCode: 'BOI-ALCAT', parentMesaName: 'PEÇA ALCATRAO' },
    { code: 'COR-MIGNON', name: 'Filé Mignon', category: 'NOBRE', defaultPercent: 1.7 * baseScaleFactor, fallbackSellingPrice: 74.90, parentMesaCode: 'BOI-ALCAT', parentMesaName: 'PEÇA ALCATRAO' },
    { code: 'COR-CONTRA', name: 'Contra Filé', category: 'NOBRE', defaultPercent: 6.8 * baseScaleFactor, fallbackSellingPrice: 54.90, parentMesaCode: 'BOI-ALCAT', parentMesaName: 'PEÇA ALCATRAO' },
    { code: 'COR-ALCATRA', name: 'Alcatra c/ Maminha', category: 'NOBRE', defaultPercent: 6.2 * baseScaleFactor, fallbackSellingPrice: 52.90, parentMesaCode: 'BOI-ALCAT', parentMesaName: 'PEÇA ALCATRAO' },
    // Mesa Coxão (~23.0% com quebra 25%)
    { code: 'COR-CHA', name: 'Chã de Dentro (Coxão Mole)', category: 'COXAO', defaultPercent: 8.3 * baseScaleFactor, fallbackSellingPrice: 42.90, parentMesaCode: 'BOI-COXAO', parentMesaName: 'PEÇA COXAO' },
    { code: 'COR-PATINHO', name: 'Patinho', category: 'COXAO', defaultPercent: 6.4 * baseScaleFactor, fallbackSellingPrice: 43.90, parentMesaCode: 'BOI-COXAO', parentMesaName: 'PEÇA COXAO' },
    { code: 'COR-LAG-RED', name: 'Lagarto Redondo', category: 'COXAO', defaultPercent: 2.9 * baseScaleFactor, fallbackSellingPrice: 42.50, parentMesaCode: 'BOI-COXAO', parentMesaName: 'PEÇA COXAO' },
    { code: 'COR-LAG-PLA', name: 'Lagarto Plano (Coxão Duro)', category: 'COXAO', defaultPercent: 5.4 * baseScaleFactor, fallbackSellingPrice: 41.90, parentMesaCode: 'BOI-COXAO', parentMesaName: 'PEÇA COXAO' },
    // Mesa Dianteiro (~30.0% com quebra 25%)
    { code: 'COR-PALETA', name: 'Paleta Desossada', category: 'SEGUNDA', defaultPercent: 8.8 * baseScaleFactor, fallbackSellingPrice: 35.90, parentMesaCode: 'BOI-DIANT', parentMesaName: 'PEÇA DIANTEIRO' },
    { code: 'COR-ACEM', name: 'Acém', category: 'SEGUNDA', defaultPercent: 10.8 * baseScaleFactor, fallbackSellingPrice: 33.90, parentMesaCode: 'BOI-DIANT', parentMesaName: 'PEÇA DIANTEIRO' },
    { code: 'COR-PEITO', name: 'Peito Bovino', category: 'SEGUNDA', defaultPercent: 5.9 * baseScaleFactor, fallbackSellingPrice: 32.90, parentMesaCode: 'BOI-DIANT', parentMesaName: 'PEÇA DIANTEIRO' },
    { code: 'COR-MUSCULO', name: 'Músculo', category: 'SEGUNDA', defaultPercent: 4.4 * baseScaleFactor, fallbackSellingPrice: 33.50, parentMesaCode: 'BOI-DIANT', parentMesaName: 'PEÇA DIANTEIRO' },
    // Costela / Ponta de Agulha (~5.7% com quebra 25%)
    { code: 'COR-COST-CONG', name: 'Costela Gaúcha', category: 'COSTELA', defaultPercent: 5.7 * baseScaleFactor, fallbackSellingPrice: 34.90, parentMesaCode: 'BOI-COST-GAU', parentMesaName: 'PONTA DE AGULHA' },
    // Descarte & Subprodutos de Graxaria (Quebra Técnica Padrão 25.0%)
    { code: 'SUB-SEBO', name: 'Sebo / Gordura Industrial', category: 'DESCARTE', defaultPercent: fatYieldPercent, fallbackSellingPrice: fatSalePriceKg || 4.85, isWaste: true },
    { code: 'SUB-OSSO', name: 'Osso para Graxaria / Rendering', category: 'DESCARTE', defaultPercent: boneYieldPercent, fallbackSellingPrice: boneSalePriceKg || 0.90, isWaste: true },
    { name: 'Quebra de Desossa / Evaporação', category: 'DESCARTE', defaultPercent: evaporationYieldPercent, fallbackSellingPrice: 0, isWaste: true }
  ];

  const totalCarcassCost = carcassWeightKg * costPerKg;
  let totalWasteKg = 0;
  let wasteRevenue = 0;
  let fatRevenue = 0;
  let boneRevenue = 0;
  let totalCleanMeatKg = 0;

  // Busca de preços reais e rendimento zootécnico cadastrado na base de dados
  const resolvedSpecs = realCutDefinitions.map(def => {
    let sellingPriceKg = def.fallbackSellingPrice;
    const parentRatio = def.parentMesaCode ? (mesaCarcassRatios[def.parentMesaCode] || 1.0) : 1.0;
    let yieldPercent = Number((def.defaultPercent * parentRatio).toFixed(2));

    if (def.code) {
      const prod = findProduct(def.code);
      if (prod) {
        if (prod.sellingPriceKg && prod.sellingPriceKg > 0) {
          sellingPriceKg = prod.sellingPriceKg;
        }
      }
    }

    // Para subprodutos, prioriza o valor de graxaria configurado ou cadastrado
    if (def.code === 'SUB-SEBO' && fatSalePriceKg > 0) {
      sellingPriceKg = fatSalePriceKg;
    }
    if (def.code === 'SUB-OSSO' && boneSalePriceKg > 0) {
      sellingPriceKg = boneSalePriceKg;
    }

    const weightKg = Number(((carcassWeightKg * yieldPercent) / 100).toFixed(2));

    if (def.isWaste) {
      totalWasteKg += weightKg;
      if (def.name.includes('Sebo')) {
        const rev = weightKg * sellingPriceKg;
        wasteRevenue += rev;
        fatRevenue += rev;
      }
      if (def.name.includes('Osso')) {
        const rev = weightKg * sellingPriceKg;
        wasteRevenue += rev;
        boneRevenue += rev;
      }
    } else {
      totalCleanMeatKg += weightKg;
    }

    return {
      ...def,
      yieldPercent,
      weightKg,
      sellingPriceKg
    };
  });

  // 1. Custo Base Varejo (Formação Padrão pela Quebra Técnica de 25%)
  const baseCleanMeatCostPerKg = totalCleanMeatKg > 0 
    ? Number((totalCarcassCost / totalCleanMeatKg).toFixed(2)) 
    : Number((costPerKg * breakageMultiplier).toFixed(2));

  // 2. Abatimento / Crédito Auxiliar da Graxaria por kg de Carne Limpa
  const graxariaDiscountPerKg = totalCleanMeatKg > 0 
    ? Number((wasteRevenue / totalCleanMeatKg).toFixed(2)) 
    : 0;

  // 3. Custo Efetivo Líquido com Graxaria Auxiliar
  const netCleanCost = totalCarcassCost - wasteRevenue;
  const netCleanMeatCostPerKg = totalCleanMeatKg > 0 
    ? Number((netCleanCost / totalCleanMeatKg).toFixed(2)) 
    : costPerKg;

  // Custo ativo conforme o modo selecionado
  const effectiveCleanMeatCostPerKg = costFormationMode === 'COM_GRAXARIA_AUXILIAR' 
    ? netCleanMeatCostPerKg 
    : baseCleanMeatCostPerKg;

  // Custo base efetivo do kg do boi (considerando abatimento de graxaria se ativo)
  const effectiveBoiCostKg = costFormationMode === 'COM_GRAXARIA_AUXILIAR'
    ? Math.max(0.01, netCleanCost / Math.max(1, carcassWeightKg))
    : costPerKg;

  // Faturamento bruto total da carne limpa apurado com os preços reais do catálogo
  const cleanMeatRevenue = resolvedSpecs
    .filter(s => !s.isWaste)
    .reduce((acc, s) => acc + (s.weightKg * s.sellingPriceKg), 0);

  // =========================================================================
  // 2. APURAÇÃO DAS MESAS PRIMÁRIAS (COM % CARCAÇA E FATOR PARIDADE DINÂMICOS)
  // =========================================================================
  const primaryMesas: PrimaryDesmembramentoMesa[] = primaryMesasDefinitions.map(def => {
    const carcassRatio = mesaCarcassRatios[def.code] || 1.0;
    // O Custo Analítico / Equalizado da Peça Primária reflete Custo Boi, Fator Paridade, % Carcaça e Quebra
    const calculatedCostKg = Number((effectiveBoiCostKg * def.marketCostFactor * carcassRatio * breakageRatio).toFixed(2));
    const weightKg = Number(((carcassWeightKg * def.carcassPercent) / 100).toFixed(2));
    const totalCostR$ = Number((weightKg * calculatedCostKg).toFixed(2));

    const prod = findProduct(def.code);
    const sellingPriceKg = (prod && prod.sellingPriceKg && prod.sellingPriceKg > 0) 
      ? prod.sellingPriceKg 
      : Number((calculatedCostKg * 1.28).toFixed(2));

    // Soma os cortes derivados que saem dessa mesa
    const derivedSpecs = resolvedSpecs.filter(s => def.derivedCutCodes.includes(s.code || ''));
    const derivedCleanWeightKg = Number(derivedSpecs.reduce((sum, s) => sum + s.weightKg, 0).toFixed(2));
    const derivedRevenueR$ = Number(derivedSpecs.reduce((sum, s) => sum + (s.weightKg * s.sellingPriceKg), 0).toFixed(2));
    const averageDerivedPriceKg = derivedCleanWeightKg > 0 ? Number((derivedRevenueR$ / derivedCleanWeightKg).toFixed(2)) : 0;

    const marginOnCostPercent = calculatedCostKg > 0
      ? Number((((averageDerivedPriceKg - calculatedCostKg) / calculatedCostKg) * 100).toFixed(1))
      : 0;
    const marginOnSalePercent = averageDerivedPriceKg > 0
      ? Number((((averageDerivedPriceKg - calculatedCostKg) / averageDerivedPriceKg) * 100).toFixed(1))
      : 0;

    return {
      id: def.id,
      code: def.code,
      name: def.name,
      alias: def.alias,
      carcassPercent: def.carcassPercent,
      marketCostFactor: def.marketCostFactor,
      calculatedCostKg,
      weightKg,
      totalCostR$,
      sellingPriceKg,
      averageDerivedPriceKg,
      derivedCleanWeightKg,
      derivedRevenueR$,
      marginOnCostPercent,
      marginOnSalePercent,
      derivedCutCodes: def.derivedCutCodes,
      derivedCutNames: def.derivedCutNames,
      description: def.description
    };
  });

  // Fatores de conversão de desossa limpa de cada mesa para equalização analítica dos cortes filhos
  const mesaCleanYieldFactors: Record<string, number> = {
    'BOI-ALCAT': 1.05,
    'BOI-COXAO': 1.02,
    'BOI-DIANT': 1.12,
    'BOI-COST-GAU': 1.15
  };

  // =========================================================================
  // 3. EQUALIZAÇÃO CONTÁBIL DOS CORTES DERIVADOS VINCULADA ÀS MESAS PRIMÁRIAS
  // Sempre que % Carcaça, Fator Paridade, Rentabilidade s/ Venda ou Custo Boi
  // mudarem na Tabela Técnica, o Custo Equalizado (costPriceKg) de TODOS os
  // cortes derivados atualiza instantaneamente!
  // =========================================================================
  const standardCuts: YieldAnalysisCuts[] = resolvedSpecs.map(spec => {
    let costPriceKg = 0;
    const revenueR$ = Number((spec.weightKg * spec.sellingPriceKg).toFixed(2));

    if (spec.isWaste) {
      costPriceKg = spec.sellingPriceKg; // Custo residual de recuperação
    } else {
      const parentCode = spec.parentMesaCode || 'BOI-DIANT';
      const parentMesa = primaryMesas.find(m => m.code === parentCode);

      if (parentMesa) {
        // Índice de valor comercial do corte dentro da sua própria Mesa Primária
        const valueIndex = parentMesa.averageDerivedPriceKg > 0
          ? spec.sellingPriceKg / parentMesa.averageDerivedPriceKg
          : 1.0;

        // Impacto da Rentabilidade s/ Venda configurada na Tabela Técnica para esta Mesa
        const defaultMarg = Math.min(95, Math.max(0, DEFAULT_MESA_PROFIT_MARGINS[parentCode] || 28.0));
        const rawActiveMarg = (customMesaProfitMargins && customMesaProfitMargins[parentCode] !== undefined)
          ? Number(customMesaProfitMargins[parentCode])
          : defaultMarg;
        const activeMarg = Number.isFinite(rawActiveMarg) ? Math.min(95, Math.max(0, rawActiveMarg)) : defaultMarg;
        const marginCostRatio = (1 - activeMarg / 100) / Math.max(0.05, 1 - defaultMarg / 100);

        // Se o corte pertence ao Traseiro (Alcatrão ou Coxão), também reflete ajustes feitos na Peça Traseiro (BOI-TRAS)
        const isTraseiroCut = parentCode === 'BOI-ALCAT' || parentCode === 'BOI-COXAO';
        const trasAdjustment = isTraseiroCut ? (trasCarcassRatio * trasFactorRatio * trasMarginCostRatio) : 1.0;

        const cleanFactor = mesaCleanYieldFactors[parentCode] || 1.05;

        costPriceKg = Number(
          (parentMesa.calculatedCostKg * cleanFactor * valueIndex * marginCostRatio * trasAdjustment).toFixed(2)
        );
      } else {
        const activeCostToAllocate = costFormationMode === 'COM_GRAXARIA_AUXILIAR' ? netCleanCost : totalCarcassCost;
        const valueRatio = cleanMeatRevenue > 0 ? revenueR$ / cleanMeatRevenue : spec.weightKg / totalCleanMeatKg;
        const allocatedTotalCost = valueRatio * activeCostToAllocate;
        costPriceKg = spec.weightKg > 0 ? Number((allocatedTotalCost / spec.weightKg).toFixed(2)) : 0;
      }
    }

    const marginOnCostPercent = costPriceKg > 0
      ? Number((((spec.sellingPriceKg - costPriceKg) / costPriceKg) * 100).toFixed(1))
      : 0;
    const marginOnSalePercent = spec.sellingPriceKg > 0
      ? Number((((spec.sellingPriceKg - costPriceKg) / spec.sellingPriceKg) * 100).toFixed(1))
      : 0;

    return {
      productCode: spec.code,
      name: spec.name,
      category: spec.category,
      weightKg: spec.weightKg,
      yieldPercent: spec.yieldPercent,
      costPriceKg,
      sellingPriceKg: spec.sellingPriceKg,
      revenueR$,
      marginOnCostPercent,
      marginOnSalePercent,
      isWaste: spec.isWaste,
      isPrimaryPiece: false,
      parentMesaCode: spec.parentMesaCode,
      parentMesaName: spec.parentMesaName
    };
  });

  // Linhas das 5 Mesas / Peças Primárias para inclusão direta no topo da tabela de apuração
  const primaryPieceCuts: YieldAnalysisCuts[] = primaryMesas.map(mesa => {
    const defaultMarg = Math.min(95, Math.max(0, DEFAULT_MESA_PROFIT_MARGINS[mesa.code] || 28.0));
    const rawActiveMarg = (customMesaProfitMargins && customMesaProfitMargins[mesa.code] !== undefined)
      ? Number(customMesaProfitMargins[mesa.code])
      : defaultMarg;
    const activeMarg = Number.isFinite(rawActiveMarg) ? Math.min(95, Math.max(0, rawActiveMarg)) : defaultMarg;
    const marginCostRatio = (1 - activeMarg / 100) / Math.max(0.05, 1 - defaultMarg / 100);

    // O Custo Equalizado da Peça Primária na tabela de detalhamento reflete % Carcaça, Fator Paridade e Rentabilidade
    const equalizedPieceCostKg = Number((mesa.calculatedCostKg * marginCostRatio).toFixed(2));

    return {
      productCode: mesa.code,
      name: mesa.alias, // "PEÇA DIANTEIRO", "PEÇA TRAZEIRO", "PEÇA COXAO", "PEÇA ALCATRAO", "PONTA DE AGULHA"
      category: 'MESA_PRIMARIA' as const,
      weightKg: mesa.weightKg,
      yieldPercent: mesa.carcassPercent,
      costPriceKg: equalizedPieceCostKg,
      sellingPriceKg: mesa.sellingPriceKg,
      revenueR$: Number((mesa.weightKg * mesa.sellingPriceKg).toFixed(2)),
      marginOnCostPercent: equalizedPieceCostKg > 0
        ? Number((((mesa.sellingPriceKg - equalizedPieceCostKg) / equalizedPieceCostKg) * 100).toFixed(1))
        : 0,
      marginOnSalePercent: mesa.sellingPriceKg > 0
        ? Number((((mesa.sellingPriceKg - equalizedPieceCostKg) / mesa.sellingPriceKg) * 100).toFixed(1))
        : 0,
      isPrimaryPiece: true,
      derivedCutsList: mesa.derivedCutNames
    };
  });

  // Monta a lista completa de cortes integrando as Peças Primárias / Mesas no topo da tabela
  const cuts: YieldAnalysisCuts[] = [...primaryPieceCuts, ...standardCuts];

  const totalRevenue = cleanMeatRevenue + wasteRevenue;
  const grossProfit = totalRevenue - totalCarcassCost;
  const globalMarginSalePercent = totalRevenue > 0 ? Number(((grossProfit / totalRevenue) * 100).toFixed(1)) : 0;
  const globalMarginCostPercent = totalCarcassCost > 0 ? Number(((grossProfit / totalCarcassCost) * 100).toFixed(1)) : 0;

  return {
    cuts,
    primaryMesas,
    totalCleanMeatKg: Number(totalCleanMeatKg.toFixed(2)),
    totalWasteKg: Number(totalWasteKg.toFixed(2)),
    breakagePercent: clampedBreakage,
    cleanMeatYieldPercent,
    breakageMultiplier,
    baseCleanMeatCostPerKg,
    graxariaDiscountPerKg,
    netCleanMeatCostPerKg,
    effectiveCleanMeatCostPerKg,
    costFormationMode,
    totalRevenue: Number(totalRevenue.toFixed(2)),
    totalCost: Number(totalCarcassCost.toFixed(2)),
    grossProfit: Number(grossProfit.toFixed(2)),
    globalMarginSalePercent,
    globalMarginCostPercent,
    wasteRevenue: Number(wasteRevenue.toFixed(2)),
    fatRevenue: Number(fatRevenue.toFixed(2)),
    boneRevenue: Number(boneRevenue.toFixed(2)),
    isRealDatabase: true
  };
}

/**
 * Função de retrocompatibilidade para componentes legados, conectada à apuração real
 */
export function simulateBeefYield(
  carcassWeightKg: number,
  costPerKg: number,
  fatSalePriceKg: number = 4.85,
  boneSalePriceKg: number = 0.90,
  targetGlobalMarginSalePercent: number = 28
) {
  return calculateRealBeefYield(
    carcassWeightKg,
    costPerKg,
    undefined,
    fatSalePriceKg,
    boneSalePriceKg,
    targetGlobalMarginSalePercent
  );
}

export function formatCurrencyBRL(value: number): string {
  const safeVal = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeVal);
}

export function formatNumberBR(value: number, decimals: number = 1): string {
  const safeVal = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const safeDecimals = Number.isFinite(decimals) ? Math.max(0, Math.min(6, Math.trunc(decimals))) : 1;
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: safeDecimals,
    maximumFractionDigits: safeDecimals,
  }).format(safeVal);
}
