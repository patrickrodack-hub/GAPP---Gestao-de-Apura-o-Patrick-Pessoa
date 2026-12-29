import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { SheetRowData } from '../../types/erp';
import { 
  BOX_MEAT_WEIGHTS_KG,
  calculateSheetTotals, 
  calculateSheetFooterRealMetrics,
  formatCurrencyBRL,
  recalculateRowOrderFormulas,
  recalculateRowsForDesossaChange,
  CutYieldWeights,
  getCutYieldWeightsFromSimulation,
  getEffectiveDesossaCarcassWeight
} from '../../services/calculationService';
import { StorageService } from '../../services/storageService';
import { 
  auditSheetFormulas, 
  isFormulaField 
} from '../../services/formulaAuditService';
import { 
  FileSpreadsheet, 
  Search, 
  Check, 
  Info, 
  Sparkles, 
  ArrowDown, 
  ArrowUp, 
  ArrowLeft, 
  ArrowRight, 
  Download, 
  ShoppingCart, 
  CheckCircle2, 
  Scissors, 
  X,
  Edit2,
  Eraser,
  ShieldCheck,
  Lock,
  Unlock,
  AlertTriangle,
  Save,
  History,
  Calendar,
  Printer,
  FileText,
  FileUp,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { ClearDataModal } from '../modals/ClearDataModal';
import { FormulaAuditModal } from '../modals/FormulaAuditModal';
import { SaveSheetModal } from '../modals/SaveSheetModal';
import { SheetHistoryModal } from '../modals/SheetHistoryModal';
import { PrintSpreadsheetModal } from '../modals/PrintSpreadsheetModal';
import { PrintReportModal } from '../modals/PrintReportModal';
import { SheetSalesImportModal } from '../modals/SheetSalesImportModal';
import { SheetSnapshotRecord, Store, YieldParams } from '../../types/erp';

interface SheetTabProps {
  rows: SheetRowData[];
  stores?: Store[];
  yieldParams?: YieldParams | any;
  onUpdateRow: (updatedRow: SheetRowData) => void;
  onUpdateMultiple: (rows: SheetRowData[]) => void;
  onExportXLSX?: () => void;
  onOpenPurchaseOrder?: () => void;
  sheetSnapshots?: SheetSnapshotRecord[];
  onSaveSheetSnapshot?: (name?: string, author?: string, notes?: string) => void;
  onRestoreSheetSnapshot?: (snapshot: SheetSnapshotRecord) => void;
  onDeleteSheetSnapshot?: (id: string) => void;
  onUpdateYieldParams?: (params: any) => void;
  onNavigateToYieldTab?: () => void;
}

// Sequence of editable columns matching the EXACT left-to-right display order in the matrix
export const EDITABLE_COLUMNS: { field: keyof SheetRowData; label: string; group: string }[] = [
  // 1. DADOS PEDIDO
  { field: 'pedidoDianteiro', label: 'Ped. Dianteiro', group: 'Pedido' },
  { field: 'pedidoTraseiro', label: 'Ped. Traseiro', group: 'Pedido' },
  { field: 'pedidoCoxao', label: 'Ped. Coxão', group: 'Pedido' },
  { field: 'pedidoAlcatrao', label: 'Alcatrão Estoque', group: 'Pedido' },
  { field: 'pedidoAlcatraoReal', label: 'PEDIDO ALCATRÃO', group: 'Pedido' },
  { field: 'pedidoCostelaGaucha', label: 'Costela G. Estoque', group: 'Pedido' },
  { field: 'pedidoCostelaReal', label: 'PEDIDO COSTELA', group: 'Pedido' },
  { field: 'venda', label: 'Venda (Giro)', group: 'Pedido' },
  { field: 'pedidoFinal', label: 'Pedido (Qtd Real)', group: 'Pedido' },
  { field: 'pTransito', label: 'Peça Trânsito', group: 'Pedido' },

  // 2. PEÇA INTEIRA CÂMARA
  { field: 'camaraDianteiro', label: 'Câm. Dianteiro', group: 'Câmara' },
  { field: 'camaraTraseiro', label: 'Câm. Traseiro', group: 'Câmara' },
  { field: 'camaraCoxao', label: 'Câm. Coxão', group: 'Câmara' },
  { field: 'camaraAlcatrao', label: 'Câm. Alcatrão', group: 'Câmara' },
  { field: 'camaraCostelaGaucha', label: 'Câm. Costela Gaúcha', group: 'Câmara' },

  // 3. BALCÃO / CÂMARA / DESOSSA (NOBRES)
  { field: 'alcatra', label: 'Alcatra Pç', group: 'Balcão/Nobres' },
  { field: 'contraFile', label: 'Contra Filé Pç', group: 'Balcão/Nobres' },
  { field: 'picanha', label: 'Picanha Pç', group: 'Balcão/Nobres' },
  { field: 'fileMignon', label: 'Filé Mignon Pç', group: 'Balcão/Nobres' },
  { field: 'costelaCong', label: 'Cost. Cong.', group: 'Balcão/Nobres' },

  // 4. BALCÃO DE DESOSSA (DIANTEIRO)
  { field: 'paletaPecas', label: 'Paleta Pç', group: 'Dianteiro' },
  { field: 'acemPecas', label: 'Acém Pç', group: 'Dianteiro' },
  { field: 'peitoPecas', label: 'Peito Pç', group: 'Dianteiro' },
  { field: 'musculoPecas', label: 'Músculo Pç', group: 'Dianteiro' },

  // 5. BALCÃO DE DESOSSA (TRASEIRO / COXÃO)
  { field: 'chaPecas', label: 'Chã Pç', group: 'Coxão' },
  { field: 'patinhoPecas', label: 'Patinho Pç', group: 'Coxão' },
  { field: 'lagartoRedondoPecas', label: 'Lag. Red. Pç', group: 'Coxão' },
  { field: 'lagartoPlanoPecas', label: 'Lag. Plano Pç', group: 'Coxão' },

  // 6. CARNE EM CAIXA (23kg / 25kg por caixa)
  { field: 'alcatraCaixa', label: 'Alcatra Cx (23kg)', group: 'Carne em Caixa' },
  { field: 'contraFileCaixa', label: 'Contra Filé Cx (23kg)', group: 'Carne em Caixa' },
  { field: 'acemCaixa', label: 'Acém Cx (25kg)', group: 'Carne em Caixa' },
  { field: 'paletaCaixa', label: 'Paleta Cx (25kg)', group: 'Carne em Caixa' },
  { field: 'peitoCaixa', label: 'Peito Cx (25kg)', group: 'Carne em Caixa' },

  // 7. CÂMARA / BALCÃO E DESOSSA (SUÍNO / BANDA)
  { field: 'bandaPecas', label: 'Banda Pç', group: 'Suíno/Banda' },
  { field: 'bandaVenda', label: 'Venda (Banda)', group: 'Suíno/Banda' },
  { field: 'bandaPedido', label: 'Pedido (Banda)', group: 'Suíno/Banda' },
  { field: 'costelaSuinaPecas', label: 'Costela Suína', group: 'Suíno/Banda' },
  { field: 'pernilPecas', label: 'Pernil', group: 'Suíno/Banda' },
];

export const SheetTab: React.FC<SheetTabProps> = ({ 
  rows, 
  stores,
  yieldParams,
  onUpdateRow, 
  onUpdateMultiple,
  onExportXLSX,
  onOpenPurchaseOrder,
  sheetSnapshots,
  onSaveSheetSnapshot,
  onRestoreSheetSnapshot,
  onDeleteSheetSnapshot,
  onUpdateYieldParams,
  onNavigateToYieldTab
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [isFormulaProtected, setIsFormulaProtected] = useState(true);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isSalesImportModalOpen, setIsSalesImportModalOpen] = useState(false);
  const [salesImportNotice, setSalesImportNotice] = useState<string | null>(null);

  // Fullscreen Elevated Overlay & Auto-Fit States (zero scrollbars by default in fullscreen)
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenViewMode, setFullscreenViewMode] = useState<'fit' | 'scroll'>('fit');
  const [manualZoom, setManualZoom] = useState<number>(1);
  const [fitScale, setFitScale] = useState<number>(1);
  const [tableNaturalSize, setTableNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  
  // Snapshots & History States
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [localSnapshots, setLocalSnapshots] = useState<SheetSnapshotRecord[]>(() => {
    return sheetSnapshots || StorageService.getSheetSnapshots();
  });

  useEffect(() => {
    if (sheetSnapshots) {
      setLocalSnapshots(sheetSnapshots);
    }
  }, [sheetSnapshots]);

  const handleConfirmSave = (name: string, author: string, notes?: string) => {
    if (onSaveSheetSnapshot) {
      onSaveSheetSnapshot(name, author, notes);
    } else {
      const snapshot = StorageService.createSnapshotFromRows(rows, name, author, 'MANUAL_SHEET', notes);
      const updated = StorageService.addSheetSnapshot(snapshot);
      setLocalSnapshots(updated);
    }
  };

  const handleRestore = (snapshot: SheetSnapshotRecord) => {
    if (onRestoreSheetSnapshot) {
      onRestoreSheetSnapshot(snapshot);
    } else {
      onUpdateMultiple(snapshot.rows);
      StorageService.saveSheetRows(snapshot.rows);
    }
  };

  const handleDelete = (id: string) => {
    if (onDeleteSheetSnapshot) {
      onDeleteSheetSnapshot(id);
    } else {
      const updated = StorageService.deleteSheetSnapshot(id);
      setLocalSnapshots(updated);
    }
  };
  
  // Excel Navigation States
  // selectedCell: active cell coordinates in the visible matrix
  const [selectedCell, setSelectedCell] = useState<{ rowIdx: number; colIdx: number } | null>(null);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [tempValue, setTempValue] = useState<string>('');

  const tableContainerRef = useRef<HTMLDivElement | null>(null);
  const fullscreenViewportRef = useRef<HTMLDivElement | null>(null);
  const tableRef = useRef<HTMLTableElement | null>(null);
  const cellInputRef = useRef<HTMLInputElement | null>(null);
  const cellRefs = useRef<{ [key: string]: HTMLTableCellElement | null }>({});
  const isNavigatingRef = useRef<boolean>(false);

  const [yieldBasis, setYieldBasis] = useState<'carcass' | 'piece'>(() => {
    if (yieldParams?.basis) return yieldParams.basis;
    const p = StorageService.getYieldParams();
    return p.basis || 'carcass';
  });

  useEffect(() => {
    if (yieldParams?.basis && yieldParams.basis !== yieldBasis) {
      setYieldBasis(yieldParams.basis);
    }
  }, [yieldParams?.basis]);

  const activeYieldParams = useMemo(() => {
    return yieldParams || StorageService.getYieldParams();
  }, [yieldParams]);

  // Peso da Carcaça / Lote vinculado e importado sempre do módulo de Análise Técnica de Rendimento e Desossa do Boi
  const technicalCarcassWeight = activeYieldParams.carcassWeight || 240;

  // Divisor ativo exibido em "Desossa: Carcaça XXkg" (ou "Meia Carcaça XXkg")
  const effectiveDesossaCarcassWeight = useMemo(() => {
    return getEffectiveDesossaCarcassWeight(technicalCarcassWeight, yieldBasis);
  }, [technicalCarcassWeight, yieldBasis]);

  // Input inline editável para o valor exato de Desossa diretamente no cabeçalho da planilha
  const [desossaWeightInput, setDesossaWeightInput] = useState<string>(() =>
    String(effectiveDesossaCarcassWeight)
  );
  useEffect(() => {
    setDesossaWeightInput(String(effectiveDesossaCarcassWeight));
  }, [effectiveDesossaCarcassWeight]);

  // Multiplicadores dos cortes calculados dinamicamente com base no Peso Real informado em Desossa + parâmetros reais do ERP
  const currentCutWeights: CutYieldWeights = useMemo(() => {
    return getCutYieldWeightsFromSimulation(technicalCarcassWeight, yieldBasis, activeYieldParams);
  }, [technicalCarcassWeight, yieldBasis, activeYieldParams]);

  const prevDivisorRef = useRef<number>(effectiveDesossaCarcassWeight);

  const recalculateRowsWithDesossaDivisor = useCallback(
    (
      sourceRows: SheetRowData[],
      cutWeights: CutYieldWeights,
      prevDivisor: number,
      nextDivisor: number
    ): SheetRowData[] => {
      return recalculateRowsForDesossaChange(sourceRows, prevDivisor, nextDivisor, cutWeights);
    },
    []
  );

  const handleCommitInlineDesossaWeight = useCallback(() => {
    const parsed = parseFloat(desossaWeightInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setDesossaWeightInput(String(effectiveDesossaCarcassWeight));
      return;
    }

    const sanitizedDisplayWeight = Math.max(1, Math.min(2000, Number(parsed.toFixed(2))));
    const nextCarcassWeight =
      yieldBasis === 'carcass'
        ? sanitizedDisplayWeight
        : Number((sanitizedDisplayWeight * 2).toFixed(2));
    const nextDivisor = getEffectiveDesossaCarcassWeight(nextCarcassWeight, yieldBasis);

    if (nextDivisor === effectiveDesossaCarcassWeight && nextCarcassWeight === technicalCarcassWeight) {
      setDesossaWeightInput(String(effectiveDesossaCarcassWeight));
      return;
    }

    const prevDivisor = effectiveDesossaCarcassWeight;
    prevDivisorRef.current = nextDivisor;

    const updatedParams = {
      ...activeYieldParams,
      carcassWeight: nextCarcassWeight,
      basis: yieldBasis,
    };

    if (onUpdateYieldParams) {
      onUpdateYieldParams(updatedParams);
    } else {
      StorageService.saveYieldParams(updatedParams);
      const newWeights = getCutYieldWeightsFromSimulation(nextCarcassWeight, yieldBasis, updatedParams);
      const updated = recalculateRowsWithDesossaDivisor(rows, newWeights, prevDivisor, nextDivisor);
      onUpdateMultiple(updated);
    }
  }, [
    desossaWeightInput,
    effectiveDesossaCarcassWeight,
    yieldBasis,
    technicalCarcassWeight,
    activeYieldParams,
    onUpdateYieldParams,
    rows,
    recalculateRowsWithDesossaDivisor,
    onUpdateMultiple,
  ]);

  const handleApplyImportedStoreSales = useCallback(
    (
      storeVendaMap: Record<string, { venda: number; totalQtyKg: number; exactBois: number }>,
      options: { clearAbsentStores: boolean }
    ) => {
      let updatedCount = 0;
      const updatedRows = rows.map((row) => {
        const entry = storeVendaMap[row.storeId];
        if (entry) {
          updatedCount += 1;
          const baseQtyKg = Number(Number(entry.totalQtyKg || 0).toFixed(2));
          const rounded = Math.round(entry.venda);
          return recalculateRowOrderFormulas(
            {
              ...row,
              vendaReportQtyKg: baseQtyKg,
              venda: rounded,
              boiAVenda: rounded,
            },
            currentCutWeights,
            effectiveDesossaCarcassWeight
          );
        }
        if (options.clearAbsentStores) {
          return recalculateRowOrderFormulas(
            {
              ...row,
              vendaReportQtyKg: 0,
              venda: 0,
              boiAVenda: 0,
            },
            currentCutWeights,
            effectiveDesossaCarcassWeight
          );
        }
        return row;
      });

      onUpdateMultiple(updatedRows);
      setSalesImportNotice(
        `Coluna VENDA atualizada em ${updatedCount} filial(is) usando Desossa: ${
          yieldBasis === 'carcass' ? 'Carcaça' : 'Meia Carcaça'
        } ${effectiveDesossaCarcassWeight}kg (arredondado para valor exato).`
      );
      window.setTimeout(() => {
        setSalesImportNotice((prev) =>
          prev && prev.includes(`${updatedCount} filial(is)`) ? null : prev
        );
      }, 6500);
    },
    [rows, currentCutWeights, onUpdateMultiple, effectiveDesossaCarcassWeight, yieldBasis]
  );

  // Real-time formula audit engine
  const auditReport = useMemo(() => {
    return auditSheetFormulas(rows, currentCutWeights);
  }, [rows, currentCutWeights]);

  const handleToggleYieldBasis = () => {
    const nextBasis: 'carcass' | 'piece' = yieldBasis === 'carcass' ? 'piece' : 'carcass';
    const prevDivisor = effectiveDesossaCarcassWeight;
    const nextDivisor = getEffectiveDesossaCarcassWeight(technicalCarcassWeight, nextBasis);

    prevDivisorRef.current = nextDivisor;
    setYieldBasis(nextBasis);
    const updatedParams = { ...activeYieldParams, basis: nextBasis };
    if (onUpdateYieldParams) {
      onUpdateYieldParams(updatedParams);
    } else {
      StorageService.saveYieldParams(updatedParams);
      const newWeights = getCutYieldWeightsFromSimulation(technicalCarcassWeight, nextBasis, updatedParams);
      const updated = recalculateRowsWithDesossaDivisor(rows, newWeights, prevDivisor, nextDivisor);
      onUpdateMultiple(updated);
    }
  };

  // Quando o peso da carcaça, a base (Carcaça / Meia Carcaça) ou parâmetros reais de rendimento mudarem, sincroniza todos os cálculos na planilha
  useEffect(() => {
    const prevDivisor = prevDivisorRef.current;
    const nextDivisor = effectiveDesossaCarcassWeight;
    prevDivisorRef.current = nextDivisor;

    const updated = recalculateRowsWithDesossaDivisor(rows, currentCutWeights, prevDivisor, nextDivisor);
    const hasChanged = updated.some((row, idx) => {
      const orig = rows[idx];
      return orig && (
        orig.totalAlcatrao !== row.totalAlcatrao ||
        orig.totalDianteiro !== row.totalDianteiro ||
        orig.totalCoxao !== row.totalCoxao ||
        orig.boi !== row.boi ||
        orig.venda !== row.venda ||
        orig.sugestaoPedido !== row.sugestaoPedido ||
        orig.vendaReportQtyKg !== row.vendaReportQtyKg
      );
    });
    if (hasChanged) {
      onUpdateMultiple(updated);
    }
  }, [technicalCarcassWeight, yieldBasis, effectiveDesossaCarcassWeight, currentCutWeights]);

  // Custos Negociados de Compra (Alcatrão, Costela G, Banda Suína e Boi Quarto)
  const [alcatraoCost, setAlcatraoCost] = useState<number>(() => {
    return yieldParams?.alcatraoCostKg || StorageService.getYieldParams()?.alcatraoCostKg || 29.00;
  });
  const [costelaCost, setCostelaCost] = useState<number>(() => {
    return yieldParams?.costelaCostKg || StorageService.getYieldParams()?.costelaCostKg || 25.50;
  });
  const [bandaCost, setBandaCost] = useState<number>(() => {
    return yieldParams?.bandaCostKg || StorageService.getYieldParams()?.bandaCostKg || 26.00;
  });
  const [boiCost, setBoiCost] = useState<number>(() => {
    return yieldParams?.costPerKg || StorageService.getYieldParams()?.costPerKg || 26.00;
  });
  useEffect(() => {
    if (yieldParams) {
      if (yieldParams.alcatraoCostKg) setAlcatraoCost(yieldParams.alcatraoCostKg);
      if (yieldParams.costelaCostKg) setCostelaCost(yieldParams.costelaCostKg);
      if (yieldParams.bandaCostKg) setBandaCost(yieldParams.bandaCostKg);
      if (yieldParams.costPerKg) setBoiCost(yieldParams.costPerKg);
    }
  }, [yieldParams]);

  const totals = calculateSheetTotals(rows);

  const footerMetrics = useMemo(() => {
    return calculateSheetFooterRealMetrics(
      rows,
      totals,
      {
        ...activeYieldParams,
        carcassWeight: technicalCarcassWeight,
        costPerKg: boiCost,
        alcatraoCostKg: alcatraoCost,
        costelaCostKg: costelaCost,
        bandaCostKg: bandaCost,
        basis: yieldBasis,
      },
      yieldBasis
    );
  }, [
    rows,
    totals,
    activeYieldParams,
    technicalCarcassWeight,
    boiCost,
    alcatraoCost,
    costelaCost,
    bandaCost,
    yieldBasis,
  ]);

  const filteredRows = rows.filter(r => 
    r.storeName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Focus and auto-select text in input automatically whenever edit mode starts or cell changes
  useEffect(() => {
    if (isEditing && cellInputRef.current) {
      cellInputRef.current.focus();
      cellInputRef.current.select();
    }
  }, [isEditing, selectedCell?.rowIdx, selectedCell?.colIdx]);

  const isCompactFit = isFullscreen && fullscreenViewMode === 'fit';
  const effectiveScale = fullscreenViewMode === 'fit' ? fitScale : manualZoom;

  const recalcFullscreenScale = useCallback(() => {
    if (!isFullscreen) return;
    const viewport = fullscreenViewportRef.current;
    const table = tableRef.current;
    if (!viewport || !table) return;

    const availW = Math.max(320, viewport.clientWidth - 16);
    const availH = Math.max(220, viewport.clientHeight - 16);
    const natW = table.offsetWidth;
    const natH = table.offsetHeight;

    if (natW > 0 && natH > 0) {
      setTableNaturalSize((prev) =>
        Math.abs(prev.w - natW) > 1 || Math.abs(prev.h - natH) > 1 ? { w: natW, h: natH } : prev
      );
      const scaleX = availW / natW;
      const scaleY = availH / natH;
      const rawScale = Math.min(scaleX, scaleY, 1.06) * 0.996;
      const clamped = Math.max(0.32, Math.min(1.06, Number(rawScale.toFixed(4))));
      setFitScale((prev) => (Math.abs(prev - clamped) > 0.002 ? clamped : prev));
    }
  }, [isFullscreen]);

  useLayoutEffect(() => {
    if (!isFullscreen) return;
    recalcFullscreenScale();
    const rafId = window.requestAnimationFrame(recalcFullscreenScale);

    const viewport = fullscreenViewportRef.current;
    const table = tableRef.current;
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            recalcFullscreenScale();
          })
        : null;

    if (observer) {
      if (viewport) observer.observe(viewport);
      if (table) observer.observe(table);
    }
    window.addEventListener('resize', recalcFullscreenScale);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', recalcFullscreenScale);
    };
  }, [isFullscreen, fullscreenViewMode, filteredRows.length, recalcFullscreenScale]);

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      tableContainerRef.current?.focus();
    }, 30);

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        const anyModalOpen =
          isClearModalOpen ||
          isAuditModalOpen ||
          isSaveModalOpen ||
          isHistoryModalOpen ||
          isPdfModalOpen ||
          isReportModalOpen ||
          isSalesImportModalOpen;
        if (anyModalOpen || isEditing) return;
        const activeEl = document.activeElement;
        if (
          activeEl instanceof HTMLInputElement ||
          activeEl instanceof HTMLTextAreaElement ||
          activeEl instanceof HTMLSelectElement
        ) {
          return;
        }
        e.preventDefault();
        setIsFullscreen(false);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [
    isFullscreen,
    isEditing,
    isClearModalOpen,
    isAuditModalOpen,
    isSaveModalOpen,
    isHistoryModalOpen,
    isPdfModalOpen,
    isReportModalOpen,
    isSalesImportModalOpen,
  ]);

  const handleOpenFullscreen = () => {
    setFullscreenViewMode('fit');
    setManualZoom(1);
    setIsFullscreen(true);
  };

  const handleAdjustZoom = (delta: number) => {
    const base = fullscreenViewMode === 'fit' ? fitScale : manualZoom;
    const next = Math.max(0.55, Math.min(1.25, Number((Math.round(base * 20) / 20 + delta).toFixed(2))));
    setFullscreenViewMode('scroll');
    setManualZoom(next);
  };

  // Scroll active cell into view smoothly (Excel / Google Sheets behavior)
  const scrollCellIntoView = useCallback((rowIdx: number, colIdx: number) => {
    // Em modo Tela Cheia com Ajuste Total, toda a matriz já está visível sem rolagem
    if (isFullscreen && fullscreenViewMode === 'fit') return;
    const key = `${rowIdx}_${colIdx}`;
    const el = cellRefs.current[key];
    if (el) {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }
  }, [isFullscreen, fullscreenViewMode]);

  // Save current edited value into state and recalculate formulas
  const commitCurrentValue = useCallback((rowIdx: number, colIdx: number, rawVal: string) => {
    const row = filteredRows[rowIdx];
    const col = EDITABLE_COLUMNS[colIdx];
    if (!row || !col) return;

    const num = parseFloat(rawVal.replace(',', '.'));
    const validNum = isNaN(num) ? 0 : num;

    let updated: SheetRowData = {
      ...row,
      [col.field]: validNum
    };

    // Sincroniza campos de peças e seus aliases (Alcatra, Contra Filé, Picanha, Filé Mignon, etc.)
    if (col.field === 'alcatra' || col.field === 'alcatraPecas') {
      updated.alcatra = validNum;
      updated.alcatraPecas = validNum;
    } else if (col.field === 'contraFile' || col.field === 'contraFilePecas') {
      updated.contraFile = validNum;
      updated.contraFilePecas = validNum;
    } else if (col.field === 'picanha' || col.field === 'picanhaPecas') {
      updated.picanha = validNum;
      updated.picanhaPecas = validNum;
    } else if (col.field === 'fileMignon' || col.field === 'fileMignonPecas') {
      updated.fileMignon = validNum;
      updated.fileMignonPecas = validNum;
    } else if (col.field === 'venda' || col.field === 'boiAVenda') {
      const roundedVenda = Math.round(validNum);
      updated.venda = roundedVenda;
      updated.boiAVenda = roundedVenda;
      updated.vendaReportQtyKg =
        roundedVenda > 0
          ? Number((roundedVenda * effectiveDesossaCarcassWeight).toFixed(2))
          : 0;
    } else if (col.field === 'bandaVenda' || col.field === 'vendaSuino') {
      updated.bandaVenda = validNum;
      updated.vendaSuino = validNum;
    } else if (col.field === 'bandaPedido' || col.field === 'pedidoSuino') {
      updated.bandaPedido = validNum;
      updated.pedidoSuino = validNum;
    }

    // Auto calculate "Soma do Traseiro" if editing Traseiro, Coxão, or Alcatrão
    if (col.field === 'camaraTraseiro' || col.field === 'camaraCoxao' || col.field === 'camaraAlcatrao') {
      updated.somaDoTraseiro = (updated.camaraTraseiro || 0) + (updated.camaraCoxao || 0) + (updated.camaraAlcatrao || 0);
    }

    updated = recalculateRowOrderFormulas(updated, currentCutWeights, effectiveDesossaCarcassWeight);
    onUpdateRow(updated);
  }, [filteredRows, currentCutWeights, onUpdateRow, effectiveDesossaCarcassWeight]);

  // Select a cell and optionally enter edit mode
  const selectCell = useCallback((
    rowIdx: number, 
    colIdx: number, 
    enterEdit = true, 
    initialChar?: string
  ) => {
    // If currently editing, commit previous cell first
    if (isEditing && selectedCell && (selectedCell.rowIdx !== rowIdx || selectedCell.colIdx !== colIdx)) {
      commitCurrentValue(selectedCell.rowIdx, selectedCell.colIdx, tempValue);
    }

    const clampedRow = Math.max(0, Math.min(filteredRows.length - 1, rowIdx));
    const clampedCol = Math.max(0, Math.min(EDITABLE_COLUMNS.length - 1, colIdx));
    const targetRow = filteredRows[clampedRow];
    const targetCol = EDITABLE_COLUMNS[clampedCol];

    if (!targetRow || !targetCol) return;

    // Check if cell is protected against editing
    const isFormula = isFormulaField(targetCol.field);
    const allowEdit = enterEdit && (!isFormulaProtected || !isFormula);

    const cellVal = targetRow[targetCol.field];
    const initialText = initialChar !== undefined 
      ? initialChar 
      : (cellVal === 0 || cellVal === undefined || cellVal === null ? '' : String(cellVal));

    setSelectedCell({ rowIdx: clampedRow, colIdx: clampedCol });
    setTempValue(initialText);
    setIsEditing(allowEdit);

    scrollCellIntoView(clampedRow, clampedCol);
  }, [isEditing, selectedCell, tempValue, filteredRows, isFormulaProtected, commitCurrentValue, scrollCellIntoView]);

  // Move active cell in delta direction (Excel standard navigation)
  const moveActiveCell = useCallback((
    deltaRow: number, 
    deltaCol: number, 
    wrapColumns = false, 
    enterEdit = true
  ) => {
    if (!selectedCell) {
      selectCell(0, 0, enterEdit);
      return;
    }

    let nextRow = selectedCell.rowIdx + deltaRow;
    let nextCol = selectedCell.colIdx + deltaCol;

    if (wrapColumns) {
      if (nextCol >= EDITABLE_COLUMNS.length) {
        nextCol = 0;
        nextRow = Math.min(filteredRows.length - 1, nextRow + 1);
      } else if (nextCol < 0) {
        nextCol = EDITABLE_COLUMNS.length - 1;
        nextRow = Math.max(0, nextRow - 1);
      }
    } else {
      nextRow = Math.max(0, Math.min(filteredRows.length - 1, nextRow));
      nextCol = Math.max(0, Math.min(EDITABLE_COLUMNS.length - 1, nextCol));
    }

    selectCell(nextRow, nextCol, enterEdit);
  }, [selectedCell, selectCell, filteredRows.length]);

  // Global Table Keydown Handler (Selection Mode like Excel)
  const handleTableKeyDown = (e: React.KeyboardEvent) => {
    // If active in search input or other inputs outside table, don't intercept
    if (e.target instanceof HTMLInputElement && e.target !== cellInputRef.current) {
      return;
    }

    // 1. If NOT actively typing inside an input (Selection Mode)
    if (!isEditing) {
      if (selectedCell === null) {
        if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Enter', 'Tab'].includes(e.key)) {
          e.preventDefault();
          selectCell(0, 0, true);
        }
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveActiveCell(-1, 0, false, true);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveActiveCell(1, 0, false, true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        moveActiveCell(0, -1, false, true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        moveActiveCell(0, 1, false, true);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        moveActiveCell(0, e.shiftKey ? -1 : 1, true, true);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        moveActiveCell(e.shiftKey ? -1 : 1, 0, false, true);
      } else if (e.key === 'F2') {
        e.preventDefault();
        setIsEditing(true);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        commitCurrentValue(selectedCell.rowIdx, selectedCell.colIdx, '0');
        setTempValue('0');
        setIsEditing(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setSelectedCell(null);
        setIsEditing(false);
        if (isFullscreen) {
          setIsFullscreen(false);
        }
      } else if (
        !e.ctrlKey && 
        !e.metaKey && 
        !e.altKey && 
        e.key.length === 1 && 
        /^[0-9.,\-]$/.test(e.key)
      ) {
        // Direct typing in Excel: start editing immediately with typed character!
        e.preventDefault();
        const char = e.key === ',' ? '.' : e.key;
        selectCell(selectedCell.rowIdx, selectedCell.colIdx, true, char);
      }
    }
  };

  // Input Keydown Handler (Edit Mode inside the cell input)
  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (!selectedCell) return;

    if (e.key === 'Enter') {
      e.preventDefault();
      isNavigatingRef.current = true;
      // Commit value and move DOWN (Shift+Enter moves UP) and keep ready for typing
      commitCurrentValue(selectedCell.rowIdx, selectedCell.colIdx, tempValue);
      moveActiveCell(e.shiftKey ? -1 : 1, 0, false, true);
      setTimeout(() => {
        isNavigatingRef.current = false;
      }, 80);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      isNavigatingRef.current = true;
      // Commit value and move RIGHT (Shift+Tab moves LEFT) and keep ready for typing
      commitCurrentValue(selectedCell.rowIdx, selectedCell.colIdx, tempValue);
      moveActiveCell(0, e.shiftKey ? -1 : 1, true, true);
      setTimeout(() => {
        isNavigatingRef.current = false;
      }, 80);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      isNavigatingRef.current = true;
      // Commit value and move UP
      commitCurrentValue(selectedCell.rowIdx, selectedCell.colIdx, tempValue);
      moveActiveCell(-1, 0, false, true);
      setTimeout(() => {
        isNavigatingRef.current = false;
      }, 80);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      isNavigatingRef.current = true;
      // Commit value and move DOWN
      commitCurrentValue(selectedCell.rowIdx, selectedCell.colIdx, tempValue);
      moveActiveCell(1, 0, false, true);
      setTimeout(() => {
        isNavigatingRef.current = false;
      }, 80);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      // Cancel changes and revert to cell's original value
      const row = filteredRows[selectedCell.rowIdx];
      const col = EDITABLE_COLUMNS[selectedCell.colIdx];
      if (row && col) {
        const originalVal = row[col.field];
        setTempValue(originalVal === 0 || originalVal === undefined || originalVal === null ? '' : String(originalVal));
      }
      setIsEditing(false);
      // Return focus to table container
      tableContainerRef.current?.focus();
    }
  };

  // Recalcular com base nas regras operacionais da Direção
  const handleRecalculateSuggestions = () => {
    const updated = rows.map(r =>
      recalculateRowOrderFormulas(r, currentCutWeights, effectiveDesossaCarcassWeight)
    );
    onUpdateMultiple(updated);
  };

  // Preencher a coluna 'Pedido' com as sugestões calculadas (venda - boi)
  const handleApplySuggestionsToOrder = () => {
    const updated = rows.map(r => {
      const recalculated = recalculateRowOrderFormulas(r, currentCutWeights, effectiveDesossaCarcassWeight);
      return {
        ...recalculated,
        pedidoFinal: recalculated.sugestaoPedido > 0 ? Math.ceil(recalculated.sugestaoPedido) : 0
      };
    });
    onUpdateMultiple(updated);
  };

  // Active cell information for headers & quick status
  const currentSelectedRow = selectedCell ? filteredRows[selectedCell.rowIdx] : null;
  const currentSelectedCol = selectedCell ? EDITABLE_COLUMNS[selectedCell.colIdx] : null;

  return (
    <div className="space-y-4">
      {/* Top Banner & Control Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
              <FileSpreadsheet className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                PLANILHA DE COMPRA DE BOI DA DIREÇÃO DA EMPRESA v11.1
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Matriz operacional das 16 filiais • <strong>Boi = (D+T+C+A)/2</strong> • <strong>Sugestão = Venda - Boi</strong> • <strong>Navegação Natural por Teclado (Excel / Google Sheets)</strong>
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {/* Base de Desossa dos Cortes - Valor real editável e sincronizado com o módulo de Rendimento */}
          <div className="flex items-center rounded-lg border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/60 shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={handleToggleYieldBasis}
              className="px-2.5 py-1.5 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 font-semibold text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
              title={`Base ativa: ${yieldBasis === 'carcass' ? 'Carcaça Inteira' : 'Meia Carcaça'} (${effectiveDesossaCarcassWeight}kg). Clique para alternar entre Carcaça Inteira (${technicalCarcassWeight}kg) e Meia Carcaça (${Math.max(1, Math.round(technicalCarcassWeight / 2))}kg).`}
            >
              <Scissors className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              <span>Desossa:</span>
              <span className="font-bold underline">
                {yieldBasis === 'carcass' ? 'Carcaça' : 'Meia Carcaça'}
              </span>
            </button>
            <div className="flex items-center border-l border-purple-200/80 dark:border-purple-800/80 bg-white/80 dark:bg-slate-900/70 px-1.5 py-0.5">
              <input
                type="number"
                min={1}
                max={2000}
                step="1"
                value={desossaWeightInput}
                onChange={(e) => setDesossaWeightInput(e.target.value)}
                onBlur={handleCommitInlineDesossaWeight}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  } else if (e.key === 'Escape') {
                    setDesossaWeightInput(String(effectiveDesossaCarcassWeight));
                    e.currentTarget.blur();
                  }
                }}
                aria-label="Peso da Desossa em kg"
                title="Informe o peso real (kg) da Desossa e pressione Enter para recalcular toda a planilha"
                className="w-12 text-right font-mono font-bold text-xs text-purple-800 dark:text-purple-200 bg-transparent focus:outline-none focus:ring-1 focus:ring-purple-400 rounded px-0.5"
              />
              <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400 ml-0.5">kg</span>
            </div>
            {onNavigateToYieldTab && (
              <button
                type="button"
                onClick={onNavigateToYieldTab}
                className="px-1.5 py-1.5 bg-purple-100 hover:bg-purple-200 dark:bg-purple-900/60 dark:hover:bg-purple-800/80 border-l border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 transition cursor-pointer"
                title={`Abrir Módulo Técnico de Rendimento e Desossa (${technicalCarcassWeight}kg)`}
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Botão de Auditoria Matemática em Tempo Real */}
          <button
            onClick={() => setIsAuditModalOpen(true)}
            className={`px-2.5 py-1.5 rounded-lg border font-semibold text-xs flex items-center gap-1.5 transition shadow-sm active:scale-95 ${
              auditReport.isValid
                ? 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/70 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 animate-pulse'
            }`}
            title="Auditoria de fórmulas e constantes matemáticas (fatores 35, 22, 36 e divisão por 2 do Boi)"
          >
            {auditReport.isValid ? (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            )}
            <span>
              {auditReport.isValid ? 'Auditoria OK (100%)' : `Auditoria (${auditReport.discrepanciesCount} divergências)`}
            </span>
          </button>

          {/* Botão do Modo de Proteção de Fórmulas */}
          <button
            onClick={() => setIsFormulaProtected(prev => !prev)}
            className={`px-2.5 py-1.5 rounded-lg border font-semibold text-xs flex items-center gap-1.5 transition shadow-sm active:scale-95 ${
              isFormulaProtected
                ? 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
            title={
              isFormulaProtected
                ? 'Modo Protegido Ativo: colunas com fórmulas (somatórios e sugestões) estão travadas contra edição acidental. Clique para desbloquear.'
                : 'Modo Avançado: todas as colunas da planilha estão liberadas para edição manual. Clique para proteger fórmulas.'
            }
          >
            {isFormulaProtected ? (
              <>
                <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Fórmulas Protegidas</span>
              </>
            ) : (
              <>
                <Unlock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Modo Avançado (Todas Editáveis)</span>
              </>
            )}
          </button>

          {/* 1. Salvar Planilha de Compras (Salvar Versão no Histórico com Data Gravada para Localização) */}
          <button
            onClick={() => setIsSaveModalOpen(true)}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md hover:shadow-lg transition active:scale-95 cursor-pointer"
            title="Salvar a versão oficial atual da planilha no histórico com data e hora exatas para localização e consulta"
          >
            <Save className="w-4 h-4 text-white" />
            <span>Salvar Planilha</span>
          </button>

          {/* 2. Histórico de Versões Salvas */}
          <button
            onClick={() => setIsHistoryModalOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
            title="Consultar histórico de planilhas salvas com data, hora, busca e visualização completa"
          >
            <History className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Histórico ({localSnapshots.length})</span>
            {localSnapshots[0] && (
              <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 font-bold hidden xl:inline ml-0.5">
                • {localSnapshots[0].date.split(' ')[0]}
              </span>
            )}
          </button>

          {/* Importar Relatório de Vendas -> Coluna VENDA (QTDE ÷ Desossa Carcaça) */}
          <button
            onClick={() => setIsSalesImportModalOpen(true)}
            className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow-md hover:shadow-lg transition active:scale-95 cursor-pointer"
            title={`Importar relatório de vendas (PDF/Imagem/Texto) e preencher a coluna VENDA com o TOTAL DE CADA LOJA (QTDE) ÷ ${effectiveDesossaCarcassWeight}kg arredondado`}
          >
            <FileUp className="w-4 h-4 text-slate-950" />
            <span>Importar Vendas (Relatório)</span>
          </button>

          {/* Gerar Pedido de Compra Padrão */}
          {onOpenPurchaseOrder && (
            <button
              onClick={onOpenPurchaseOrder}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md hover:shadow-lg transition active:scale-95"
              title="Gerar Pedido de Compra Padrão oficial consolidado e por loja com valores e quantidades para envio ao frigorífico"
            >
              <ShoppingCart className="w-4 h-4 text-white" />
              <span>Gerar Pedido de Compra</span>
            </button>
          )}

          {/* Copiar Sugestões para o Pedido */}
          <button
            onClick={handleApplySuggestionsToOrder}
            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 font-semibold text-xs flex items-center gap-1 transition"
            title="Preencher a coluna 'Pedido' de todas as 16 lojas com as sugestões calculadas (Venda - Boi)"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span className="hidden sm:inline">Copiar Sugestão p/ Pedido</span>
          </button>

          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filtrar por filial..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700/80 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500 w-32 sm:w-40"
            />
          </div>

          {onExportXLSX && (
            <button
              onClick={onExportXLSX}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition active:scale-95"
              title="Exportar Planilha Oficial Completa com fórmulas e formatação profissional (.xlsx) - Atalho: Alt+X"
            >
              <Download className="w-3.5 h-3.5" />
              <span>.XLSX</span>
            </button>
          )}

          {/* Gerar / Imprimir Planilha em PDF */}
          <button
            onClick={() => setIsPdfModalOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer"
            title="Visualizar, Salvar em PDF e Imprimir a Planilha Oficial Completa de Compras (A4 Paisagem)"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF / Imprimir</span>
          </button>

          {/* Gerar Relatório com base na Planilha de Compras (Colunas Selecionadas) */}
          <button
            onClick={() => setIsReportModalOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer"
            title="Gerar Relatório de Pedido com as colunas selecionadas: Dianteiro, Traseiro, Coxão, Alcatrão, Costela G, Boi Calc, Venda, Sujestão e Pedido do Boi"
          >
            <FileText className="w-3.5 h-3.5 text-blue-100" />
            <span>Relatório do Pedido</span>
          </button>

          <button
            onClick={handleRecalculateSuggestions}
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition"
            title="Recalcular colunas Boi e Sugestão com base nas fórmulas oficiais da Direção"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span className="hidden sm:inline">Recalcular</span>
          </button>

          {/* Botão de Limpar Informações de Todas as Lojas / Zerar Planilha */}
          <button
            onClick={() => setIsClearModalOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5 transition shadow-sm active:scale-95 cursor-pointer"
            title="Limpar as informações de todas as lojas para iniciar um novo ciclo e liberar as abas com a cor do sistema"
          >
            <Eraser className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            <span>Limpar Todas as Lojas</span>
          </button>

          {/* Botão Tela Cheia (Destaque sem barras de rolagem) */}
          <button
            type="button"
            onClick={handleOpenFullscreen}
            className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md hover:shadow-lg transition active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
            title="Abrir a planilha em Tela Cheia sobreposta com visualização integral sem barras de rolagem"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Tela Cheia</span>
          </button>
        </div>
      </div>

      {salesImportNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{salesImportNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setSalesImportNotice(null)}
            className="text-amber-700 dark:text-amber-300 hover:opacity-75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Matrix Table (Normal View or Elevated Fullscreen Portal) */}
      {(() => {
        const thPad = isCompactFit ? 'px-1 py-1 text-[9px] leading-tight' : 'px-2 py-2';
        const groupThPad = isCompactFit ? 'px-1.5 py-1 text-[9.5px]' : 'px-3 py-2';
        const priceTdPad = isCompactFit ? 'py-0.5 text-[9px]' : 'py-1';
        const totalRow1Pad = isCompactFit ? 'py-1 text-[10px]' : 'py-2';
        const totalRow2Pad = isCompactFit ? 'py-0.5 text-[9.5px]' : 'py-1';
        const stickyLeftHeader = isCompactFit ? '' : 'sticky left-0 z-30';
        const stickyLeftCell = isCompactFit ? '' : 'sticky left-0 z-10';

        const matrixTable = (
          <table
            ref={tableRef}
            className={`${isCompactFit ? 'w-max text-[10px]' : 'w-full text-xs'} text-left border-collapse select-none`}
          >
            {/* Header Tier 1: Section Groups */}
            <thead className={`bg-slate-100 dark:bg-slate-950 ${isCompactFit ? '' : 'sticky top-0 z-20 shadow-md'}`}>
              <tr className={`border-b border-slate-200 dark:border-slate-800 ${isCompactFit ? 'text-[9.5px]' : 'text-[11px]'} font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300`}>
                <th
                  rowSpan={2}
                  className={`${isCompactFit ? 'px-2 py-1.5 min-w-[118px]' : 'px-3 py-3 min-w-[170px]'} ${stickyLeftHeader} bg-slate-100 dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 text-amber-700 dark:text-amber-400`}
                >
                  Filial ({rows.length})
                </th>

                {/* DADOS PARA A GERAÇÃO DE PEDIDO */}
                <th
                  colSpan={13}
                  className={`${groupThPad} text-center bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-300 border-r border-slate-200 dark:border-slate-800 border-b border-blue-200 dark:border-blue-900/50`}
                  title="Dianteiro = Câm. Diant + Tot. Diant • Coxão = Câm. Coxão + Tot. Coxão • Alcatrão = Câm. Alcatrão + Tot. Alcatrão • Boi = Σ/2 • Sugestão = Venda - Boi"
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <span>DADOS PARA A GERAÇÃO DE PEDIDO</span>
                    {!isCompactFit && (
                      <span className="text-[9px] font-normal text-blue-700 dark:text-blue-400 bg-blue-200/60 dark:bg-blue-900/60 px-1.5 py-0.2 rounded">
                        Soma (Câmara + Desossa) • Pedidos Individuais • Boi = Σ/2
                      </span>
                    )}
                  </div>
                </th>

                {/* PEÇA INTEIRA CÂMARA */}
                <th colSpan={5} className={`${groupThPad} text-center bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-r border-slate-200 dark:border-slate-800 border-b border-amber-200 dark:border-amber-900/50`}>
                  PEÇA INTEIRA CÂMARA
                </th>

                {/* BALCÃO / CÂMARA / DESOSSA */}
                <th
                  colSpan={5}
                  className={`${groupThPad} text-center bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-300 border-r border-slate-200 dark:border-slate-800 border-b border-emerald-200 dark:border-emerald-900/50`}
                  title="Cortes Nobres do Traseiro"
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <span>{isCompactFit ? 'NOBRES (PÇ)' : 'BALCÃO / CÂMARA / DESOSSA'}</span>
                    {!isCompactFit && (
                      <span className="text-[9px] font-normal text-emerald-700 dark:text-emerald-400 bg-emerald-200/60 dark:bg-emerald-900/60 px-1.5 py-0.2 rounded">
                        Nobres (Pç)
                      </span>
                    )}
                  </div>
                </th>

                {/* BALCÃO DE DESOSSA (DIANTEIRO) */}
                <th
                  colSpan={4}
                  className={`${groupThPad} text-center bg-purple-100 dark:bg-purple-950/60 text-purple-900 dark:text-purple-300 border-r border-slate-200 dark:border-slate-800 border-b border-purple-200 dark:border-purple-900/50`}
                  title="Cortes do Dianteiro"
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <span>{isCompactFit ? 'DESOSSA DIANT.' : 'BALCÃO DE DESOSSA (DIANTEIRO)'}</span>
                    {!isCompactFit && (
                      <span className="text-[9px] font-normal text-purple-700 dark:text-purple-400 bg-purple-200/60 dark:bg-purple-900/60 px-1.5 py-0.2 rounded">
                        Dianteiro (Pç)
                      </span>
                    )}
                  </div>
                </th>

                {/* BALCÃO DE DESOSSA (TRASEIRO) */}
                <th
                  colSpan={4}
                  className={`${groupThPad} text-center bg-rose-100 dark:bg-rose-950/60 text-rose-900 dark:text-rose-300 border-r border-slate-200 dark:border-slate-800 border-b border-rose-200 dark:border-rose-900/50`}
                  title="Cortes do Coxão / Traseiro"
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <span>{isCompactFit ? 'DESOSSA TRAS.' : 'BALCÃO DE DESOSSA (TRASEIRO)'}</span>
                    {!isCompactFit && (
                      <span className="text-[9px] font-normal text-rose-700 dark:text-rose-400 bg-rose-200/60 dark:bg-rose-900/60 px-1.5 py-0.2 rounded">
                        Traseiro (Pç)
                      </span>
                    )}
                  </div>
                </th>

                {/* CARNE EM CAIXA */}
                <th
                  colSpan={5}
                  className={`${groupThPad} text-center bg-orange-100 dark:bg-orange-950/60 text-orange-900 dark:text-orange-300 border-r border-slate-200 dark:border-slate-800 border-b border-orange-200 dark:border-orange-900/50`}
                  title="Alcatra e Contra Filé = 23kg/cx (soma em Alcatrão) • Acém, Paleta e Peito = 25kg/cx (soma em Dianteiro)"
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <span>{isCompactFit ? 'CARNE CAIXA' : 'CARNE EM CAIXA'}</span>
                    {!isCompactFit && (
                      <span className="text-[9px] font-normal text-orange-700 dark:text-orange-400 bg-orange-200/60 dark:bg-orange-900/60 px-1.5 py-0.2 rounded">
                        23kg / 25kg (Cx)
                      </span>
                    )}
                  </div>
                </th>

                {/* CÂMARA / BALCÃO E DESOSSA */}
                <th
                  colSpan={6}
                  className={`${groupThPad} text-center bg-teal-100 dark:bg-teal-950/60 text-teal-900 dark:text-teal-300 border-b border-teal-200 dark:border-teal-900/50`}
                  title="Sugestão = Banda Pç - Venda • Pedido = Qtd Pedida"
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <span>{isCompactFit ? 'SUÍNO / BANDA' : 'CÂMARA / BALCÃO E DESOSSA'}</span>
                    {!isCompactFit && (
                      <span className="text-[9px] font-normal text-teal-700 dark:text-teal-400 bg-teal-200/60 dark:bg-teal-900/60 px-1.5 py-0.2 rounded">
                        Sug = Pç - Venda • Pedido = Qtd
                      </span>
                    )}
                  </div>
                </th>
              </tr>

              {/* Header Tier 2: Column Names */}
              <tr className={`border-b border-slate-200 dark:border-slate-800 ${isCompactFit ? 'text-[9px]' : 'text-[10px]'} uppercase font-semibold text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/90`}>
                {/* PEDIDO */}
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 text-blue-900 dark:text-blue-200 font-bold bg-blue-50/50 dark:bg-blue-950/30`} title="Dianteiro = Câmara Dianteiro + Tot. Diant. da Desossa">{isCompactFit ? 'Diant' : 'Dianteiro'}</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 text-blue-900 dark:text-blue-200 font-bold bg-blue-50/50 dark:bg-blue-950/30`} title="Traseiro = Câmara Traseiro">{isCompactFit ? 'Tras' : 'Traseiro'}</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 text-blue-900 dark:text-blue-200 font-bold bg-blue-50/50 dark:bg-blue-950/30`} title="Coxão = Câmara Coxão + Tot. Coxão da Desossa">Coxão</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 text-blue-900 dark:text-blue-200 font-bold bg-blue-50/50 dark:bg-blue-950/30`} title="Alcatrão = Câmara Alcatrão + Tot. Alcatrão da Desossa">{isCompactFit ? 'Alcat' : 'Alcatrão'}</th>
                <th
                  className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 bg-indigo-50/90 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200 font-bold whitespace-nowrap`}
                  title="PEDIDO ALCATRAO: Quantidade pedida de Alcatrão pela filial para compra direta"
                >
                  <span className="block leading-tight text-indigo-950 dark:text-indigo-100 font-black">{isCompactFit ? 'PED.' : 'PEDIDO'}</span>
                  <span className="text-[8.5px] font-bold text-indigo-600 dark:text-indigo-400 block tracking-tight leading-none">{isCompactFit ? 'ALCAT' : 'ALCATRAO'}</span>
                </th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 text-blue-900 dark:text-blue-200 font-bold bg-blue-50/50 dark:bg-blue-950/30`} title="Costela G. = Câmara Costela Gaúcha">Cost. G</th>
                <th
                  className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 bg-indigo-50/90 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-200 font-bold whitespace-nowrap`}
                  title="PEDIDO COSTELA: Quantidade pedida de Costela Gaúcha pela filial para compra direta"
                >
                  <span className="block leading-tight text-indigo-950 dark:text-indigo-100 font-black">{isCompactFit ? 'PED.' : 'PEDIDO'}</span>
                  <span className="text-[8.5px] font-bold text-indigo-600 dark:text-indigo-400 block tracking-tight leading-none">{isCompactFit ? 'COST' : 'COSTELA'}</span>
                </th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 bg-blue-100/70 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 font-bold`} title="Boi = (Dianteiro + Traseiro + Coxão + Alcatrão) / 2">
                  {isCompactFit ? 'Boi' : 'Boi (Calc)'}
                </th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 text-amber-700 dark:text-amber-300 font-bold`}>
                  Venda
                </th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-rose-700 dark:text-rose-300`} title="Sugestão = Venda - Boi">
                  {isCompactFit ? 'Sug.' : 'Sugestão'}
                </th>
                <th
                  className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300 font-bold`}
                  title="Quantidade real lançada para o pedido desta filial"
                >
                  <span className="block">Pedido</span>
                  <span className="text-[8.5px] font-normal text-indigo-600 dark:text-indigo-400 block tracking-tight leading-none">{isCompactFit ? '(Real)' : '(Qtd Real)'}</span>
                </th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800`}>{isCompactFit ? 'Trâns.' : 'P. Trânsito'}</th>
                <th
                  className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-amber-800 dark:text-amber-300 bg-amber-50/50 dark:bg-amber-950/30 ${isCompactFit ? '' : 'whitespace-nowrap'}`}
                  title="Informação sincronizada do Portal de Membros: Confirmação se a filial recebeu boi hoje"
                >
                  {isCompactFit ? (
                    <>
                      <span className="block leading-tight">Recebeu</span>
                      <span className="block leading-tight">Boi?</span>
                    </>
                  ) : (
                    <span className="block leading-tight">Recebeu boi hoje ?</span>
                  )}
                </th>

                {/* CÂMARA */}
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800`}>{isCompactFit ? 'Diant' : 'Dianteiro'}</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800`}>{isCompactFit ? 'Tras' : 'Traseiro'}</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800`}>Coxão</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800`}>{isCompactFit ? 'Alcat' : 'Alcatrão'}</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800`}>{isCompactFit ? 'Cost.G' : 'Costela G.'}</th>

                {/* BALCAO / CÂMARA / DESOSSA */}
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-emerald-700 dark:text-emerald-300`}>
                  {isCompactFit ? 'Alcat.' : 'Alcatra Pç'}
                </th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-emerald-700 dark:text-emerald-300`}>
                  {isCompactFit ? 'C.Filé' : 'Contra Filé Pç'}
                </th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-emerald-700 dark:text-emerald-300`}>
                  {isCompactFit ? 'Pican.' : 'Picanha Pç'}
                </th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-emerald-700 dark:text-emerald-300`}>
                  {isCompactFit ? 'Mignon' : 'Filé Mignon Pç'}
                </th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800`}>
                  {isCompactFit ? 'C.Cong' : 'Cost. Cong.'}
                </th>

                {/* DIANTEIRO */}
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-purple-700 dark:text-purple-300`}>{isCompactFit ? 'Paleta' : 'Paleta Pç'}</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-purple-700 dark:text-purple-300`}>{isCompactFit ? 'Acém' : 'Acém Pç'}</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-purple-700 dark:text-purple-300`}>{isCompactFit ? 'Peito' : 'Peito Pç'}</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-purple-700 dark:text-purple-300`}>{isCompactFit ? 'Músc.' : 'Músculo Pç'}</th>

                {/* COXAO / TRASEIRO */}
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-rose-700 dark:text-rose-300`}>{isCompactFit ? 'Chã' : 'Chã Pç'}</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-rose-700 dark:text-rose-300`}>{isCompactFit ? 'Pat.' : 'Patinho Pç'}</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-rose-700 dark:text-rose-300`}>{isCompactFit ? 'L.Red' : 'Lag. Red. Pç'}</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-rose-700 dark:text-rose-300`}>{isCompactFit ? 'L.Plan' : 'Lag. Plano Pç'}</th>

                {/* CARNE EM CAIXA */}
                <th
                  className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-orange-700 dark:text-orange-300 bg-orange-50/50 dark:bg-orange-950/20`}
                  title={`Alcatra em Caixa • ${BOX_MEAT_WEIGHTS_KG.alcatraCaixa} kg por caixa (ex: 10 cx = 230 kg)`}
                >
                  <span className="block leading-tight">{isCompactFit ? 'Alc.Cx' : 'Alcatra Cx'}</span>
                  {!isCompactFit && <span className="text-[8.5px] font-normal text-orange-600/90 dark:text-orange-400 block leading-none">23kg</span>}
                </th>
                <th
                  className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-orange-700 dark:text-orange-300 bg-orange-50/50 dark:bg-orange-950/20`}
                  title={`Contra Filé em Caixa • ${BOX_MEAT_WEIGHTS_KG.contraFileCaixa} kg por caixa (ex: 10 cx = 230 kg)`}
                >
                  <span className="block leading-tight">{isCompactFit ? 'C.F.Cx' : 'Contra Filé Cx'}</span>
                  {!isCompactFit && <span className="text-[8.5px] font-normal text-orange-600/90 dark:text-orange-400 block leading-none">23kg</span>}
                </th>
                <th
                  className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-orange-700 dark:text-orange-300 bg-orange-50/50 dark:bg-orange-950/20`}
                  title={`Acém em Caixa • ${BOX_MEAT_WEIGHTS_KG.acemCaixa} kg por caixa (ex: 10 cx = 250 kg)`}
                >
                  <span className="block leading-tight">{isCompactFit ? 'Acé.Cx' : 'Acém Cx'}</span>
                  {!isCompactFit && <span className="text-[8.5px] font-normal text-orange-600/90 dark:text-orange-400 block leading-none">25kg</span>}
                </th>
                <th
                  className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-orange-700 dark:text-orange-300 bg-orange-50/50 dark:bg-orange-950/20`}
                  title={`Paleta em Caixa • ${BOX_MEAT_WEIGHTS_KG.paletaCaixa} kg por caixa (ex: 10 cx = 250 kg)`}
                >
                  <span className="block leading-tight">{isCompactFit ? 'Pal.Cx' : 'Paleta Cx'}</span>
                  {!isCompactFit && <span className="text-[8.5px] font-normal text-orange-600/90 dark:text-orange-400 block leading-none">25kg</span>}
                </th>
                <th
                  className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-orange-700 dark:text-orange-300 bg-orange-50/50 dark:bg-orange-950/20`}
                  title={`Peito em Caixa • ${BOX_MEAT_WEIGHTS_KG.peitoCaixa} kg por caixa (ex: 10 cx = 250 kg)`}
                >
                  <span className="block leading-tight">{isCompactFit ? 'Pei.Cx' : 'Peito Cx'}</span>
                  {!isCompactFit && <span className="text-[8.5px] font-normal text-orange-600/90 dark:text-orange-400 block leading-none">25kg</span>}
                </th>

                {/* CÂMARA / BALCÃO E DESOSSA (SUÍNO / BANDA) */}
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-teal-700 dark:text-teal-300`}>{isCompactFit ? 'Banda' : 'Banda Pç'}</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 text-amber-700 dark:text-amber-300 font-bold`}>Venda</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 font-bold text-rose-700 dark:text-rose-300`} title="Sugestão = Banda Pç - Venda">{isCompactFit ? 'Sug.' : 'Sugestão'}</th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300 font-bold`} title="Quantidade pedida de banda suína">
                  <span className="block">Pedido</span>
                  <span className="text-[8.5px] font-normal text-indigo-600 dark:text-indigo-400 block tracking-tight leading-none">(Banda)</span>
                </th>
                <th className={`${thPad} text-center border-r border-slate-200 dark:border-slate-800`}>{isCompactFit ? 'C.Suín' : 'Cost. Suína'}</th>
                <th className={`${thPad} text-center`}>Pernil</th>
              </tr>

              {/* Reference Prices row directly from spreadsheet */}
              <tr className={`bg-amber-100/70 dark:bg-amber-950/40 ${isCompactFit ? 'text-[9px]' : 'text-[10px]'} font-mono tabular-nums text-amber-900 dark:text-amber-300/90 border-b border-amber-300 dark:border-amber-900/60`}>
                <td className={`${isCompactFit ? 'px-2 py-0.5' : 'px-3 py-1.5'} ${stickyLeftHeader} bg-amber-100 dark:bg-amber-950 border-r border-slate-200 dark:border-slate-800 font-sans font-bold`}>
                  Preço Base (R$/kg)
                </td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>26,00</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>26,00</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>26,00</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>29,00</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800 font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50/60 dark:bg-indigo-950/30`} title="Custo de Compra Alcatrão">{alcatraoCost.toFixed(2).replace('.', ',')}</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>25,50</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800 font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50/60 dark:bg-indigo-950/30`} title="Custo de Compra Costela G.">{costelaCost.toFixed(2).replace('.', ',')}</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500`}>-</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500`}>-</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500`}>-</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800 font-bold text-indigo-700 dark:text-indigo-300`} title="Custo Boi / Carcaça">{boiCost.toFixed(2).replace('.', ',')}</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500`}>-</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500`}>-</td>

                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>26,00</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>26,00</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>26,00</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>29,00</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>25,50</td>

                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>39,90</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>39,90</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>39,90</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>39,90</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>25,00</td>

                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>26,00</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>26,00</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>25,00</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>26,00</td>

                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>31,50</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>31,50</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>31,50</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>31,50</td>

                {/* CARNE EM CAIXA PREÇO BASE */}
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`} title="Alcatra Caixa (23kg/cx)">39,90</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`} title="Contra Filé Caixa (23kg/cx)">39,90</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`} title="Acém Caixa (25kg/cx)">26,00</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`} title="Paleta Caixa (25kg/cx)">26,00</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`} title="Peito Caixa (25kg/cx)">25,00</td>

                {/* SUÍNO / BANDA PREÇO BASE */}
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500`}>-</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500`}>-</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500`}>-</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800 font-bold text-indigo-700 dark:text-indigo-300`} title="Custo Banda Suína">{bandaCost.toFixed(2).replace('.', ',')}</td>
                <td className={`text-center ${priceTdPad} border-r border-slate-200 dark:border-slate-800`}>35,00</td>
                <td className={`text-center ${priceTdPad}`}>9,00</td>
              </tr>
            </thead>

            {/* Store Rows */}
            <tbody className={`divide-y divide-slate-200 dark:divide-slate-800 font-mono tabular-nums ${isCompactFit ? 'text-[10.5px]' : 'text-[11px]'}`}>
              {filteredRows.map((row, idx) => {
                const isEven = idx % 2 === 0;
                const isRowSelected = selectedCell?.rowIdx === idx;
                return (
                  <tr
                    key={row.storeId}
                    className={`transition-colors ${
                      isRowSelected
                        ? 'bg-blue-50/40 dark:bg-blue-950/30'
                        : isEven ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/70 dark:bg-slate-950/40'
                    }`}
                  >
                    {/* Store Name (Sticky Left Column in Scroll Mode) */}
                    <td className={`${isCompactFit ? 'px-2 py-1 text-[10px]' : 'px-3 py-2'} ${stickyLeftCell} border-r border-slate-200 dark:border-slate-800 font-sans font-semibold whitespace-nowrap ${
                      isRowSelected
                        ? 'bg-blue-100/90 dark:bg-blue-950 text-blue-900 dark:text-blue-200'
                        : isEven ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200' : 'bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200'
                    }`}>
                      <div className="flex items-center justify-between gap-1">
                        <span>{row.storeName}</span>
                        <span className="text-[9px] text-slate-400 dark:text-slate-500 font-normal">#{idx + 1}</span>
                      </div>
                    </td>

                    {/* DADOS PEDIDO */}
                    {renderCell(
                      row,
                      idx, 
                      'pedidoDianteiro', 
                      'font-bold text-blue-900 dark:text-blue-200 bg-blue-50/40 font-mono', 
                      `Dianteiro = Câmara Diant. (${row.camaraDianteiro || 0}) + Tot. Diant. (${row.totalDianteiro || 0}) = ${row.pedidoDianteiro}`
                    )}
                    {renderCell(
                      row,
                      idx, 
                      'pedidoTraseiro', 
                      'font-bold text-blue-900 dark:text-blue-200 bg-blue-50/40 font-mono', 
                      `Traseiro = Câmara Traseiro (${row.camaraTraseiro || 0}) = ${row.pedidoTraseiro}`
                    )}
                    {renderCell(
                      row,
                      idx, 
                      'pedidoCoxao', 
                      'font-bold text-blue-900 dark:text-blue-200 bg-blue-50/40 font-mono', 
                      `Coxão = Câmara Coxão (${row.camaraCoxao || 0}) + Tot. Coxão (${row.totalCoxao || 0}) = ${row.pedidoCoxao}`
                    )}
                    {renderCell(
                      row,
                      idx, 
                      'pedidoAlcatrao', 
                      'font-bold text-blue-900 dark:text-blue-200 bg-blue-50/40 font-mono', 
                      `Alcatrão = Câmara Alcatrão (${row.camaraAlcatrao || 0}) + Tot. Alcatrão (${row.totalAlcatrao || 0}) = ${row.pedidoAlcatrao}`
                    )}
                    {renderCell(
                      row,
                      idx, 
                      'pedidoAlcatraoReal', 
                      'font-bold text-indigo-800 dark:text-indigo-200 bg-indigo-50/80 dark:bg-indigo-950/50 font-mono', 
                      `PEDIDO ALCATRAO da Filial: ${row.pedidoAlcatraoReal || 0} pç`
                    )}
                    {renderCell(
                      row,
                      idx, 
                      'pedidoCostelaGaucha', 
                      'font-bold text-blue-900 dark:text-blue-200 bg-blue-50/40 font-mono', 
                      `Costela G. = Câmara Costela G. (${row.camaraCostelaGaucha || 0}) = ${row.pedidoCostelaGaucha}`
                    )}
                    {renderCell(
                      row,
                      idx, 
                      'pedidoCostelaReal', 
                      'font-bold text-indigo-800 dark:text-indigo-200 bg-indigo-50/80 dark:bg-indigo-950/50 font-mono', 
                      `PEDIDO COSTELA da Filial: ${row.pedidoCostelaReal || 0} pç`
                    )}
                    
                    {/* Boi = (Dianteiro + Traseiro + Coxão + Alcatrão) / 2 */}
                    {(() => {
                      const boiVal = row.boi ?? Math.round(((Number(row.pedidoDianteiro || 0) + Number(row.pedidoTraseiro || 0) + Number(row.pedidoCoxao || 0) + Number(row.pedidoAlcatrao || 0)) / 2));
                      return (
                        <td 
                          className={`${isCompactFit ? 'px-1 py-0.5' : 'px-2 py-1.5'} text-center border-r border-slate-200 dark:border-slate-800 font-mono font-bold text-blue-700 dark:text-blue-300 bg-blue-50/50 dark:bg-blue-950/30`} 
                          title={`Boi = (${row.pedidoDianteiro} + ${row.pedidoTraseiro} + ${row.pedidoCoxao} + ${row.pedidoAlcatrao}) / 2 = ${boiVal}`}
                        >
                          {boiVal}
                        </td>
                      );
                    })()}

                    {/* Venda */}
                    {renderCell(
                      row,
                      idx,
                      'venda',
                      'text-amber-700 dark:text-amber-400 font-bold',
                      row.vendaReportQtyKg && row.vendaReportQtyKg > 0
                        ? `Venda = QTDE (${row.vendaReportQtyKg.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kg) ÷ Desossa ${yieldBasis === 'carcass' ? 'Carcaça' : 'Meia Carcaça'} (${effectiveDesossaCarcassWeight} kg) = ${(row.vendaReportQtyKg / effectiveDesossaCarcassWeight).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} → ${row.venda ?? row.boiAVenda}`
                        : `Venda (Desossa ${yieldBasis === 'carcass' ? 'Carcaça' : 'Meia Carcaça'} ${effectiveDesossaCarcassWeight}kg)`
                    )}

                    {/* Sugestão = Venda - Boi */}
                    <td 
                      className={`${isCompactFit ? 'px-1 py-0.5' : 'px-2 py-1.5'} text-center border-r border-slate-200 dark:border-slate-800 font-mono font-bold ${
                        row.sugestaoPedido < 0 
                          ? 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/20' 
                          : 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/20'
                      }`}
                      title={`Sugestão = Venda (${row.venda ?? row.boiAVenda}) - Boi (${row.boi}) = ${row.sugestaoPedido}`}
                    >
                      {row.sugestaoPedido > 0 ? `+${row.sugestaoPedido}` : row.sugestaoPedido}
                    </td>

                    {/* Pedido (Qtd. Pedida) */}
                    {renderCell(row, idx, 'pedidoFinal', 'font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50/60 dark:bg-indigo-950/30')}

                    {/* P. Trânsito */}
                    {renderCell(row, idx, 'pTransito')}

                    {/* Recebeu Boi Hoje? */}
                    <td className={`${isCompactFit ? 'px-1 py-0.5' : 'px-2 py-1.5'} text-center border-r border-slate-200 dark:border-slate-800 font-sans`}>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = {
                            ...row,
                            recebeuBoiHoje: !row.recebeuBoiHoje
                          };
                          onUpdateRow(updated);
                        }}
                        className={`inline-flex items-center ${isCompactFit ? 'gap-0.5 px-1.5 py-0.2 text-[9px]' : 'gap-1 px-2 py-0.5 text-[10px]'} rounded-full font-bold border transition cursor-pointer ${
                          row.recebeuBoiHoje
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-200 shadow-2xs'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border-rose-300 dark:border-rose-700 hover:bg-rose-200 shadow-2xs'
                        }`}
                        title={`Clique para alternar status (Atual: ${row.recebeuBoiHoje ? 'SIM - Recebeu Boi' : 'NÃO - Não Recebeu Boi'})`}
                      >
                        {row.recebeuBoiHoje ? (
                          <>
                            <Check className={`${isCompactFit ? 'w-2.5 h-2.5' : 'w-3 h-3'} text-emerald-600 dark:text-emerald-400 stroke-[3]`} />
                            <span>SIM</span>
                          </>
                        ) : (
                          <>
                            <X className={`${isCompactFit ? 'w-2.5 h-2.5' : 'w-3 h-3'} text-rose-600 dark:text-rose-400 stroke-[3]`} />
                            <span>NÃO</span>
                          </>
                        )}
                      </button>
                    </td>

                    {/* CÂMARA */}
                    {renderCell(row, idx, 'camaraDianteiro')}
                    {renderCell(row, idx, 'camaraTraseiro')}
                    {renderCell(row, idx, 'camaraCoxao')}
                    {renderCell(row, idx, 'camaraAlcatrao')}
                    {renderCell(row, idx, 'camaraCostelaGaucha')}

                    {/* BALCÃO / CÂMARA / DESOSSA (NOBRES) */}
                    {renderCell(row, idx, 'alcatra', 'font-bold text-emerald-700 dark:text-emerald-300')}
                    {renderCell(row, idx, 'contraFile', 'font-bold text-emerald-700 dark:text-emerald-300')}
                    {renderCell(row, idx, 'picanha', 'font-bold text-emerald-700 dark:text-emerald-300')}
                    {renderCell(row, idx, 'fileMignon', 'font-bold text-emerald-700 dark:text-emerald-300')}
                    {renderCell(row, idx, 'costelaCong')}

                    {/* DIANTEIRO */}
                    {renderCell(row, idx, 'paletaPecas', 'font-bold text-purple-700 dark:text-purple-300')}
                    {renderCell(row, idx, 'acemPecas', 'font-bold text-purple-700 dark:text-purple-300')}
                    {renderCell(row, idx, 'peitoPecas', 'font-bold text-purple-700 dark:text-purple-300')}
                    {renderCell(row, idx, 'musculoPecas', 'font-bold text-purple-700 dark:text-purple-300')}

                    {/* COXÃO / TRASEIRO */}
                    {renderCell(row, idx, 'chaPecas', 'font-bold text-rose-700 dark:text-rose-300')}
                    {renderCell(row, idx, 'patinhoPecas', 'font-bold text-rose-700 dark:text-rose-300')}
                    {renderCell(row, idx, 'lagartoRedondoPecas', 'font-bold text-rose-700 dark:text-rose-300')}
                    {renderCell(row, idx, 'lagartoPlanoPecas', 'font-bold text-rose-700 dark:text-rose-300')}

                    {/* CARNE EM CAIXA */}
                    {renderCell(
                      row,
                      idx,
                      'alcatraCaixa',
                      'font-bold text-orange-700 dark:text-orange-300 bg-orange-50/30 dark:bg-orange-950/15',
                      `Alcatra Caixa: ${row.alcatraCaixa || 0} cx × ${BOX_MEAT_WEIGHTS_KG.alcatraCaixa} kg = ${(row.alcatraCaixaKg ?? Math.round((row.alcatraCaixa || 0) * BOX_MEAT_WEIGHTS_KG.alcatraCaixa)).toLocaleString('pt-BR')} kg`
                    )}
                    {renderCell(
                      row,
                      idx,
                      'contraFileCaixa',
                      'font-bold text-orange-700 dark:text-orange-300 bg-orange-50/30 dark:bg-orange-950/15',
                      `Contra Filé Caixa: ${row.contraFileCaixa || 0} cx × ${BOX_MEAT_WEIGHTS_KG.contraFileCaixa} kg = ${(row.contraFileCaixaKg ?? Math.round((row.contraFileCaixa || 0) * BOX_MEAT_WEIGHTS_KG.contraFileCaixa)).toLocaleString('pt-BR')} kg`
                    )}
                    {renderCell(
                      row,
                      idx,
                      'acemCaixa',
                      'font-bold text-orange-700 dark:text-orange-300 bg-orange-50/30 dark:bg-orange-950/15',
                      `Acém Caixa: ${row.acemCaixa || 0} cx × ${BOX_MEAT_WEIGHTS_KG.acemCaixa} kg = ${(row.acemCaixaKg ?? Math.round((row.acemCaixa || 0) * BOX_MEAT_WEIGHTS_KG.acemCaixa)).toLocaleString('pt-BR')} kg`
                    )}
                    {renderCell(
                      row,
                      idx,
                      'paletaCaixa',
                      'font-bold text-orange-700 dark:text-orange-300 bg-orange-50/30 dark:bg-orange-950/15',
                      `Paleta Caixa: ${row.paletaCaixa || 0} cx × ${BOX_MEAT_WEIGHTS_KG.paletaCaixa} kg = ${(row.paletaCaixaKg ?? Math.round((row.paletaCaixa || 0) * BOX_MEAT_WEIGHTS_KG.paletaCaixa)).toLocaleString('pt-BR')} kg`
                    )}
                    {renderCell(
                      row,
                      idx,
                      'peitoCaixa',
                      'font-bold text-orange-700 dark:text-orange-300 bg-orange-50/30 dark:bg-orange-950/15',
                      `Peito Caixa: ${row.peitoCaixa || 0} cx × ${BOX_MEAT_WEIGHTS_KG.peitoCaixa} kg = ${(row.peitoCaixaKg ?? Math.round((row.peitoCaixa || 0) * BOX_MEAT_WEIGHTS_KG.peitoCaixa)).toLocaleString('pt-BR')} kg`
                    )}

                    {/* CÂMARA / BALCÃO E DESOSSA (SUÍNO / BANDA) */}
                    {renderCell(row, idx, 'bandaPecas', 'font-bold text-teal-700 dark:text-teal-300 font-mono')}
                    {renderCell(row, idx, 'bandaVenda', 'text-amber-700 dark:text-amber-400 font-bold font-mono')}
                    <td 
                      className={`${isCompactFit ? 'px-1 py-0.5' : 'px-2 py-1.5'} text-center border-r border-slate-200 dark:border-slate-800 font-mono font-bold ${
                        (row.bandaSugestao ?? 0) < 0 
                          ? 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/20' 
                          : 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/20'
                      }`}
                      title={`Sugestão = Banda Pç (${row.bandaPecas || 0}) - Venda (${row.bandaVenda || 0}) = ${row.bandaSugestao || 0}`}
                    >
                      {(row.bandaSugestao ?? 0) > 0 ? `+${row.bandaSugestao}` : (row.bandaSugestao ?? 0)}
                    </td>
                    {renderCell(row, idx, 'bandaPedido', 'font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50/60 dark:bg-indigo-950/30 font-mono')}
                    {renderCell(row, idx, 'costelaSuinaPecas')}
                    {renderCell(row, idx, 'pernilPecas')}
                  </tr>
                );
              })}
            </tbody>

            {/* Total Footer (Exactly as in PDF) */}
            <tfoot className={`${isCompactFit ? '' : 'sticky bottom-0 z-20 shadow-2xl'} bg-slate-100 dark:bg-slate-950 font-bold border-t-2 border-amber-500/70`}>
              {/* Row 1: Total Peça */}
              <tr className={`text-amber-800 dark:text-amber-300 ${isCompactFit ? 'text-[10px]' : 'text-[11px]'} bg-slate-100 dark:bg-slate-950/95 font-mono tabular-nums`}>
                <td className={`${isCompactFit ? 'px-2 py-1' : 'px-3 py-2'} ${stickyLeftHeader} bg-slate-100 dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 font-sans tracking-wide text-amber-700 dark:text-amber-400`}>
                  Total Peça &gt;&gt;&gt;
                </td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.pedidoDianteiro}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.pedidoTraseiro}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.pedidoCoxao}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.pedidoAlcatrao}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 text-indigo-800 dark:text-indigo-300 font-bold bg-indigo-100/60 dark:bg-indigo-950/60 font-mono`}>{totals.pedidoAlcatraoReal || 0}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.pedidoCostelaGaucha}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 text-indigo-800 dark:text-indigo-300 font-bold bg-indigo-100/60 dark:bg-indigo-950/60 font-mono`}>{totals.pedidoCostelaReal || 0}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 text-blue-700 dark:text-blue-300 font-bold bg-blue-100/50 dark:bg-blue-950/50 font-mono`}>
                  {Math.round(totals.boi)}
                </td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 text-amber-700 dark:text-amber-400 font-bold`}>{totals.venda}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 font-bold text-slate-700 dark:text-slate-300`}>{Math.round(totals.sugestaoPedido)}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 text-indigo-700 dark:text-indigo-300 font-bold bg-indigo-100/50 dark:bg-indigo-950/50 font-mono`}>
                  {totals.pedidoFinal}
                </td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.pTransito}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 font-sans text-[10px] text-emerald-700 dark:text-emerald-400 font-bold`}>
                  {rows.filter(r => r.recebeuBoiHoje).length} SIM
                </td>

                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.camaraDianteiro}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.camaraTraseiro}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.camaraCoxao}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.camaraAlcatrao}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.camaraCostelaGaucha}</td>

                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.alcatra}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.contraFile}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.picanha}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.fileMignon}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.costelaCong}</td>

                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.paletaPecas}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.acemPecas}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.peitoPecas}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.musculoPecas}</td>

                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.chaPecas}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.patinhoPecas}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.lagartoRedondoPecas}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.lagartoPlanoPecas}</td>

                {/* CARNE EM CAIXA - TOTAL CAIXAS */}
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 font-bold text-orange-700 dark:text-orange-300 bg-orange-50/50 dark:bg-orange-950/30`} title={`Total Alcatra Caixa: ${totals.alcatraCaixa} cx`}>{totals.alcatraCaixa}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 font-bold text-orange-700 dark:text-orange-300 bg-orange-50/50 dark:bg-orange-950/30`} title={`Total Contra Filé Caixa: ${totals.contraFileCaixa} cx`}>{totals.contraFileCaixa}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 font-bold text-orange-700 dark:text-orange-300 bg-orange-50/50 dark:bg-orange-950/30`} title={`Total Acém Caixa: ${totals.acemCaixa} cx`}>{totals.acemCaixa}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 font-bold text-orange-700 dark:text-orange-300 bg-orange-50/50 dark:bg-orange-950/30`} title={`Total Paleta Caixa: ${totals.paletaCaixa} cx`}>{totals.paletaCaixa}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 font-bold text-orange-700 dark:text-orange-300 bg-orange-50/50 dark:bg-orange-950/30`} title={`Total Peito Caixa: ${totals.peitoCaixa} cx`}>{totals.peitoCaixa}</td>

                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 font-bold font-mono text-teal-700 dark:text-teal-300`}>{totals.bandaPecas}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 font-bold font-mono text-amber-700 dark:text-amber-400`}>{totals.bandaVenda}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 font-bold font-mono text-slate-700 dark:text-slate-300`}>{Math.round(totals.bandaSugestao)}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800 font-bold font-mono text-indigo-700 dark:text-indigo-300 bg-indigo-100/50 dark:bg-indigo-950/50`}>{totals.bandaPedido}</td>
                <td className={`text-center ${totalRow1Pad} border-r border-slate-200 dark:border-slate-800`}>{totals.costelaSuinaPecas}</td>
                <td className={`text-center ${totalRow1Pad}`}>{totals.pernilPecas}</td>
              </tr>

              {/* Row 2: TOTAL EM KG (100% Real com base na Desossa informada) */}
              <tr className={`text-slate-600 dark:text-slate-300 ${isCompactFit ? 'text-[9.5px]' : 'text-[10px]'} bg-slate-50 dark:bg-slate-950 font-mono tabular-nums`}>
                <td className={`${isCompactFit ? 'px-2 py-0.5' : 'px-3 py-1.5'} ${stickyLeftHeader} bg-slate-50 dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 font-sans tracking-wide text-slate-800 dark:text-slate-200`}>
                  TOTAL EM KG ({effectiveDesossaCarcassWeight}kg)
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`} title={`Câmara (${footerMetrics.camaraDianteiroKg.toLocaleString('pt-BR')} kg) + Desossa Dianteiro`}>
                  {footerMetrics.pedidoDianteiroKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`} title={`${totals.camaraTraseiro} pç × ${footerMetrics.traseiroPieceKg} kg`}>
                  {footerMetrics.pedidoTraseiroKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`} title={`Câmara (${footerMetrics.camaraCoxaoKg.toLocaleString('pt-BR')} kg) + Desossa Coxão`}>
                  {footerMetrics.pedidoCoxaoKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`} title={`Câmara (${footerMetrics.camaraAlcatraoKg.toLocaleString('pt-BR')} kg) + Desossa Alcatrão`}>
                  {footerMetrics.pedidoAlcatraoKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 text-indigo-700 dark:text-indigo-300 font-mono font-bold`} title={`${totals.pedidoAlcatraoReal || 0} pç × ${footerMetrics.alcatraoPieceKg} kg`}>
                  {footerMetrics.pedidoAlcatraoRealKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`} title={`${totals.camaraCostelaGaucha} pç × ${footerMetrics.costelaPieceKg} kg`}>
                  {footerMetrics.pedidoCostelaGauchaKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 text-indigo-700 dark:text-indigo-300 font-mono font-bold`} title={`${totals.pedidoCostelaReal || 0} pç × ${footerMetrics.costelaPieceKg} kg`}>
                  {footerMetrics.pedidoCostelaRealKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 text-blue-600 dark:text-blue-400 font-mono`} title={`${Math.round(totals.boi)} × ${effectiveDesossaCarcassWeight} kg`}>
                  {footerMetrics.boiKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 text-amber-600 dark:text-amber-400 font-mono`} title={`Total real de vendas (base ${effectiveDesossaCarcassWeight} kg)`}>
                  {footerMetrics.vendaKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 text-slate-500 font-mono`} title={`${Math.round(totals.sugestaoPedido)} × ${effectiveDesossaCarcassWeight} kg`}>
                  {footerMetrics.sugestaoPedidoKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 text-indigo-600 dark:text-indigo-400 font-mono font-bold`} title={`${totals.pedidoFinal} × ${effectiveDesossaCarcassWeight} kg`}>
                  {footerMetrics.pedidoFinalKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`} title={`${totals.pTransito} × ${effectiveDesossaCarcassWeight} kg`}>
                  {footerMetrics.pTransitoKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 text-slate-400`}>-</td>

                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`} title={`${totals.camaraDianteiro} pç × ${footerMetrics.dianteiroPieceKg} kg`}>
                  {footerMetrics.camaraDianteiroKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`} title={`${totals.camaraTraseiro} pç × ${footerMetrics.traseiroPieceKg} kg`}>
                  {footerMetrics.camaraTraseiroKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`} title={`${totals.camaraCoxao} pç × ${footerMetrics.coxaoPieceKg} kg`}>
                  {footerMetrics.camaraCoxaoKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`} title={`${totals.camaraAlcatrao} pç × ${footerMetrics.alcatraoPieceKg} kg`}>
                  {footerMetrics.camaraAlcatraoKg.toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`} title={`${totals.camaraCostelaGaucha} pç × ${footerMetrics.costelaPieceKg} kg`}>
                  {footerMetrics.camaraCostelaGauchaKg.toLocaleString('pt-BR')}
                </td>

                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`}>{Math.round(totals.alcatraKg).toLocaleString('pt-BR')}</td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`}>{Math.round(totals.contraFileKg).toLocaleString('pt-BR')}</td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`}>{Math.round(totals.picanhaKg).toLocaleString('pt-BR')}</td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`}>{Math.round(totals.fileMignonKg).toLocaleString('pt-BR')}</td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`}>{footerMetrics.costelaCongKg.toLocaleString('pt-BR')}</td>

                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`}>{Math.round(totals.paletaKg).toLocaleString('pt-BR')}</td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`}>{Math.round(totals.acemKg).toLocaleString('pt-BR')}</td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`}>{Math.round(totals.peitoKg).toLocaleString('pt-BR')}</td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`}>{Math.round(totals.musculoKg).toLocaleString('pt-BR')}</td>

                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`}>{Math.round(totals.chaKg).toLocaleString('pt-BR')}</td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`}>{Math.round(totals.patinhoKg).toLocaleString('pt-BR')}</td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`}>{Math.round(totals.lagartoRedondoKg).toLocaleString('pt-BR')}</td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800`}>{Math.round(totals.lagartoPlanoKg).toLocaleString('pt-BR')}</td>

                {/* CARNE EM CAIXA - TOTAL EM KG (23kg / 25kg por caixa) */}
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 font-bold text-orange-700 dark:text-orange-300`} title={`${totals.alcatraCaixa} cx × ${BOX_MEAT_WEIGHTS_KG.alcatraCaixa} kg`}>
                  {Math.round(totals.alcatraCaixaKg).toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 font-bold text-orange-700 dark:text-orange-300`} title={`${totals.contraFileCaixa} cx × ${BOX_MEAT_WEIGHTS_KG.contraFileCaixa} kg`}>
                  {Math.round(totals.contraFileCaixaKg).toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 font-bold text-orange-700 dark:text-orange-300`} title={`${totals.acemCaixa} cx × ${BOX_MEAT_WEIGHTS_KG.acemCaixa} kg`}>
                  {Math.round(totals.acemCaixaKg).toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 font-bold text-orange-700 dark:text-orange-300`} title={`${totals.paletaCaixa} cx × ${BOX_MEAT_WEIGHTS_KG.paletaCaixa} kg`}>
                  {Math.round(totals.paletaCaixaKg).toLocaleString('pt-BR')}
                </td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 font-bold text-orange-700 dark:text-orange-300`} title={`${totals.peitoCaixa} cx × ${BOX_MEAT_WEIGHTS_KG.peitoCaixa} kg`}>
                  {Math.round(totals.peitoCaixaKg).toLocaleString('pt-BR')}
                </td>

                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 text-slate-400`}>-</td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 text-slate-400`}>-</td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 text-slate-400`}>-</td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 font-bold text-indigo-600 dark:text-indigo-400 font-mono`}>{footerMetrics.bandaPedidoKg.toLocaleString('pt-BR')}</td>
                <td className={`text-center ${totalRow2Pad} border-r border-slate-200 dark:border-slate-800 text-slate-400`}>-</td>
                <td className={`text-center ${totalRow2Pad} text-slate-400`}>-</td>
              </tr>

              {/* Row 3: TOTAL GERAL EM R$ (100% Real com base no pedido e Desossa informada) */}
              <tr className={`bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-400 font-mono tabular-nums ${isCompactFit ? 'text-[10.5px]' : 'text-xs'} border-t border-emerald-300 dark:border-emerald-800/60`}>
                <td className={`${isCompactFit ? 'px-2 py-1.5' : 'px-3 py-2.5'} ${stickyLeftHeader} bg-emerald-100 dark:bg-emerald-950 border-r border-slate-200 dark:border-slate-800 font-sans font-bold flex items-center justify-between gap-2`}>
                  <span>TOTAL GERAL</span>
                  <span className={`${isCompactFit ? 'text-[10.5px]' : 'text-xs'} font-mono text-emerald-900 dark:text-emerald-300`}>
                    {formatCurrencyBRL(footerMetrics.totalGeralR$)}
                  </span>
                </td>
                <td colSpan={42} className={`${isCompactFit ? 'px-3 py-1.5 text-[10.5px]' : 'px-4 py-2 text-xs'} text-right text-emerald-900 dark:text-emerald-300 font-sans`}>
                  Total Real do Pedido ({yieldBasis === 'carcass' ? 'Carcaça' : 'Meia Carcaça'} {effectiveDesossaCarcassWeight}kg • {footerMetrics.totalOrderKg.toLocaleString('pt-BR')} kg):{' '}
                  <strong className={`font-mono text-slate-900 dark:text-white ${isCompactFit ? 'text-xs' : 'text-sm'}`}>
                    {formatCurrencyBRL(footerMetrics.totalGeralR$)}
                  </strong>{' '}
                  (Lote Consolidado das {rows.length} Lojas)
                </td>
              </tr>
            </tfoot>
          </table>
        );

        const fullscreenPortal =
          isFullscreen && typeof document !== 'undefined'
            ? createPortal(
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Planilha de Compra de Boi em Tela Cheia"
                  className="fixed inset-0 z-[9000] bg-slate-950/80 backdrop-blur-md p-1.5 sm:p-2.5 flex flex-col animate-fade-in"
                >
                  <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-300/90 dark:border-slate-700 shadow-[0_25px_80px_-15px_rgba(0,0,0,0.7)] overflow-hidden">
                    {/* Barra Operacional Compacta da Tela Cheia */}
                    <div className="px-3 py-2 bg-slate-900 text-white border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileSpreadsheet className="w-4 h-4 text-amber-400 shrink-0" />
                          <span className="text-xs sm:text-sm font-bold tracking-tight text-white whitespace-nowrap">
                            Planilha de Compra de Boi
                          </span>
                          <span className="hidden md:inline text-xs text-slate-400 whitespace-nowrap">
                            · {rows.length} Filiais
                          </span>
                        </div>

                        {/* Controle inline Desossa na Tela Cheia */}
                        <div className="flex items-center rounded-lg border border-purple-500/40 bg-purple-950/60 overflow-hidden shrink-0">
                          <button
                            type="button"
                            onClick={handleToggleYieldBasis}
                            className="px-2 py-1 hover:bg-purple-900/70 text-purple-200 font-semibold text-[11px] flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                            title="Alternar base de Desossa (Carcaça / Meia Carcaça)"
                          >
                            <Scissors className="w-3 h-3 text-purple-300" />
                            <span>{yieldBasis === 'carcass' ? 'Carcaça' : 'Meia Carc.'}</span>
                          </button>
                          <div className="flex items-center border-l border-purple-500/30 bg-slate-950/70 px-1.5 py-0.5">
                            <input
                              type="number"
                              min={1}
                              max={2000}
                              step="1"
                              value={desossaWeightInput}
                              onChange={(e) => setDesossaWeightInput(e.target.value)}
                              onBlur={handleCommitInlineDesossaWeight}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') e.currentTarget.blur();
                                else if (e.key === 'Escape') {
                                  setDesossaWeightInput(String(effectiveDesossaCarcassWeight));
                                  e.currentTarget.blur();
                                }
                              }}
                              aria-label="Peso da Desossa em kg"
                              className="w-10 text-right font-mono font-bold text-[11px] text-purple-200 bg-transparent focus:outline-none"
                            />
                            <span className="text-[10px] font-bold text-purple-300 ml-0.5">kg</span>
                          </div>
                        </div>

                        {currentSelectedRow && currentSelectedCol && (
                          <span className="hidden xl:inline text-[11px] text-slate-300 font-mono truncate max-w-[260px]">
                            · {currentSelectedRow.storeName} / {currentSelectedCol.label}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {/* Filtro rápido por filial */}
                        <div className="relative hidden sm:block">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            placeholder="Filtrar filial..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="bg-slate-800 border border-slate-700 rounded-lg pl-8 pr-2.5 py-1 text-[11px] text-slate-100 placeholder-slate-400 focus:outline-none focus:border-amber-400 w-32"
                          />
                        </div>

                        {/* Modo de Visualização: Ajuste Total (Sem Rolagem) vs 100% + Zoom */}
                        <div className="flex items-center gap-0.5 p-0.5 bg-slate-800 rounded-lg border border-slate-700">
                          <button
                            type="button"
                            onClick={() => setFullscreenViewMode('fit')}
                            className={`px-2 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                              fullscreenViewMode === 'fit'
                                ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                                : 'text-slate-300 hover:text-white'
                            }`}
                            title="Ajustar toda a planilha automaticamente na tela sem barras de rolagem"
                          >
                            Ajustar Tudo
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFullscreenViewMode('scroll');
                              setManualZoom(1);
                            }}
                            className={`px-2 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                              fullscreenViewMode === 'scroll' && manualZoom === 1
                                ? 'bg-slate-600 text-white font-bold shadow-xs'
                                : 'text-slate-300 hover:text-white'
                            }`}
                            title="Exibir em tamanho real 100% com rolagem"
                          >
                            100%
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAdjustZoom(-0.05)}
                            className="p-1 text-slate-300 hover:text-white hover:bg-slate-700 rounded cursor-pointer"
                            title="Diminuir zoom"
                          >
                            <ZoomOut className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-1 font-mono tabular-nums text-[10.5px] text-amber-300 font-bold min-w-[36px] text-center">
                            {Math.round(effectiveScale * 100)}%
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAdjustZoom(0.05)}
                            className="p-1 text-slate-300 hover:text-white hover:bg-slate-700 rounded cursor-pointer"
                            title="Aumentar zoom"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Ações operacionais rápidas na Tela Cheia */}
                        <button
                          type="button"
                          onClick={() => setIsFormulaProtected((prev) => !prev)}
                          className={`p-1.5 rounded-lg border text-xs transition cursor-pointer ${
                            isFormulaProtected
                              ? 'bg-amber-500/20 border-amber-500/40 text-amber-300 hover:bg-amber-500/30'
                              : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                          }`}
                          title={isFormulaProtected ? 'Fórmulas Protegidas (clique para liberar)' : 'Todas Editáveis (clique para proteger)'}
                        >
                          {isFormulaProtected ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        </button>

                        <button
                          type="button"
                          onClick={() => setIsSalesImportModalOpen(true)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                          title="Importar Relatório de Vendas"
                        >
                          <FileUp className="w-3.5 h-3.5" />
                          <span className="hidden lg:inline">Importar Vendas</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleApplySuggestionsToOrder}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-indigo-300 font-semibold text-[11px] flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                          title="Copiar Sugestões para a coluna Pedido"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span className="hidden xl:inline">Sugestão → Pedido</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setIsSaveModalOpen(true)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                          title="Salvar Versão da Planilha"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Salvar</span>
                        </button>

                        {onOpenPurchaseOrder && (
                          <button
                            type="button"
                            onClick={onOpenPurchaseOrder}
                            className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-[11px] flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                            title="Gerar Pedido de Compra"
                          >
                            <ShoppingCart className="w-3.5 h-3.5" />
                            <span className="hidden md:inline">Pedido</span>
                          </button>
                        )}

                        {onExportXLSX && (
                          <button
                            type="button"
                            onClick={onExportXLSX}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-400 transition cursor-pointer"
                            title="Exportar Excel (.XLSX)"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setIsPdfModalOpen(true)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-indigo-300 transition cursor-pointer"
                          title="Imprimir / Gerar PDF"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setIsFullscreen(false)}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px] flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ml-1"
                          title="Sair da Tela Cheia (Esc)"
                        >
                          <Minimize2 className="w-3.5 h-3.5" />
                          <span>Sair (Esc)</span>
                        </button>
                      </div>
                    </div>

                    {/* Área Central da Matriz em Tela Cheia */}
                    <div
                      ref={tableContainerRef}
                      tabIndex={0}
                      onKeyDown={handleTableKeyDown}
                      className="flex-1 min-h-0 flex flex-col outline-none bg-slate-100/70 dark:bg-slate-950/80"
                    >
                      <div
                        ref={fullscreenViewportRef}
                        className={`flex-1 min-h-0 relative outline-none ${
                          isCompactFit
                            ? 'overflow-hidden flex items-center justify-center p-2'
                            : 'overflow-auto p-2 erp-scrollbar'
                        }`}
                      >
                        {isCompactFit ? (
                          <div
                            style={{
                              width:
                                tableNaturalSize.w > 0
                                  ? Math.floor(tableNaturalSize.w * fitScale)
                                  : undefined,
                              height:
                                tableNaturalSize.h > 0
                                  ? Math.floor(tableNaturalSize.h * fitScale)
                                  : undefined,
                              position: 'relative',
                              flexShrink: 0,
                            }}
                            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg overflow-hidden"
                          >
                            <div
                              style={{
                                width: tableNaturalSize.w > 0 ? tableNaturalSize.w : 'max-content',
                                transform: `scale(${fitScale})`,
                                transformOrigin: 'top left',
                              }}
                            >
                              {matrixTable}
                            </div>
                          </div>
                        ) : (
                          <div
                            style={
                              manualZoom !== 1
                                ? {
                                    width:
                                      tableNaturalSize.w > 0
                                        ? Math.ceil(tableNaturalSize.w * manualZoom)
                                        : undefined,
                                    height:
                                      tableNaturalSize.h > 0
                                        ? Math.ceil(tableNaturalSize.h * manualZoom)
                                        : undefined,
                                  }
                                : undefined
                            }
                            className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-md"
                          >
                            <div
                              style={
                                manualZoom !== 1
                                  ? {
                                      width: tableNaturalSize.w > 0 ? tableNaturalSize.w : 'max-content',
                                      transform: `scale(${manualZoom})`,
                                      transformOrigin: 'top left',
                                    }
                                  : undefined
                              }
                            >
                              {matrixTable}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Rodapé Compacto de Atalhos e Totais em Tempo Real */}
                    <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 shrink-0">
                      <div className="flex items-center gap-2">
                        <Info className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        <span>
                          <strong>Navegação Excel:</strong> Setas / Tab / Enter movem · Digite números para editar · <strong>Esc</strong> sai da Tela Cheia
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        <span>
                          Pedido: <strong>{totals.pedidoFinal}</strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Peso Real: <strong>{footerMetrics.totalOrderKg.toLocaleString('pt-BR')} kg</strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                          Total Geral: {formatCurrencyBRL(footerMetrics.totalGeralR$)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>,
                document.body
              )
            : null;

        return (
          <>
            {!isFullscreen ? (
              <div
                ref={tableContainerRef}
                tabIndex={0}
                onKeyDown={handleTableKeyDown}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              >
                <div className="overflow-auto max-h-[72vh] relative outline-none erp-scrollbar">
                  {matrixTable}
                </div>
              </div>
            ) : (
              <div className="bg-slate-50 dark:bg-slate-900/60 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-10 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Planilha aberta em modo Tela Cheia
                </p>
                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Voltar à Visualização Padrão</span>
                </button>
              </div>
            )}
            {fullscreenPortal}
          </>
        );
      })()}

      {/* Sheet Footnote & Instructions */}
      <div className="bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400 shadow-sm">
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4 text-blue-500 dark:text-blue-400 shrink-0" />
          <span>
            <strong>Atalhos de Teclado (Estilo Excel):</strong> Use as <strong>Setas (↑ ↓ ← →)</strong>, <strong>Tab</strong> ou <strong>Enter</strong> para navegar entre células. Pressione <strong>F2</strong> ou <strong>comece a digitar números</strong> para alterar diretamente. <strong>Enter</strong> ou <strong>Tab</strong> salva e avança. <strong>Esc</strong> cancela.
          </span>
        </div>
        <div className="flex items-center gap-4 text-slate-700 dark:text-slate-300 font-mono text-[11px] shrink-0">
          <span>Sugestão Negativa = Excesso de Câmara</span>
          <span>Sugestão Positiva = Ponto de Reposição</span>
        </div>
      </div>

      {/* Modal de Limpar Dados da Planilha */}
      <ClearDataModal
        isOpen={isClearModalOpen}
        onClose={() => setIsClearModalOpen(false)}
        rows={rows}
        onUpdateMultiple={onUpdateMultiple}
        currentCutWeights={currentCutWeights}
      />

      {/* Modal de Auditoria de Fórmulas */}
      <FormulaAuditModal
        isOpen={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
        auditReport={auditReport}
        rows={rows}
        onUpdateMultiple={onUpdateMultiple}
        currentCutWeights={currentCutWeights}
        onJumpToCell={(rowIdx, field) => {
          const colIdx = EDITABLE_COLUMNS.findIndex(c => c.field === field);
          if (colIdx !== -1) {
            selectCell(rowIdx, colIdx, false);
          }
        }}
      />

      {/* Modal para Salvar Versão da Planilha (com Data Gravada) */}
      <SaveSheetModal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        rows={rows}
        onConfirmSave={handleConfirmSave}
      />

      {/* Modal de Histórico de Versões Salvas da Planilha */}
      <SheetHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        snapshots={localSnapshots}
        stores={stores || StorageService.getStores()}
        onRestoreSnapshot={handleRestore}
        onDeleteSnapshot={handleDelete}
      />

      {/* Modal de Impressão e Download em PDF da Planilha Completa */}
      {isPdfModalOpen && (
        <PrintSpreadsheetModal
          isOpen={isPdfModalOpen}
          onClose={() => setIsPdfModalOpen(false)}
          rows={rows}
          stores={stores || rows.map(r => ({ 
            id: r.storeId, 
            name: r.storeName, 
            code: r.storeName.replace(/[^0-9]/g, '') || '0', 
            city: 'RJ', 
            state: 'RJ',
            manager: 'Encarregado',
            chamberCapacityPieces: 100,
            active: true
          }))}
        />
      )}

      {/* Modal Oficial do Relatório de Pedido (Colunas Selecionadas) */}
      {isReportModalOpen && (
        <PrintReportModal
          isOpen={isReportModalOpen}
          onClose={() => setIsReportModalOpen(false)}
          rows={rows}
          stores={stores || rows.map(r => ({ 
            id: r.storeId, 
            name: r.storeName, 
            code: r.storeName.replace(/[^0-9]/g, '') || '0', 
            city: 'RJ', 
            state: 'RJ',
            manager: 'Encarregado',
            chamberCapacityPieces: 100,
            active: true
          }))}
        />
      )}

      {/* Modal de Importação de Relatório de Vendas -> Coluna VENDA (QTDE ÷ Desossa Carcaça) */}
      {isSalesImportModalOpen && (
        <SheetSalesImportModal
          isOpen={isSalesImportModalOpen}
          onClose={() => setIsSalesImportModalOpen(false)}
          rows={rows}
          stores={stores || StorageService.getStores()}
          effectiveCarcassWeight={effectiveDesossaCarcassWeight}
          yieldBasis={yieldBasis}
          onApplyStoreSales={handleApplyImportedStoreSales}
        />
      )}
    </div>
  );

  // Helper renderizador de células editáveis com suporte completo a Excel / Google Sheets
  function renderCell(
    row: SheetRowData, 
    rowIdx: number, 
    field: keyof SheetRowData, 
    extraClass = '', 
    customTitle = ''
  ) {
    const colIdx = EDITABLE_COLUMNS.findIndex(c => c.field === field);
    const isSelected = selectedCell?.rowIdx === rowIdx && selectedCell?.colIdx === colIdx;
    const isFormula = isFormulaField(field);
    const isProtected = isFormulaProtected && isFormula;
    const isCellInEditMode = isSelected && isEditing && !isProtected;
    const value = row[field];
    const cellKey = `${rowIdx}_${colIdx}`;
    const discrepancy = auditReport.discrepancyMap[`${rowIdx}_${field}`];

    let cellBg = '';
    if (discrepancy) {
      cellBg = 'bg-rose-100/90 dark:bg-rose-950/80 ring-2 ring-rose-500 text-rose-950 dark:text-rose-100 font-bold border-rose-400 z-10';
    } else if (isSelected) {
      cellBg = isCellInEditMode
        ? 'bg-white dark:bg-slate-900 ring-2 ring-emerald-500 z-20 shadow-lg'
        : 'bg-blue-100/80 dark:bg-blue-900/60 ring-2 ring-blue-600 dark:ring-blue-400 z-10 shadow-sm font-bold text-blue-950 dark:text-blue-100';
    } else if (isProtected) {
      cellBg = 'bg-slate-50/60 dark:bg-slate-950/40 hover:bg-amber-500/10 text-slate-700 dark:text-slate-300';
    } else {
      cellBg = 'hover:bg-amber-500/15 text-slate-700 dark:text-slate-200';
    }

    const computedTitle = discrepancy
      ? `⚠️ Divergência Matemática: Atual = ${discrepancy.currentValue} | Esperado = ${discrepancy.expectedValue}\nRegra: ${discrepancy.formulaRule}`
      : (isProtected ? `🔒 Fórmula Protegida (${customTitle || field})` : customTitle || undefined);

    return (
      <td 
        key={field}
        ref={(el) => { cellRefs.current[cellKey] = el; }}
        onClick={(e) => {
          e.stopPropagation();
          selectCell(rowIdx, colIdx, true);
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          selectCell(rowIdx, colIdx, true);
        }}
        title={computedTitle}
        className={`${isCompactFit ? 'px-1 py-0.5' : 'px-2 py-1.5'} text-center border-r border-slate-200 dark:border-slate-800/70 cursor-cell transition-all select-none relative ${cellBg} ${extraClass}`}
      >
        {isCellInEditMode ? (
          <div className="flex items-center justify-center">
            <input
              ref={cellInputRef}
              type="text"
              inputMode="decimal"
              placeholder="0"
              value={tempValue}
              onChange={(e) => {
                const val = e.target.value.replace(',', '.');
                if (/^-?\d*\.?\d*$/.test(val) || val === '') {
                  setTempValue(val);
                }
              }}
              onBlur={() => {
                if (isNavigatingRef.current) return;
                if (selectedCell) {
                  commitCurrentValue(selectedCell.rowIdx, selectedCell.colIdx, tempValue);
                  setIsEditing(false);
                }
              }}
              onKeyDown={handleInputKeyDown}
              className={`${isCompactFit ? 'w-11 py-0 text-[10.5px]' : 'w-16 py-0.5 text-xs'} bg-white dark:bg-slate-900 text-slate-950 dark:text-white border-2 border-emerald-500 text-center font-mono rounded shadow-lg focus:outline-none font-bold [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
            />
          </div>
        ) : (
          <div className="flex items-center justify-center gap-1">
            <span>{typeof value === 'number' ? (value % 1 !== 0 ? value.toFixed(1) : value) : (value ?? 0)}</span>
            {discrepancy && (
              <span className="text-rose-600 dark:text-rose-400 font-extrabold text-[10px] animate-pulse">
                ⚠️
              </span>
            )}
            {isProtected && !discrepancy && isSelected && (
              <Lock className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400 inline shrink-0" />
            )}
          </div>
        )}
      </td>
    );
  }
};
