import type {
  DesossaCategoryGroup,
  PdfSalesCategorySummary,
  PdfSalesImportResult,
  PdfSalesParsedCutItem,
  PdfSalesStoreSummary,
  PdfSalesStoreTotal,
  SheetRowData,
  SlaughterhouseCategoryStandard,
  SlaughterhouseCategoryStock,
  SlaughterhouseCutCategory,
  SlaughterhouseOrderDraft,
  SlaughterhouseOrderReportRow,
  SlaughterhouseSalesEntry,
  SlaughterhouseStoreOrderRow,
  SlaughterhouseStoreStock,
  Store,
  Supplier,
  YieldParams,
} from '../types/erp.js';
import {
  BOX_MEAT_WEIGHTS_KG,
  DEFAULT_CUT_YIELD_WEIGHTS,
  DEFAULT_MESA_CARCASS_PERCENTS,
  DEFAULT_MESA_COST_FACTORS,
  getCutYieldWeightsFromSimulation,
} from './calculationService.js';

export const SLAUGHTERHOUSE_CATEGORY_ORDER: SlaughterhouseCutCategory[] = [
  'dianteiro',
  'traseiro',
  'coxao',
  'alcatrao',
  'costela',
];

export const SLAUGHTERHOUSE_CATEGORY_META: Record<
  SlaughterhouseCutCategory,
  {
    label: string;
    shortLabel: string;
    desossaGroup: DesossaCategoryGroup;
    desossaDescription: string;
    includedCutsLabel: string;
    mesaCode: string;
    defaultWeightKg: number;
  }
> = {
  dianteiro: {
    label: 'Dianteiro',
    shortLabel: 'Diant.',
    desossaGroup: 'SEGUNDA',
    desossaDescription: 'Segunda (Paleta, Acém, Peito, Músculo)',
    includedCutsLabel: 'Paleta, Acém, Peito Bovino, Músculo, Raquete, Peixinho',
    mesaCode: 'BOI-DIANT',
    defaultWeightKg: 45, // Padrão explícito informado na regra de cálculo
  },
  traseiro: {
    label: 'Traseiro',
    shortLabel: 'Tras.',
    desossaGroup: 'TRASEIRO',
    desossaDescription: 'Nobre + Coxão (Traseiro Especial)',
    includedCutsLabel: 'Alcatrão (Nobre) + Coxão + Traseiro Câmara',
    mesaCode: 'BOI-TRAS',
    defaultWeightKg: 60,
  },
  coxao: {
    label: 'Coxão',
    shortLabel: 'Coxão',
    desossaGroup: 'COXAO',
    desossaDescription: 'Coxão (Perna Traseira)',
    includedCutsLabel: 'Chã de Dentro (Coxão Mole), Patinho, Lagarto Redondo, Lagarto Plano (Coxão Duro)',
    mesaCode: 'BOI-COXAO',
    defaultWeightKg: 35,
  },
  alcatrao: {
    label: 'Alcatrão',
    shortLabel: 'Alcat.',
    desossaGroup: 'NOBRE',
    desossaDescription: 'Nobre (Lombo / Grelha)',
    includedCutsLabel: 'Alcatra c/ Maminha, Contra Filé, Picanha, Filé Mignon',
    mesaCode: 'BOI-ALCAT',
    defaultWeightKg: 22,
  },
  costela: {
    label: 'Costela',
    shortLabel: 'Cost.',
    desossaGroup: 'COSTELA',
    desossaDescription: 'Costela / Ponta de Agulha',
    includedCutsLabel: 'Costela Gaúcha, Ponta de Agulha, Costela Congelada / Minga / Ripa',
    mesaCode: 'BOI-COST-GAU',
    defaultWeightKg: 20,
  },
};

export function normalizeTextForClassification(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s/+-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Classifica um corte bovino utilizando a base do módulo Desossa:
 * - Dianteiro ("segunda"): Paleta, Acém, Peito, Músculo, Cupim, Peixinho, Raquete, Capa de Filé...
 * - Alcatrão ("nobre"): Picanha, Filé Mignon, Contra Filé, Alcatra, Maminha, Ancho, Chorizo...
 * - Coxão ("coxao"): Chã de Dentro, Coxão Mole, Patinho, Lagarto Redondo, Coxão Duro, Posta...
 * - Costela ("costela"): Costela Gaúcha, Ponta de Agulha, Costela Ripa, Costela Minga...
 * - Traseiro ("nobre+coxao"): Peça Traseiro / Serrote / Traseiro Especial
 */
export function classifyBeefCut(
  cutName: string,
  rawCategory?: string
): {
  category: SlaughterhouseCutCategory;
  desossaGroup: DesossaCategoryGroup;
  matchedBy: string;
} {
  const normName = normalizeTextForClassification(cutName);
  const normCat = normalizeTextForClassification(rawCategory || '');
  const combined = `${normName} ${normCat}`.trim();

  // 1. Costela (COSTELA)
  const costelaKeywords = [
    'costela gaucha',
    'costela cong',
    'costela minga',
    'costela ripa',
    'costela bovina',
    'costela c/ osso',
    'costela com osso',
    'costela do dianteiro',
    'ponta de agulha',
    'costela ponta',
    'costela',
    'janela costela',
    'tira de costela',
  ];
  for (const kw of costelaKeywords) {
    if (combined.includes(kw)) {
      return { category: 'costela', desossaGroup: 'COSTELA', matchedBy: `Desossa Costela (${kw})` };
    }
  }

  // 2. Alcatrão / Cortes Nobres (NOBRE)
  const nobreKeywords = [
    'picanha',
    'file mignon',
    'mignon',
    'contra file',
    'contrafile',
    'contra-file',
    'alcatra',
    'alcatrao',
    'maminha',
    'bombom da alcatra',
    'miolo de alcatra',
    'bife ancho',
    'ancho',
    'chorizo',
    'entrecote',
    't-bone',
    'tbone',
    'nobre',
  ];
  for (const kw of nobreKeywords) {
    if (combined.includes(kw)) {
      return { category: 'alcatrao', desossaGroup: 'NOBRE', matchedBy: `Desossa Nobre (${kw})` };
    }
  }

  // 3. Coxão (COXAO)
  const coxaoKeywords = [
    'cha de dentro',
    'cha dentro',
    'cha de fora',
    'cha fora',
    'coxao mole',
    'coxao duro',
    'patinho',
    'lagarto redondo',
    'lagarto plano',
    'lagarto paulista',
    'lagarto',
    'posta branca',
    'posta vermelha',
    'coxao',
    'paulista',
    'chã',
  ];
  for (const kw of coxaoKeywords) {
    if (combined.includes(normalizeTextForClassification(kw))) {
      return { category: 'coxao', desossaGroup: 'COXAO', matchedBy: `Desossa Coxão (${kw})` };
    }
  }

  // 4. Dianteiro / Segunda (SEGUNDA)
  const dianteiroKeywords = [
    'paleta',
    'acem',
    'peito bovino',
    'peito c/ osso',
    'peito com osso',
    'ponta de peito',
    'peito',
    'musculo',
    'dianteiro',
    'raquete',
    'peixinho',
    'miolo da paleta',
    'capa de file',
    'capa do file',
    'bananinha',
    'cupim',
    'pescoco',
    'braço',
    'braco',
    'carne de segunda',
    'segunda',
    'moida dianteiro',
  ];
  for (const kw of dianteiroKeywords) {
    if (combined.includes(kw)) {
      return { category: 'dianteiro', desossaGroup: 'SEGUNDA', matchedBy: `Desossa Segunda (${kw})` };
    }
  }

  // 5. Traseiro (NOBRE + COXAO) explícito
  const traseiroKeywords = [
    'traseiro',
    'serrote',
    'traseiro especial',
    'quarto traseiro',
    'pistola',
  ];
  for (const kw of traseiroKeywords) {
    if (combined.includes(kw)) {
      return { category: 'traseiro', desossaGroup: 'TRASEIRO', matchedBy: `Desossa Traseiro (${kw})` };
    }
  }

  // Fallback por categoria textual genérica
  if (normCat.includes('primeira') || normCat.includes('traseir')) {
    return { category: 'traseiro', desossaGroup: 'TRASEIRO', matchedBy: 'Categoria genérica Traseiro' };
  }

  return { category: 'dianteiro', desossaGroup: 'SEGUNDA', matchedBy: 'Classificação padrão Segunda (revisável)' };
}

/**
 * Constrói os parâmetros padrão das 5 categorias a partir das configurações da Desossa.
 * Mantém Dianteiro = 45kg por padrão conforme regra operacional ("Padrão do dianteiro 45kg"),
 * ou recalcula 100% via % carcaça da Desossa quando `useExactDesossaWeights = true`.
 */
export function buildSlaughterhouseStandardsFromDesossa(
  yieldParams?: Partial<YieldParams> | null,
  useExactDesossaWeights: boolean = false
): Record<SlaughterhouseCutCategory, SlaughterhouseCategoryStandard> {
  const carcassWeight = Number(yieldParams?.carcassWeight || 240);
  const baseBoiCostKg = Number(yieldParams?.costPerKg || 26.0);
  const percents = yieldParams?.mesaCarcassPercents || DEFAULT_MESA_CARCASS_PERCENTS;
  const factors = yieldParams?.mesaCostFactors || DEFAULT_MESA_COST_FACTORS;

  const getCost = (mesaCode: string, explicitOverride?: number) => {
    if (explicitOverride && explicitOverride > 0) return Number(explicitOverride.toFixed(2));
    const f = factors[mesaCode] ?? DEFAULT_MESA_COST_FACTORS[mesaCode] ?? 1;
    return Number((baseBoiCostKg * f).toFixed(2));
  };

  const getWeight = (category: SlaughterhouseCutCategory, mesaCode: string) => {
    const pct = percents[mesaCode] ?? DEFAULT_MESA_CARCASS_PERCENTS[mesaCode] ?? 20;
    if (useExactDesossaWeights) {
      return Number(((carcassWeight * pct) / 100).toFixed(2));
    }
    return SLAUGHTERHOUSE_CATEGORY_META[category].defaultWeightKg;
  };

  return {
    dianteiro: {
      category: 'dianteiro',
      label: SLAUGHTERHOUSE_CATEGORY_META.dianteiro.label,
      desossaGroup: 'SEGUNDA',
      standardWeightKg: getWeight('dianteiro', 'BOI-DIANT'),
      carcassPercent: percents['BOI-DIANT'] ?? DEFAULT_MESA_CARCASS_PERCENTS['BOI-DIANT'],
      costPerKg: getCost('BOI-DIANT'),
      includedCutsLabel: SLAUGHTERHOUSE_CATEGORY_META.dianteiro.includedCutsLabel,
    },
    traseiro: {
      category: 'traseiro',
      label: SLAUGHTERHOUSE_CATEGORY_META.traseiro.label,
      desossaGroup: 'TRASEIRO',
      standardWeightKg: getWeight('traseiro', 'BOI-TRAS'),
      carcassPercent: percents['BOI-TRAS'] ?? DEFAULT_MESA_CARCASS_PERCENTS['BOI-TRAS'],
      costPerKg: getCost('BOI-TRAS'),
      includedCutsLabel: SLAUGHTERHOUSE_CATEGORY_META.traseiro.includedCutsLabel,
    },
    coxao: {
      category: 'coxao',
      label: SLAUGHTERHOUSE_CATEGORY_META.coxao.label,
      desossaGroup: 'COXAO',
      standardWeightKg: getWeight('coxao', 'BOI-COXAO'),
      carcassPercent: percents['BOI-COXAO'] ?? DEFAULT_MESA_CARCASS_PERCENTS['BOI-COXAO'],
      costPerKg: getCost('BOI-COXAO'),
      includedCutsLabel: SLAUGHTERHOUSE_CATEGORY_META.coxao.includedCutsLabel,
    },
    alcatrao: {
      category: 'alcatrao',
      label: SLAUGHTERHOUSE_CATEGORY_META.alcatrao.label,
      desossaGroup: 'NOBRE',
      standardWeightKg: getWeight('alcatrao', 'BOI-ALCAT'),
      carcassPercent: percents['BOI-ALCAT'] ?? DEFAULT_MESA_CARCASS_PERCENTS['BOI-ALCAT'],
      costPerKg: getCost('BOI-ALCAT', yieldParams?.alcatraoCostKg),
      includedCutsLabel: SLAUGHTERHOUSE_CATEGORY_META.alcatrao.includedCutsLabel,
    },
    costela: {
      category: 'costela',
      label: SLAUGHTERHOUSE_CATEGORY_META.costela.label,
      desossaGroup: 'COSTELA',
      standardWeightKg: getWeight('costela', 'BOI-COST-GAU'),
      carcassPercent: percents['BOI-COST-GAU'] ?? DEFAULT_MESA_CARCASS_PERCENTS['BOI-COST-GAU'],
      costPerKg: getCost('BOI-COST-GAU', yieldParams?.costelaCostKg),
      includedCutsLabel: SLAUGHTERHOUSE_CATEGORY_META.costela.includedCutsLabel,
    },
  };
}

/**
 * Soma todos os cortes da Planilha de Compras por categoria (Câmara + Desossa):
 * - Dianteiro = Câmara Dianteiro + Paleta + Acém + Peito + Músculo
 * - Alcatrão (Nobre) = Câmara Alcatrão + Alcatra + Contra Filé + Picanha + Filé Mignon
 * - Coxão = Câmara Coxão + Chã + Patinho + Lagarto Redondo + Lagarto Plano
 * - Traseiro = Câmara Traseiro + Alcatrão (Nobre) + Coxão
 * - Costela = Câmara Costela Gaúcha + Costela Congelada
 */
export function calculateStoreStockFromSheetRow(
  row: SheetRowData,
  standards: Record<SlaughterhouseCutCategory, SlaughterhouseCategoryStandard>,
  yieldParams?: Partial<YieldParams> | null
): SlaughterhouseStoreStock {
  const cutWeights = yieldParams?.carcassWeight
    ? getCutYieldWeightsFromSimulation(
        yieldParams.carcassWeight,
        yieldParams.basis || 'carcass',
        yieldParams
      )
    : DEFAULT_CUT_YIELD_WEIGHTS;

  const num = (v: unknown): number => {
    const parsed = Number(v);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  };

  // --- 1. DIANTEIRO (SEGUNDA) ---
  const paletaPc = num(row.paletaPecas);
  const acemPc = num(row.acemPecas);
  const peitoPc = num(row.peitoPecas);
  const musculoPc = num(row.musculoPecas);
  const acemCx = num(row.acemCaixa);
  const paletaCx = num(row.paletaCaixa);
  const peitoCx = num(row.peitoCaixa);
  const camaraDiant = Math.round(num(row.camaraDianteiro));

  const paletaKg = Math.round(paletaPc * cutWeights.paleta);
  const acemKg = Math.round(acemPc * cutWeights.acem);
  const peitoKg = Math.round(peitoPc * cutWeights.peito);
  const musculoKg = Math.round(musculoPc * cutWeights.musculo);
  const acemCxKg = Math.round(acemCx * BOX_MEAT_WEIGHTS_KG.acemCaixa);
  const paletaCxKg = Math.round(paletaCx * BOX_MEAT_WEIGHTS_KG.paletaCaixa);
  const peitoCxKg = Math.round(peitoCx * BOX_MEAT_WEIGHTS_KG.peitoCaixa);
  const debonedDiantKg = paletaKg + acemKg + peitoKg + musculoKg + acemCxKg + paletaCxKg + peitoCxKg;
  const debonedDiantPc = Math.round(debonedDiantKg / Math.max(1, standards.dianteiro.standardWeightKg || 45));
  const diantTotalPc = camaraDiant + debonedDiantPc;
  const diantTotalKg = Math.round(camaraDiant * standards.dianteiro.standardWeightKg + debonedDiantKg);

  const dianteiro: SlaughterhouseCategoryStock = {
    pieces: diantTotalPc,
    chamberPieces: camaraDiant,
    debonedPieces: debonedDiantPc,
    kg: diantTotalKg,
    debonedKg: debonedDiantKg,
    breakdown: [
      `Câmara Dianteiro: ${camaraDiant} pç (${Math.round(camaraDiant * standards.dianteiro.standardWeightKg)} kg)`,
      `Paleta: ${paletaPc} pç (${paletaKg} kg)`,
      `Acém: ${acemPc} pç (${acemKg} kg)`,
      `Peito: ${peitoPc} pç (${peitoKg} kg)`,
      `Músculo: ${musculoPc} pç (${musculoKg} kg)`,
      ...(acemCx > 0 ? [`Acém Caixa: ${acemCx} cx (${acemCxKg} kg)`] : []),
      ...(paletaCx > 0 ? [`Paleta Caixa: ${paletaCx} cx (${paletaCxKg} kg)`] : []),
      ...(peitoCx > 0 ? [`Peito Caixa: ${peitoCx} cx (${peitoCxKg} kg)`] : []),
    ],
  };

  // --- 2. ALCATRÃO (NOBRE) ---
  const alcatraPc = num(row.alcatra !== undefined ? row.alcatra : row.alcatraPecas);
  const contraPc = num(row.contraFile !== undefined ? row.contraFile : row.contraFilePecas);
  const picanhaPc = num(row.picanha !== undefined ? row.picanha : row.picanhaPecas);
  const mignonPc = num(row.fileMignon !== undefined ? row.fileMignon : row.fileMignonPecas);
  const alcatraCx = num(row.alcatraCaixa);
  const contraCx = num(row.contraFileCaixa);
  const camaraAlc = Math.round(num(row.camaraAlcatrao));

  const alcatraKg = Math.round(alcatraPc * cutWeights.alcatra);
  const contraKg = Math.round(contraPc * cutWeights.contraFile);
  const picanhaKg = Math.round(picanhaPc * cutWeights.picanha);
  const mignonKg = Math.round(mignonPc * cutWeights.fileMignon);
  const alcatraCxKg = Math.round(alcatraCx * BOX_MEAT_WEIGHTS_KG.alcatraCaixa);
  const contraCxKg = Math.round(contraCx * BOX_MEAT_WEIGHTS_KG.contraFileCaixa);
  const debonedAlcKg = alcatraKg + contraKg + picanhaKg + mignonKg + alcatraCxKg + contraCxKg;
  const debonedAlcPc = Math.round(debonedAlcKg / Math.max(1, standards.alcatrao.standardWeightKg || 22));
  const alcTotalPc = camaraAlc + debonedAlcPc;
  const alcTotalKg = Math.round(camaraAlc * standards.alcatrao.standardWeightKg + debonedAlcKg);

  const alcatrao: SlaughterhouseCategoryStock = {
    pieces: alcTotalPc,
    chamberPieces: camaraAlc,
    debonedPieces: debonedAlcPc,
    kg: alcTotalKg,
    debonedKg: debonedAlcKg,
    breakdown: [
      `Câmara Alcatrão: ${camaraAlc} pç (${Math.round(camaraAlc * standards.alcatrao.standardWeightKg)} kg)`,
      `Alcatra: ${alcatraPc} (${alcatraKg} kg)`,
      `Contra Filé: ${contraPc} (${contraKg} kg)`,
      `Picanha: ${picanhaPc} (${picanhaKg} kg)`,
      `Filé Mignon: ${mignonPc} (${mignonKg} kg)`,
      ...(alcatraCx > 0 ? [`Alcatra Caixa: ${alcatraCx} cx (${alcatraCxKg} kg)`] : []),
      ...(contraCx > 0 ? [`Contra Filé Caixa: ${contraCx} cx (${contraCxKg} kg)`] : []),
    ],
  };

  // --- 3. COXÃO (COXAO) ---
  const chaPc = num(row.chaPecas);
  const patinhoPc = num(row.patinhoPecas);
  const lagRedPc = num(row.lagartoRedondoPecas);
  const lagPlaPc = num(row.lagartoPlanoPecas);
  const camaraCoxao = Math.round(num(row.camaraCoxao));

  const chaKg = Math.round(chaPc * cutWeights.cha);
  const patinhoKg = Math.round(patinhoPc * cutWeights.patinho);
  const lagRedKg = Math.round(lagRedPc * cutWeights.lagartoRedondo);
  const lagPlaKg = Math.round(lagPlaPc * cutWeights.lagartoPlano);
  const debonedCoxaoKg = chaKg + patinhoKg + lagRedKg + lagPlaKg;
  const debonedCoxaoPc = Math.round(debonedCoxaoKg / Math.max(1, standards.coxao.standardWeightKg || 35));
  const coxaoTotalPc = camaraCoxao + debonedCoxaoPc;
  const coxaoTotalKg = Math.round(camaraCoxao * standards.coxao.standardWeightKg + debonedCoxaoKg);

  const coxao: SlaughterhouseCategoryStock = {
    pieces: coxaoTotalPc,
    chamberPieces: camaraCoxao,
    debonedPieces: debonedCoxaoPc,
    kg: coxaoTotalKg,
    debonedKg: debonedCoxaoKg,
    breakdown: [
      `Câmara Coxão: ${camaraCoxao} pç (${Math.round(camaraCoxao * standards.coxao.standardWeightKg)} kg)`,
      `Chã de Dentro: ${chaPc} (${chaKg} kg)`,
      `Patinho: ${patinhoPc} (${patinhoKg} kg)`,
      `Lagarto Redondo: ${lagRedPc} (${lagRedKg} kg)`,
      `Lagarto Plano: ${lagPlaPc} (${lagPlaKg} kg)`,
    ],
  };

  // --- 4. TRASEIRO (Câmara Traseiro + Soma Nobre [Alcatrão] + Coxão) ---
  const camaraTras = Math.round(num(row.camaraTraseiro));
  const camaraTrasKg = Math.round(camaraTras * standards.traseiro.standardWeightKg);
  const trasDebonedKg = alcTotalKg + coxaoTotalKg;
  const trasTotalKg = camaraTrasKg + trasDebonedKg;
  const trasEquivalentFromSubcuts = Math.round(
    trasDebonedKg / Math.max(1, standards.traseiro.standardWeightKg || 60)
  );
  const trasTotalPc = camaraTras + trasEquivalentFromSubcuts;

  const traseiro: SlaughterhouseCategoryStock = {
    pieces: trasTotalPc,
    chamberPieces: camaraTras,
    debonedPieces: trasEquivalentFromSubcuts,
    kg: trasTotalKg,
    debonedKg: trasDebonedKg,
    breakdown: [
      `Câmara Traseiro Inteiro: ${camaraTras} pç (${camaraTrasKg} kg)`,
      `Soma Alcatrão (Nobre): ${alcTotalPc} pç (${alcTotalKg} kg)`,
      `Soma Coxão: ${coxaoTotalPc} pç (${coxaoTotalKg} kg)`,
    ],
  };

  // --- 5. COSTELA (COSTELA) ---
  const camaraCostela = Math.round(num(row.camaraCostelaGaucha));
  const costelaCongPc = Math.round(num(row.costelaCong));
  const costelaTotalPc = camaraCostela + costelaCongPc;
  const costelaCongKg = Math.round(costelaCongPc * 15);
  const costelaTotalKg = Math.round(camaraCostela * standards.costela.standardWeightKg + costelaCongKg);

  const costela: SlaughterhouseCategoryStock = {
    pieces: costelaTotalPc,
    chamberPieces: camaraCostela,
    debonedPieces: costelaCongPc,
    kg: costelaTotalKg,
    debonedKg: costelaCongKg,
    breakdown: [
      `Câmara Costela Gaúcha: ${camaraCostela} pç (${Math.round(camaraCostela * standards.costela.standardWeightKg)} kg)`,
      `Costela Congelada / Desossa: ${costelaCongPc} (${costelaCongKg} kg)`,
    ],
  };

  return {
    dianteiro,
    traseiro,
    coxao,
    alcatrao,
    costela,
  };
}

/**
 * Converte Venda em KG para Peças usando o Peso Padrão da peça com arredondamento padrão:
 * Ex.: "Padrão do dianteiro 45kg, venda informada 153,63kg -> 153,63 / 45 = 3,41 -> 3 peças"
 */
export function convertSalesKgToPieces(
  weightKg: number,
  standardWeightKg: number,
  roundToInteger: boolean = true
): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0) return 0;
  if (!Number.isFinite(standardWeightKg) || standardWeightKg <= 0) return 0;
  const raw = weightKg / standardWeightKg;
  return roundToInteger ? Math.round(raw) : Number(raw.toFixed(2));
}

export function getSalesPiecesBreakdown(
  sales: SlaughterhouseSalesEntry,
  standards: Record<SlaughterhouseCutCategory, SlaughterhouseCategoryStandard>
) {
  return {
    dianteiroPecas: convertSalesKgToPieces(sales.dianteiroKg, standards.dianteiro.standardWeightKg, true),
    traseiroPecas: convertSalesKgToPieces(sales.traseiroKg, standards.traseiro.standardWeightKg, true),
    coxaoPecas: convertSalesKgToPieces(sales.coxaoKg, standards.coxao.standardWeightKg, true),
    alcatraoPecas: convertSalesKgToPieces(sales.alcatraoKg, standards.alcatrao.standardWeightKg, true),
    costelaPecas: convertSalesKgToPieces(sales.costelaKg, standards.costela.standardWeightKg, true),
  };
}

/**
 * Consolida os itens extraídos de um PDF de vendas pelas 5 categorias da Desossa,
 * arredondando os valores em KG e em Peças para maior precisão operacional.
 * Importante: na Desossa, Traseiro = Nobre (Alcatrão) + Coxão + Traseiro direto.
 */
export function summarizePdfSalesByCategory(
  items: PdfSalesParsedCutItem[],
  standards: Record<SlaughterhouseCutCategory, SlaughterhouseCategoryStandard>
): {
  summaries: Record<SlaughterhouseCutCategory, PdfSalesCategorySummary>;
  salesEntry: SlaughterhouseSalesEntry;
  directTraseiroKg: number;
} {
  const sums: Record<SlaughterhouseCutCategory, { kg: number; count: number }> = {
    dianteiro: { kg: 0, count: 0 },
    traseiro: { kg: 0, count: 0 },
    coxao: { kg: 0, count: 0 },
    alcatrao: { kg: 0, count: 0 },
    costela: { kg: 0, count: 0 },
  };

  for (const item of items) {
    const w = Number(item.weightKg) || 0;
    if (w <= 0) continue;
    sums[item.category].kg += w;
    sums[item.category].count += 1;
  }

  const directTraseiroKg = Math.round(sums.traseiro.kg);
  const dianteiroKg = Math.round(sums.dianteiro.kg);
  const coxaoKg = Math.round(sums.coxao.kg);
  const alcatraoKg = Math.round(sums.alcatrao.kg);
  const costelaKg = Math.round(sums.costela.kg);
  // Traseiro combina Traseiro direto + Alcatrão (Nobre) + Coxão conforme Desossa
  const combinedTraseiroKg = Math.round(directTraseiroKg + alcatraoKg + coxaoKg);

  const buildSummary = (cat: SlaughterhouseCutCategory, totalKg: number, itemsCount: number): PdfSalesCategorySummary => {
    const stdW = standards[cat].standardWeightKg;
    const exactPieces = convertSalesKgToPieces(totalKg, stdW, false);
    const roundedPieces = convertSalesKgToPieces(totalKg, stdW, true);
    return {
      category: cat,
      label: standards[cat].label,
      desossaGroup: standards[cat].desossaGroup,
      totalKg,
      standardWeightKg: stdW,
      exactPieces: roundedPieces,
      roundedPieces,
      itemsCount,
    };
  };

  const summaries: Record<SlaughterhouseCutCategory, PdfSalesCategorySummary> = {
    dianteiro: buildSummary('dianteiro', dianteiroKg, sums.dianteiro.count),
    traseiro: buildSummary(
      'traseiro',
      combinedTraseiroKg,
      sums.traseiro.count + sums.alcatrao.count + sums.coxao.count
    ),
    coxao: buildSummary('coxao', coxaoKg, sums.coxao.count),
    alcatrao: buildSummary('alcatrao', alcatraoKg, sums.alcatrao.count),
    costela: buildSummary('costela', costelaKg, sums.costela.count),
  };

  return {
    summaries,
    salesEntry: {
      dianteiroKg,
      traseiroKg: combinedTraseiroKg,
      coxaoKg,
      alcatraoKg,
      costelaKg,
    },
    directTraseiroKg,
  };
}

export interface StoreRefLike {
  id: string;
  code?: string;
  name: string;
  city?: string;
}

function expandStoreAbbreviations(normalized: string): string {
  return normalized
    .replace(/\blgo\b/g, 'largo')
    .replace(/\bsta\b/g, 'santa')
    .replace(/\bvda\b/g, 'venda')
    .replace(/\bmte\b/g, 'monte')
    .replace(/\bs\.?\s*goncalo\b/g, 'sao goncalo');
}

const STORE_ALIAS_KEYWORDS: Record<string, string[]> = {
  str_1: ['santa rosa', 'cm santa rosa', 'sr 01', 'sr01'],
  str_2: ['araruama', 'araruama ii', 'araruama 2', 'ar 02', 'ar02'],
  str_3: ['bandeirantes', 'bd 03', 'bd03'],
  str_4: ['rn itaborai', 'itaborai centro', 'it 04', 'it04', 'itaborai'],
  str_5: ['itauna', 'iu 05', 'iu05'],
  str_6: ['lgo batalha', 'largo da batalha', 'largo batalha', 'batalha', 'lb 06', 'lb06'],
  str_7: ['macae', 'mc 07', 'mc07'],
  str_8: ['manilha', 'mn 08', 'mn08'],
  str_9: ['marambaia', 'mb 09', 'mb09'],
  str_10: ['rio bonito', 'rb 10', 'rb10'],
  str_11: ['rio das ostras', 'das ostras', 'ostras', 'ro 11', 'ro11'],
  str_12: ['sta luzia', 'santa luzia', 'luzia', 'sl 12', 'sl12'],
  str_13: ['vda das pedras', 'venda das pedras', 'venda pedras', 'pedras', 'vp 13', 'vp13'],
  str_14: ['vista alegre', 'va 14', 'va14'],
  str_15: ['colubande', 'cl 15', 'cl15'],
  str_16: ['itaipu', 'ip 16', 'ip16'],
};

/**
 * Reconhece a filial correspondente a partir de um texto (nome, sigla, código ou número de loja).
 * Prioriza termos mais específicos (ex.: "Venda das Pedras", "Manilha" antes de "Itaboraí").
 */
export function matchStoreReference(
  rawStoreText: string | undefined,
  stores: StoreRefLike[]
): { storeId: string; storeName: string; matchedBy: string } | null {
  const raw = String(rawStoreText || '').trim();
  if (!raw || stores.length === 0) return null;

  const norm = expandStoreAbbreviations(normalizeTextForClassification(raw));
  if (!norm) return null;

  // 1. Correspondência direta por ID ou código exato (ex.: str_1, SR-01)
  for (const st of stores) {
    const idNorm = normalizeTextForClassification(st.id);
    const codeNorm = normalizeTextForClassification(st.code || '');
    const codeCompact = codeNorm.replace(/[\s-]/g, '');
    const normCompact = norm.replace(/[\s-]/g, '');
    if (norm === idNorm || (codeNorm && (norm.includes(codeNorm) || normCompact.includes(codeCompact)))) {
      return { storeId: st.id, storeName: st.name, matchedBy: `Código ${st.code || st.id}` };
    }
  }

  // 2. Correspondência por nome completo oficial (ex.: "CM SANTA ROSA", "RN MANILHA", "RN ITABORAI")
  const byFullName = [...stores]
    .map(st => ({
      st,
      nameNorm: expandStoreAbbreviations(normalizeTextForClassification(st.name)),
    }))
    .sort((a, b) => b.nameNorm.length - a.nameNorm.length);

  for (const { st, nameNorm } of byFullName) {
    if (nameNorm && norm.includes(nameNorm)) {
      return { storeId: st.id, storeName: st.name, matchedBy: `Nome exato (${st.name})` };
    }
  }

  // 3. Correspondência por nome-núcleo / apelido, priorizando sub-regiões específicas antes de nomes de cidade compartilhados (ex.: "Manilha" e "Venda das Pedras" antes de "Itaboraí")
  const deferredGenericCityTerms = new Set(['itaborai']);
  const specificCandidates: { storeId: string; kw: string; storeName?: string }[] = [];
  const genericCandidates: { storeId: string; kw: string; storeName?: string }[] = [];

  for (const st of stores) {
    const nameNorm = expandStoreAbbreviations(normalizeTextForClassification(st.name));
    const coreName = nameNorm.replace(/^(cm|rn|supermercado|rede|loja|filial)\s+/i, '').trim();
    if (coreName.length >= 4) {
      const target = deferredGenericCityTerms.has(coreName) ? genericCandidates : specificCandidates;
      target.push({ storeId: st.id, kw: coreName, storeName: st.name });
    }
  }

  for (const [storeId, kws] of Object.entries(STORE_ALIAS_KEYWORDS)) {
    for (const kw of kws) {
      const target = deferredGenericCityTerms.has(kw) ? genericCandidates : specificCandidates;
      target.push({ storeId, kw });
    }
  }

  specificCandidates.sort((a, b) => b.kw.length - a.kw.length);
  genericCandidates.sort((a, b) => b.kw.length - a.kw.length);

  for (const cand of [...specificCandidates, ...genericCandidates]) {
    if (norm.includes(cand.kw)) {
      const matched = stores.find(s => s.id === cand.storeId);
      if (matched) {
        return {
          storeId: matched.id,
          storeName: matched.name,
          matchedBy: cand.storeName ? `Filial (${matched.name})` : `Apelido (${cand.kw})`,
        };
      }
    }
  }

  // 4. Correspondência numérica explícita ("FILIAL 01", "LOJA 7", "LJ 16", "UNIDADE 04")
  const numMatch = norm.match(/\b(?:filial|loja|lj|fl|unidade|emp|cd)\s*0*(\d{1,2})\b/i);
  if (numMatch) {
    const idx = Number(numMatch[1]);
    if (idx >= 1 && idx <= stores.length) {
      const padded = String(idx).padStart(2, '0');
      const byCode = stores.find(s => (s.code || '').endsWith(padded)) || stores[idx - 1];
      if (byCode) {
        return { storeId: byCode.id, storeName: byCode.name, matchedBy: `N° Filial (${padded})` };
      }
    }
  }

  return null;
}

export function buildRecognizedStoresMetadata(items: PdfSalesParsedCutItem[]) {
  const byStore = new Map<string, { storeId: string; storeName: string; rawLabels: Set<string> }>();
  let unassignedCount = 0;

  for (const item of items) {
    if (item.matchedStoreId && item.matchedStoreName) {
      if (!byStore.has(item.matchedStoreId)) {
        byStore.set(item.matchedStoreId, {
          storeId: item.matchedStoreId,
          storeName: item.matchedStoreName,
          rawLabels: new Set(),
        });
      }
      if (item.rawStore) {
        byStore.get(item.matchedStoreId)!.rawLabels.add(item.rawStore);
      }
    } else if (item.rawStore && item.rawStore.trim().length > 0) {
      const rawLabel = item.rawStore.trim();
      const rawKey = `raw:${normalizeTextForClassification(rawLabel)}`;
      if (!byStore.has(rawKey)) {
        byStore.set(rawKey, {
          storeId: rawKey,
          storeName: rawLabel,
          rawLabels: new Set([rawLabel]),
        });
      }
      unassignedCount += 1;
    } else {
      unassignedCount += 1;
    }
  }

  return {
    recognizedStores: Array.from(byStore.values()).map(entry => ({
      storeId: entry.storeId,
      storeName: entry.storeName,
      rawLabels: Array.from(entry.rawLabels),
    })),
    unassignedCount,
  };
}

/**
 * Agrupa e totaliza os cortes extraídos respeitando fielmente cada filial identificada no documento
 * (tanto filiais já vinculadas ao cadastro quanto filiais lidas do arquivo aguardando vínculo).
 */
export function summarizePdfSalesByStore(
  items: PdfSalesParsedCutItem[],
  standards: Record<SlaughterhouseCutCategory, SlaughterhouseCategoryStandard>,
  stores: StoreRefLike[]
): {
  storeSummaries: PdfSalesStoreSummary[];
  unassignedItems: PdfSalesParsedCutItem[];
} {
  const grouped = new Map<string, PdfSalesParsedCutItem[]>();
  const rawGrouped = new Map<string, { rawLabel: string; items: PdfSalesParsedCutItem[] }>();
  const unassignedItems: PdfSalesParsedCutItem[] = [];

  for (const item of items) {
    if (item.matchedStoreId) {
      if (!grouped.has(item.matchedStoreId)) grouped.set(item.matchedStoreId, []);
      grouped.get(item.matchedStoreId)!.push(item);
    } else if (item.rawStore && item.rawStore.trim().length > 0) {
      const rawLabel = item.rawStore.trim();
      const rawKey = `raw:${normalizeTextForClassification(rawLabel)}`;
      if (!rawGrouped.has(rawKey)) {
        rawGrouped.set(rawKey, { rawLabel, items: [] });
      }
      rawGrouped.get(rawKey)!.items.push(item);
      unassignedItems.push(item);
    } else {
      unassignedItems.push(item);
    }
  }

  const storeSummaries: PdfSalesStoreSummary[] = [];
  // 1. Mantém a ordem oficial das lojas no sistema para as filiais vinculadas
  for (const store of stores) {
    const storeItems = grouped.get(store.id);
    if (!storeItems || storeItems.length === 0) continue;
    const { salesEntry } = summarizePdfSalesByCategory(storeItems, standards);
    const pieces = getSalesPiecesBreakdown(salesEntry, standards);
    const totalKg = Math.round(
      storeItems.reduce((acc, it) => acc + (Number(it.weightKg) || 0), 0)
    );
    storeSummaries.push({
      storeId: store.id,
      storeName: store.name,
      itemsCount: storeItems.length,
      totalKg,
      isUnmappedStore: false,
      rawStoreLabel: storeItems.find(i => i.rawStore)?.rawStore,
      salesEntry,
      pieces,
    });
  }

  // 2. Inclui também qualquer loja encontrada no documento cujo nome ainda não foi vinculado automaticamente
  for (const [rawKey, group] of rawGrouped.entries()) {
    const { salesEntry } = summarizePdfSalesByCategory(group.items, standards);
    const pieces = getSalesPiecesBreakdown(salesEntry, standards);
    const totalKg = Math.round(
      group.items.reduce((acc, it) => acc + (Number(it.weightKg) || 0), 0)
    );
    storeSummaries.push({
      storeId: rawKey,
      storeName: group.rawLabel,
      itemsCount: group.items.length,
      totalKg,
      isUnmappedStore: true,
      rawStoreLabel: group.rawLabel,
      salesEntry,
      pieces,
    });
  }

  return { storeSummaries, unassignedItems };
}

/**
 * Parser determinístico de texto tabular de vendas (para fallback sem Gemini ou colagem direta de relatório).
 * Reconhece cabeçalhos ou colunas de filial/loja e preserva o vínculo fiel de cada corte à sua filial.
 */
export function parseRawSalesText(
  rawText: string,
  stores: StoreRefLike[] = []
): {
  items: PdfSalesParsedCutItem[];
  storeTotals: PdfSalesStoreTotal[];
  unclassifiedLines: string[];
} {
  const rawLines = String(rawText || '')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l.length > 0);

  const items: PdfSalesParsedCutItem[] = [];
  const storeTotalsMap = new Map<string, PdfSalesStoreTotal>();
  const unclassifiedLines: string[] = [];

  const knownCutHints = [
    'picanha',
    'mignon',
    'contra',
    'alcatra',
    'maminha',
    'ancho',
    'chorizo',
    'cha',
    'chã',
    'coxao',
    'coxão',
    'patinho',
    'lagarto',
    'paleta',
    'acem',
    'acém',
    'peito',
    'musculo',
    'músculo',
    'dianteiro',
    'traseiro',
    'costela',
    'ponta de agulha',
    'peixinho',
    'raquete',
    'cupim',
    'capa de file',
    'bananinha',
    'posta',
  ];

  const parseBrNumber = (str: string): number => {
    const cleaned = str.replace(/\s/g, '');
    if (cleaned.includes(',') && cleaned.includes('.')) {
      return Number(cleaned.replace(/\./g, '').replace(',', '.')) || 0;
    }
    if (cleaned.includes(',')) {
      return Number(cleaned.replace(',', '.')) || 0;
    }
    return Number(cleaned) || 0;
  };

  let activeStore: { storeId?: string; storeName?: string; rawLabel: string } | null = null;

  for (let idx = 0; idx < rawLines.length; idx++) {
    let line = rawLines[idx];
    if (line.length <= 1) continue;

    const norm = normalizeTextForClassification(line);
    const hasCutWord = knownCutHints.some(h => norm.includes(normalizeTextForClassification(h)));
    const inlineStore = stores.length > 0 ? matchStoreReference(line, stores) : null;

    // Detecta explicitamente linhas totalizadoras por loja (ex.: "TOTAL DE CM SANTA ROSA  1.450,80  R$ 42.100,00")
    const isStoreTotalLine =
      /\btotal\b/i.test(norm) &&
      !/\b(total geral|total rede|total relatorio|total empresa|total consolidado|totalizador geral)\b/i.test(norm);

    if (isStoreTotalLine && !hasCutWord) {
      let totalLine = line;
      const hasNumOnTotalLine = /\d+(?:[.,]\d+)?/.test(
        totalLine.replace(/^\s*\d{1,4}\s*[-–|]\s*/, '')
      );
      if (!hasNumOnTotalLine && idx + 1 < rawLines.length) {
        const nextLine = rawLines[idx + 1];
        const nextNorm = normalizeTextForClassification(nextLine);
        const nextHasCut = knownCutHints.some(h => nextNorm.includes(normalizeTextForClassification(h)));
        const nextHasStore = stores.length > 0 ? Boolean(matchStoreReference(nextLine, stores)) : false;
        if (!nextHasCut && !nextHasStore && /\d+(?:[.,]\d+)?/.test(nextLine)) {
          totalLine = `${totalLine} ${nextLine}`;
          idx += 1;
        }
      }

      const afterTotalMatch = totalLine.match(/\btotal\s+(?:de\s+|da\s+|do\s+|loja\s+|filial\s+)?(.+)/i);
      const labelCandidate = (afterTotalMatch ? afterTotalMatch[1] : totalLine)
        .replace(/R\$\s*[\d.,]+/gi, '')
        .replace(/\d+(?:[.\s]\d{3})*(?:[.,]\d+)?\s*(?:kg|kilos?|quilos?|un|pç|pcs?)?/gi, ' ')
        .replace(/[|;:\t]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const matchedTotalStore =
        inlineStore ||
        (labelCandidate ? matchStoreReference(labelCandidate, stores) : null) ||
        (activeStore?.storeId
          ? { storeId: activeStore.storeId, storeName: activeStore.storeName || activeStore.rawLabel }
          : null);

      const kgMatchTotal = totalLine.match(
        /(\d{1,3}(?:[.\s]\d{3})*(?:[.,]\d{1,3})?|\d+(?:[.,]\d{1,3})?)\s*(?:kg|kilos?|quilos?)\b/i
      );
      let totalQtyKg = kgMatchTotal ? parseBrNumber(kgMatchTotal[1]) : 0;

      const moneyMatchTotal = totalLine.match(
        /R\$\s*(\d{1,3}(?:[.\s]\d{3})*(?:[.,]\d{2})?|\d+(?:[.,]\d{2})?)/i
      );
      const revenueR$ = moneyMatchTotal ? parseBrNumber(moneyMatchTotal[1]) : undefined;

      if (totalQtyKg <= 0) {
        // Remove valores com R$ e códigos iniciais de loja (ex.: 01 - CM SANTA ROSA) antes de ler a coluna QTDE
        const strippedForQty = totalLine
          .replace(/R\$\s*[\d.,]+/gi, '')
          .replace(/\btotal\s+(?:de\s+|da\s+|do\s+)?(?:filial\s+|loja\s+)?\d{1,3}\b/i, '');
        const nums = Array.from(
          strippedForQty.matchAll(/(\d{1,3}(?:\.\d{3})*(?:,\d{1,3})|\d+(?:[.,]\d{1,3})?)/g)
        )
          .map(m => parseBrNumber(m[1]))
          .filter(n => n > 0 && n < 500000);
        if (nums.length > 0) {
          totalQtyKg = nums[0];
        }
      }

      if (totalQtyKg > 0 && (matchedTotalStore || labelCandidate.length >= 3)) {
        const key = matchedTotalStore?.storeId
          ? matchedTotalStore.storeId
          : `raw:${normalizeTextForClassification(labelCandidate || totalLine)}`;
        storeTotalsMap.set(key, {
          storeId: matchedTotalStore?.storeId,
          storeName: matchedTotalStore?.storeName || labelCandidate || totalLine,
          rawLabel: line,
          totalQtyKg: Number(totalQtyKg.toFixed(2)),
          revenueR$,
          source: 'report_total_row',
        });
      }
      continue;
    }

    // Se a linha é um cabeçalho de filial/loja (sem corte bovino), atualiza o contexto da filial ativa
    if (!hasCutWord) {
      if (inlineStore) {
        activeStore = {
          storeId: inlineStore.storeId,
          storeName: inlineStore.storeName,
          rawLabel: line,
        };
      } else {
        const explicitStoreHeader = line.match(
          /^(?:filial|loja|unidade|supermercado|rede|emp)\s*[:\-–]?\s*([A-Za-zÀ-ÿ0-9\s.\-_/]{3,50})$/i
        );
        if (explicitStoreHeader) {
          const cleanHeader = explicitStoreHeader[1].trim();
          const headerMatched = stores.length > 0 ? matchStoreReference(cleanHeader, stores) : null;
          activeStore = headerMatched
            ? { storeId: headerMatched.storeId, storeName: headerMatched.storeName, rawLabel: cleanHeader }
            : { rawLabel: cleanHeader };
        }
      }
      continue;
    }

    // Evita linhas de totalização sem corte específico
    if (/^(total geral|total de |total da |total do |resumo|subtotal|relatorio|pagina)\b/i.test(norm)) {
      continue;
    }

    // Em streams de PDF, o nome do corte pode estar em uma linha ("CARNE BOV ACEM kg")
    // e o peso na linha imediatamente seguinte ("304,17"). Se a linha atual não tiver número,
    // verifica se a próxima linha contém apenas valores numéricos/pesos da tabela.
    const hasNumberInCurrentLine = /\d+(?:[.,]\d+)?/.test(line.replace(/^\s*\d{1,6}\s*[-–|]\s*/, ''));
    if (!hasNumberInCurrentLine && idx + 1 < rawLines.length) {
      const nextLine = rawLines[idx + 1];
      const nextNorm = normalizeTextForClassification(nextLine);
      const nextHasCut = knownCutHints.some(h => nextNorm.includes(normalizeTextForClassification(h)));
      const nextHasStore = stores.length > 0 ? Boolean(matchStoreReference(nextLine, stores)) : false;
      if (!nextHasCut && !nextHasStore && /\d+(?:[.,]\d+)?/.test(nextLine)) {
        line = `${line} ${nextLine}`;
        idx += 1;
      }
    }

    const rowStore = inlineStore
      ? { storeId: inlineStore.storeId, storeName: inlineStore.storeName, rawLabel: line }
      : activeStore;

    // Procura explicitamente por "<numero> kg"
    const kgMatch = line.match(
      /(\d{1,3}(?:[.\s]\d{3})*(?:[.,]\d{1,3})?|\d+(?:[.,]\d{1,3})?)\s*(?:kg|kilos?|quilos?)\b/i
    );
    let weightKg = kgMatch ? parseBrNumber(kgMatch[1]) : 0;

    // Captura valor financeiro R$ se houver
    const moneyMatch = line.match(/R\$\s*(\d{1,3}(?:[.\s]\d{3})*(?:[.,]\d{2})?|\d+(?:[.,]\d{2})?)/i);
    const revenueR$ = moneyMatch ? parseBrNumber(moneyMatch[1]) : undefined;

    // Nome do corte = parte textual após remover números/pesos/separadores e eventuais prefixos de loja
    let cutSource = line;
    if (inlineStore && /[|;\t]|[-–]\s*/.test(line)) {
      const parts = line
        .split(/[|;\t]+/)
        .map(p => p.trim())
        .filter(Boolean);
      const cutPart = parts.find(p =>
        knownCutHints.some(h => normalizeTextForClassification(p).includes(normalizeTextForClassification(h)))
      );
      if (cutPart) cutSource = cutPart;
    }

    const cutName = cutSource
      .replace(/R\$\s*[\d.,]+/gi, '')
      .replace(/(\d{1,3}(?:[.\s]\d{3})*(?:[.,]\d{1,3})?|\d+(?:[.,]\d{1,3})?)\s*(?:kg|kilos?|quilos?|pç|pcs?|un)?/gi, ' ')
      .replace(/^\s*\d{2,6}\s*[-–|]?\s*/, '')
      .replace(/[|;:\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (weightKg <= 0) {
      const withoutMoney = line.replace(/R\$\s*[\d.,]+/gi, '');
      const nums = Array.from(withoutMoney.matchAll(/(\d{1,3}(?:\.\d{3})*(?:,\d{1,3})|\d+(?:[.,]\d{1,3})?)/g))
        .map(m => parseBrNumber(m[1]))
        .filter(n => n > 0 && n < 500000);
      if (nums.length > 0) {
        // Se o primeiro número for um código inteiro de produto (ex.: 10452) e houver outro número depois, usa o peso
        weightKg = nums.length > 1 && nums[0] > 999 && Number.isInteger(nums[0]) ? nums[1] : nums[0];
      }
    }

    if (weightKg > 0 && cutName.length >= 3) {
      const classified = classifyBeefCut(cutName);
      items.push({
        id: `cut-${Date.now()}-${idx}`,
        cutName,
        rawStore: rowStore?.rawLabel,
        matchedStoreId: rowStore?.storeId,
        matchedStoreName: rowStore?.storeName,
        category: classified.category,
        desossaGroup: classified.desossaGroup,
        weightKg: Number(weightKg.toFixed(2)),
        revenueR$,
        matchedBy: classified.matchedBy,
      });
    } else {
      unclassifiedLines.push(line);
    }
  }

  return {
    items,
    storeTotals: Array.from(storeTotalsMap.values()),
    unclassifiedLines,
  };
}

/**
 * Retorna o peso padrão ativo de "Desossa: Carcaça" da Planilha de Compras
 * (Carcaça Inteira = carcassWeight; Meia Carcaça = Math.round(carcassWeight / 2)).
 */
export function getEffectiveDesossaCarcassDivisor(
  yieldParams?: Partial<YieldParams> | null,
  basisOverride?: 'carcass' | 'piece'
): number {
  const rawWeight = Number(yieldParams?.carcassWeight) || 240;
  const basis = basisOverride || yieldParams?.basis || 'carcass';
  const divisor = basis === 'piece' ? Math.round(rawWeight / 2) : rawWeight;
  return Math.max(1, divisor);
}

/**
 * Calcula a coluna VENDA da Planilha de Compras a partir do total da coluna QTDE da loja
 * dividido pelo padrão de "Desossa: Carcaça" e arredondado para o inteiro exato.
 */
export function calculateSheetVendaFromReportQty(
  totalQtyKg: number,
  carcassWeightKg: number
): { exactBois: number; roundedVenda: number } {
  const safeDivisor = Math.max(1, Number(carcassWeightKg) || 1);
  const safeQty = Math.max(0, Number(totalQtyKg) || 0);
  const exactBois = safeQty / safeDivisor;
  return {
    exactBois: Number(exactBois.toFixed(2)),
    roundedVenda: Math.round(exactBois),
  };
}

export interface SheetStoreVendaResolution {
  key: string;
  storeId?: string;
  storeName: string;
  rawLabel?: string;
  isUnmappedStore: boolean;
  totalQtyKg: number;
  sumOfCutsKg: number;
  reportTotalQtyKg?: number;
  source: 'report_total_row' | 'sum_of_cuts';
  itemsCount: number;
  carcassWeightKg: number;
  exactBois: number;
  roundedVenda: number;
}

/**
 * Consolida o total de quantidade (QTDE) de cada loja presente no relatório importado
 * priorizando a linha explícita "TOTAL DE <LOJA>" (coluna QTDE) quando encontrada e usando
 * o somatório dos cortes da filial como fallback automático.
 */
export function resolveStoreTotalsForSheetVenda(
  importResult: Pick<PdfSalesImportResult, 'items' | 'storeTotals'>,
  stores: StoreRefLike[],
  carcassWeightKg: number
): SheetStoreVendaResolution[] {
  const safeDivisor = Math.max(1, Number(carcassWeightKg) || 1);

  const itemsByStoreId = new Map<string, { sumKg: number; count: number; rawLabel?: string }>();
  const unmappedItemsByKey = new Map<
    string,
    { rawLabel: string; sumKg: number; count: number }
  >();

  for (const item of importResult.items || []) {
    const kg = Number(item.weightKg) || 0;
    if (kg <= 0) continue;
    if (item.matchedStoreId) {
      const prev = itemsByStoreId.get(item.matchedStoreId) || { sumKg: 0, count: 0 };
      itemsByStoreId.set(item.matchedStoreId, {
        sumKg: prev.sumKg + kg,
        count: prev.count + 1,
        rawLabel: prev.rawLabel || item.rawStore,
      });
    } else if (item.rawStore && item.rawStore.trim().length > 0) {
      const rawLabel = item.rawStore.trim();
      const rawKey = `raw:${normalizeTextForClassification(rawLabel)}`;
      const prev = unmappedItemsByKey.get(rawKey) || { rawLabel, sumKg: 0, count: 0 };
      unmappedItemsByKey.set(rawKey, {
        rawLabel: prev.rawLabel,
        sumKg: prev.sumKg + kg,
        count: prev.count + 1,
      });
    }
  }

  const reportTotalsByStoreId = new Map<string, PdfSalesStoreTotal>();
  const unmappedReportTotals = new Map<string, PdfSalesStoreTotal>();

  for (const st of importResult.storeTotals || []) {
    const qty = Number(st.totalQtyKg) || 0;
    if (qty <= 0) continue;
    const resolvedMatch =
      st.storeId && stores.some(s => s.id === st.storeId)
        ? { storeId: st.storeId, storeName: stores.find(s => s.id === st.storeId)!.name }
        : matchStoreReference(st.storeName || st.rawLabel, stores);

    if (resolvedMatch) {
      const existing = reportTotalsByStoreId.get(resolvedMatch.storeId);
      // Em caso de importação acumulada da mesma loja, preserva o maior/mais recente ou soma se for de arquivos diferentes já mesclados
      reportTotalsByStoreId.set(resolvedMatch.storeId, {
        ...st,
        storeId: resolvedMatch.storeId,
        storeName: resolvedMatch.storeName,
        totalQtyKg: existing
          ? Number((existing.totalQtyKg + qty).toFixed(2))
          : Number(qty.toFixed(2)),
        source: 'report_total_row',
      });
    } else {
      const rawLabel = (st.storeName || st.rawLabel || '').trim();
      if (!rawLabel) continue;
      const rawKey = `raw:${normalizeTextForClassification(rawLabel)}`;
      const existing = unmappedReportTotals.get(rawKey);
      unmappedReportTotals.set(rawKey, {
        ...st,
        storeName: rawLabel,
        totalQtyKg: existing
          ? Number((existing.totalQtyKg + qty).toFixed(2))
          : Number(qty.toFixed(2)),
        source: 'report_total_row',
      });
    }
  }

  const resolved: SheetStoreVendaResolution[] = [];

  // 1. Filiais oficiais cadastradas (preservando ordem da planilha)
  for (const store of stores) {
    const reportTot = reportTotalsByStoreId.get(store.id);
    const itemsAgg = itemsByStoreId.get(store.id);
    if (!reportTot && !itemsAgg) continue;

    const sumOfCutsKg = Number((itemsAgg?.sumKg || 0).toFixed(2));
    const hasExplicitReportTotal = Boolean(reportTot && reportTot.totalQtyKg > 0);
    const totalQtyKg = hasExplicitReportTotal
      ? Number(reportTot!.totalQtyKg.toFixed(2))
      : sumOfCutsKg;
    const { exactBois, roundedVenda } = calculateSheetVendaFromReportQty(totalQtyKg, safeDivisor);

    resolved.push({
      key: store.id,
      storeId: store.id,
      storeName: store.name,
      rawLabel: reportTot?.rawLabel || itemsAgg?.rawLabel,
      isUnmappedStore: false,
      totalQtyKg,
      sumOfCutsKg,
      reportTotalQtyKg: hasExplicitReportTotal ? reportTot!.totalQtyKg : undefined,
      source: hasExplicitReportTotal ? 'report_total_row' : 'sum_of_cuts',
      itemsCount: itemsAgg?.count || 0,
      carcassWeightKg: safeDivisor,
      exactBois,
      roundedVenda,
    });
  }

  // 2. Filiais detectadas no relatório que ainda aguardam vínculo manual
  const unmappedKeys = new Set<string>([
    ...unmappedReportTotals.keys(),
    ...unmappedItemsByKey.keys(),
  ]);

  for (const rawKey of unmappedKeys) {
    const reportTot = unmappedReportTotals.get(rawKey);
    const itemsAgg = unmappedItemsByKey.get(rawKey);
    const sumOfCutsKg = Number((itemsAgg?.sumKg || 0).toFixed(2));
    const hasExplicitReportTotal = Boolean(reportTot && reportTot.totalQtyKg > 0);
    const totalQtyKg = hasExplicitReportTotal
      ? Number(reportTot!.totalQtyKg.toFixed(2))
      : sumOfCutsKg;
    if (totalQtyKg <= 0) continue;

    const { exactBois, roundedVenda } = calculateSheetVendaFromReportQty(totalQtyKg, safeDivisor);
    resolved.push({
      key: rawKey,
      storeId: undefined,
      storeName: reportTot?.storeName || itemsAgg?.rawLabel || 'Filial não vinculada',
      rawLabel: reportTot?.rawLabel || itemsAgg?.rawLabel,
      isUnmappedStore: true,
      totalQtyKg,
      sumOfCutsKg,
      reportTotalQtyKg: hasExplicitReportTotal ? reportTot!.totalQtyKg : undefined,
      source: hasExplicitReportTotal ? 'report_total_row' : 'sum_of_cuts',
      itemsCount: itemsAgg?.count || 0,
      carcassWeightKg: safeDivisor,
      exactBois,
      roundedVenda,
    });
  }

  return resolved;
}

export function createInitialSlaughterhouseDraft(
  stores: Store[],
  suppliers: Supplier[],
  sheetRows: SheetRowData[],
  yieldParams?: Partial<YieldParams> | null
): SlaughterhouseOrderDraft {
  const standards = buildSlaughterhouseStandardsFromDesossa(yieldParams, false);
  const activeSupplier = suppliers.find(s => s.active) || suppliers[0];
  const today = new Date();
  const delivery = new Date(today.getTime() + 86400000);
  const toIso = (d: Date) => d.toISOString().slice(0, 10);

  const storeRows: SlaughterhouseStoreOrderRow[] = stores.map(store => {
    const sheetRow = sheetRows.find(r => r.storeId === store.id);
    return {
      storeId: store.id,
      storeName: store.name,
      pedidoDianteiro: 0,
      pedidoTraseiro: 0,
      pedidoCoxao: 0,
      pedidoAlcatrao: Number(sheetRow?.pedidoAlcatraoReal || 0),
      pedidoCostela: Number(sheetRow?.pedidoCostelaReal || 0),
      sales: {
        dianteiroKg: 0,
        traseiroKg: 0,
        coxaoKg: 0,
        alcatraoKg: 0,
        costelaKg: 0,
      },
    };
  });

  return {
    supplierId: activeSupplier?.id || '',
    supplierName: activeSupplier?.tradeName || activeSupplier?.name || 'Selecionar Frigorífico',
    orderNumber: `PF-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}-${Math.floor(100 + Math.random() * 899)}`,
    orderDate: toIso(today),
    deliveryDate: toIso(delivery),
    buyer: 'Patrick Pessoa (Diretoria de Compras)',
    paymentTerms: activeSupplier?.paymentTerms || '14 dias',
    notes: 'Pedido gerado pelo módulo Pedido por Frigorífico com base na Desossa e Planilha Matriz.',
    standards,
    storeRows,
    lastPdfImport: null,
    updatedAt: Date.now(),
  };
}

export function buildSlaughterhouseReportRows(
  storeRows: SlaughterhouseStoreOrderRow[],
  sheetRows: SheetRowData[],
  standards: Record<SlaughterhouseCutCategory, SlaughterhouseCategoryStandard>,
  yieldParams?: Partial<YieldParams> | null
): {
  reportRows: SlaughterhouseOrderReportRow[];
  totals: {
    pedidoDianteiro: number;
    pedidoTraseiro: number;
    pedidoCoxao: number;
    pedidoAlcatrao: number;
    pedidoCostela: number;
    totalPieces: number;
    totalWeightKg: number;
    totalCostR$: number;
    stockDianteiroPc: number;
    stockTraseiroPc: number;
    stockCoxaoPc: number;
    stockAlcatraoPc: number;
    stockCostelaPc: number;
    salesDianteiroKg: number;
    salesTraseiroKg: number;
    salesCoxaoKg: number;
    salesAlcatraoKg: number;
    salesCostelaKg: number;
    salesDianteiroPc: number;
    salesTraseiroPc: number;
    salesCoxaoPc: number;
    salesAlcatraoPc: number;
    salesCostelaPc: number;
  };
} {
  const totals = {
    pedidoDianteiro: 0,
    pedidoTraseiro: 0,
    pedidoCoxao: 0,
    pedidoAlcatrao: 0,
    pedidoCostela: 0,
    totalPieces: 0,
    totalWeightKg: 0,
    totalCostR$: 0,
    stockDianteiroPc: 0,
    stockTraseiroPc: 0,
    stockCoxaoPc: 0,
    stockAlcatraoPc: 0,
    stockCostelaPc: 0,
    salesDianteiroKg: 0,
    salesTraseiroKg: 0,
    salesCoxaoKg: 0,
    salesAlcatraoKg: 0,
    salesCostelaKg: 0,
    salesDianteiroPc: 0,
    salesTraseiroPc: 0,
    salesCoxaoPc: 0,
    salesAlcatraoPc: 0,
    salesCostelaPc: 0,
  };

  const reportRows: SlaughterhouseOrderReportRow[] = storeRows.map(sr => {
    const matchedSheet = sheetRows.find(r => r.storeId === sr.storeId) || {
      storeId: sr.storeId,
      storeName: sr.storeName,
      pedidoDianteiro: 0,
      pedidoTraseiro: 0,
      pedidoCoxao: 0,
      pedidoAlcatrao: 0,
      pedidoCostelaGaucha: 0,
      boiAVenda: 0,
      sugestaoPedido: 0,
      pTransito: 0,
      camaraDianteiro: 0,
      camaraTraseiro: 0,
      camaraCoxao: 0,
      camaraAlcatrao: 0,
      somaDoTraseiro: 0,
      camaraCostelaGaucha: 0,
      alcatra: 0,
      contraFile: 0,
      costelaCong: 0,
      totalAlcatrao: 0,
      picanha: 0,
      fileMignon: 0,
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
      bandaKg: 0,
      bandaPecas: 0,
      costelaSuinaPecas: 0,
      pernilPecas: 0,
    };

    const stock = calculateStoreStockFromSheetRow(matchedSheet, standards, yieldParams);
    const salesPc = getSalesPiecesBreakdown(sr.sales, standards);

    const pDiant = Math.max(0, Math.round(Number(sr.pedidoDianteiro) || 0));
    const pTras = Math.max(0, Math.round(Number(sr.pedidoTraseiro) || 0));
    const pCox = Math.max(0, Math.round(Number(sr.pedidoCoxao) || 0));
    const pAlc = Math.max(0, Math.round(Number(sr.pedidoAlcatrao) || 0));
    const pCost = Math.max(0, Math.round(Number(sr.pedidoCostela) || 0));

    const wDiant = pDiant * standards.dianteiro.standardWeightKg;
    const wTras = pTras * standards.traseiro.standardWeightKg;
    const wCox = pCox * standards.coxao.standardWeightKg;
    const wAlc = pAlc * standards.alcatrao.standardWeightKg;
    const wCost = pCost * standards.costela.standardWeightKg;

    const totalPieces = pDiant + pTras + pCox + pAlc + pCost;
    const totalWeightKg = Number((wDiant + wTras + wCox + wAlc + wCost).toFixed(2));
    const totalCostR$ = Number(
      (
        wDiant * standards.dianteiro.costPerKg +
        wTras * standards.traseiro.costPerKg +
        wCox * standards.coxao.costPerKg +
        wAlc * standards.alcatrao.costPerKg +
        wCost * standards.costela.costPerKg
      ).toFixed(2)
    );

    totals.pedidoDianteiro += pDiant;
    totals.pedidoTraseiro += pTras;
    totals.pedidoCoxao += pCox;
    totals.pedidoAlcatrao += pAlc;
    totals.pedidoCostela += pCost;
    totals.totalPieces += totalPieces;
    totals.totalWeightKg += totalWeightKg;
    totals.totalCostR$ += totalCostR$;

    totals.stockDianteiroPc += stock.dianteiro.pieces;
    totals.stockTraseiroPc += stock.traseiro.pieces;
    totals.stockCoxaoPc += stock.coxao.pieces;
    totals.stockAlcatraoPc += stock.alcatrao.pieces;
    totals.stockCostelaPc += stock.costela.pieces;

    const sDiantKg = Math.round(Number(sr.sales.dianteiroKg) || 0);
    const sTrasKg = Math.round(Number(sr.sales.traseiroKg) || 0);
    const sCoxKg = Math.round(Number(sr.sales.coxaoKg) || 0);
    const sAlcKg = Math.round(Number(sr.sales.alcatraoKg) || 0);
    const sCostKg = Math.round(Number(sr.sales.costelaKg) || 0);

    totals.salesDianteiroKg += sDiantKg;
    totals.salesTraseiroKg += sTrasKg;
    totals.salesCoxaoKg += sCoxKg;
    totals.salesAlcatraoKg += sAlcKg;
    totals.salesCostelaKg += sCostKg;

    totals.salesDianteiroPc += Math.round(salesPc.dianteiroPecas);
    totals.salesTraseiroPc += Math.round(salesPc.traseiroPecas);
    totals.salesCoxaoPc += Math.round(salesPc.coxaoPecas);
    totals.salesAlcatraoPc += Math.round(salesPc.alcatraoPecas);
    totals.salesCostelaPc += Math.round(salesPc.costelaPecas);

    return {
      storeId: sr.storeId,
      storeName: sr.storeName,
      stock: {
        dianteiroPecas: stock.dianteiro.pieces,
        dianteiroKg: stock.dianteiro.kg,
        traseiroPecas: stock.traseiro.pieces,
        traseiroKg: stock.traseiro.kg,
        coxaoPecas: stock.coxao.pieces,
        coxaoKg: stock.coxao.kg,
        alcatraoPecas: stock.alcatrao.pieces,
        alcatraoKg: stock.alcatrao.kg,
        costelaPecas: stock.costela.pieces,
        costelaKg: stock.costela.kg,
      },
      sales: {
        dianteiroKg: sDiantKg,
        dianteiroPecas: Math.round(salesPc.dianteiroPecas),
        traseiroKg: sTrasKg,
        traseiroPecas: Math.round(salesPc.traseiroPecas),
        coxaoKg: sCoxKg,
        coxaoPecas: Math.round(salesPc.coxaoPecas),
        alcatraoKg: sAlcKg,
        alcatraoPecas: Math.round(salesPc.alcatraoPecas),
        costelaKg: sCostKg,
        costelaPecas: Math.round(salesPc.costelaPecas),
      },
      order: {
        pedidoDianteiro: pDiant,
        pedidoTraseiro: pTras,
        pedidoCoxao: pCox,
        pedidoAlcatrao: pAlc,
        pedidoCostela: pCost,
        totalPieces,
        totalWeightKg,
        totalCostR$,
      },
    };
  });

  totals.totalWeightKg = Number(totals.totalWeightKg.toFixed(2));
  totals.totalCostR$ = Number(totals.totalCostR$.toFixed(2));
  totals.salesDianteiroKg = Number(totals.salesDianteiroKg.toFixed(2));
  totals.salesTraseiroKg = Number(totals.salesTraseiroKg.toFixed(2));
  totals.salesCoxaoKg = Number(totals.salesCoxaoKg.toFixed(2));
  totals.salesAlcatraoKg = Number(totals.salesAlcatraoKg.toFixed(2));
  totals.salesCostelaKg = Number(totals.salesCostelaKg.toFixed(2));
  totals.salesDianteiroPc = Number(totals.salesDianteiroPc.toFixed(2));
  totals.salesTraseiroPc = Number(totals.salesTraseiroPc.toFixed(2));
  totals.salesCoxaoPc = Number(totals.salesCoxaoPc.toFixed(2));
  totals.salesAlcatraoPc = Number(totals.salesAlcatraoPc.toFixed(2));
  totals.salesCostelaPc = Number(totals.salesCostelaPc.toFixed(2));

  return { reportRows, totals };
}
