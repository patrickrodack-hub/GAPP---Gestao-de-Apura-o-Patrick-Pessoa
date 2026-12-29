import { Product, Store, SheetRowData, PurchaseBatch, WasteRecord, Supplier, StockLaunchRecord, SheetSnapshotRecord, PortalLockConfig, PortalDaySchedule, DayOfWeekKey, SystemUser, ConnectedDevice, DeviceAccessStatus, SlaughterhouseOrderDraft, SlaughterhouseOrderRecord } from '../types/erp';
import { INITIAL_PRODUCTS, INITIAL_STORES, INITIAL_SHEET_ROWS, INITIAL_BATCHES, INITIAL_WASTE_RECORDS, INITIAL_SUPPLIERS, INITIAL_USERS, ALL_SYSTEM_MODULES } from '../data/initialData';
import { INITIAL_CONNECTED_DEVICES } from '../data/initialDevices';
import {
  recalculateRowOrderFormulas,
  calculateSheetTotals,
  calculateSheetFooterRealMetrics,
  getCutYieldWeightsFromSimulation,
  getEffectiveDesossaCarcassWeight,
} from './calculationService';
import { FirebaseService } from './firebase';

function safeSetItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    console.warn(`[StorageService] Falha ao gravar chave "${key}" no armazenamento local (quota/privacidade):`, err);
  }
}

const STORAGE_KEYS = {
  PRODUCTS: 'apuracao_boi_products_v1',
  STORES: 'apuracao_boi_stores_v1',
  SHEET_ROWS: 'apuracao_boi_sheet_rows_v1',
  BATCHES: 'apuracao_boi_batches_v1',
  WASTE: 'apuracao_boi_waste_v1',
  SUPPLIERS: 'apuracao_boi_suppliers_v1',
  YIELD_PARAMS: 'apuracao_boi_yield_params_v1',
  STOCK_LAUNCHES: 'apuracao_boi_stock_launches_v1',
  SHEET_SNAPSHOTS: 'apuracao_boi_sheet_snapshots_v1',
  PORTAL_LOCK: 'apuracao_boi_portal_lock_v1',
  USERS: 'apuracao_boi_users_v1',
  SESSION_USER: 'apuracao_boi_session_user_v1',
  CONNECTED_DEVICES: 'gapp_connected_devices_v1',
  THEME: 'apuracao_boi_theme',
  ACTIVE_TAB: 'apuracao_boi_active_tab',
  SLAUGHTERHOUSE_DRAFT: 'gapp_slaughterhouse_order_draft_v1',
  SLAUGHTERHOUSE_ORDERS: 'gapp_slaughterhouse_orders_v1',
};

export const PORTAL_WEEKDAY_DEFS: Array<{
  day: DayOfWeekKey;
  jsDay: number;
  label: string;
  shortLabel: string;
}> = [
  { day: 'segunda', jsDay: 1, label: 'Segunda-feira', shortLabel: 'Seg' },
  { day: 'terca', jsDay: 2, label: 'Terça-feira', shortLabel: 'Ter' },
  { day: 'quarta', jsDay: 3, label: 'Quarta-feira', shortLabel: 'Qua' },
  { day: 'quinta', jsDay: 4, label: 'Quinta-feira', shortLabel: 'Qui' },
  { day: 'sexta', jsDay: 5, label: 'Sexta-feira', shortLabel: 'Sex' },
  { day: 'sabado', jsDay: 6, label: 'Sábado', shortLabel: 'Sáb' },
  { day: 'domingo', jsDay: 0, label: 'Domingo', shortLabel: 'Dom' },
];

export function normalizePortalWeeklySchedule(
  schedule?: PortalDaySchedule[],
  fallbackOpenTime = '06:00',
  fallbackCloseTime = '12:00'
): PortalDaySchedule[] {
  const safeOpen = /^\d{2}:\d{2}$/.test(fallbackOpenTime) ? fallbackOpenTime : '06:00';
  const safeClose = /^\d{2}:\d{2}$/.test(fallbackCloseTime) ? fallbackCloseTime : '12:00';
  const byDay = new Map<DayOfWeekKey, PortalDaySchedule>();
  if (Array.isArray(schedule)) {
    for (const item of schedule) {
      if (item && item.day) {
        byDay.set(item.day, item);
      }
    }
  }
  return PORTAL_WEEKDAY_DEFS.map(def => {
    const existing = byDay.get(def.day);
    return {
      day: def.day,
      label: def.label,
      shortLabel: def.shortLabel,
      enabled: existing ? Boolean(existing.enabled) : true,
      openTime: existing && /^\d{2}:\d{2}$/.test(existing.openTime) ? existing.openTime : safeOpen,
      closeTime: existing && /^\d{2}:\d{2}$/.test(existing.closeTime) ? existing.closeTime : safeClose,
    };
  });
}

function parseTimeHHMMToMinutes(timeStr: string): number {
  const [hStr, mStr] = (timeStr || '00:00').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return Math.max(0, Math.min(23, h)) * 60 + Math.max(0, Math.min(59, m));
}

export const DEFAULT_PORTAL_LOCK: PortalLockConfig = {
  mode: 'LIBERADO',
  startTime: '06:00',
  endTime: '12:00',
  weeklySchedule: normalizePortalWeeklySchedule(undefined, '06:00', '12:00'),
  customMessage: 'Lançamento de estoque liberado pelo Gestor para as filiais.',
  updatedBy: 'Patrick Pessoa (Gestor)',
  updatedAt: Date.now()
};

export const StorageService = {
  getProducts(): Product[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
      return data ? JSON.parse(data) : INITIAL_PRODUCTS;
    } catch {
      return INITIAL_PRODUCTS;
    }
  },

  saveProducts(products: Product[]) {
    safeSetItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
    FirebaseService.saveAllProducts(products).catch(() => {});
  },

  saveSingleProduct(product: Product) {
    try {
      const current = this.getProducts();
      const exists = current.some(p => p.id === product.id);
      const updated = exists ? current.map(p => p.id === product.id ? product : p) : [product, ...current];
      localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(updated));
      FirebaseService.saveProduct(product).catch(() => {});
    } catch {}
  },

  deleteProduct(productId: string) {
    try {
      const current = this.getProducts();
      const updated = current.filter(p => p.id !== productId);
      localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(updated));
      FirebaseService.deleteProduct(productId).catch(() => {});
    } catch {}
  },

  getStores(): Store[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.STORES);
      return data ? JSON.parse(data) : INITIAL_STORES;
    } catch {
      return INITIAL_STORES;
    }
  },

  saveStores(stores: Store[]) {
    safeSetItem(STORAGE_KEYS.STORES, JSON.stringify(stores));
    FirebaseService.saveStores(stores).catch(() => {});
  },

  saveSingleStore(store: Store) {
    try {
      const current = this.getStores();
      const exists = current.some(s => s.id === store.id);
      const updated = exists ? current.map(s => s.id === store.id ? store : s) : [store, ...current];
      localStorage.setItem(STORAGE_KEYS.STORES, JSON.stringify(updated));
      FirebaseService.saveStore(store).catch(() => {});
    } catch {}
  },

  deleteStore(storeId: string) {
    try {
      const current = this.getStores();
      const updated = current.filter(s => s.id !== storeId);
      localStorage.setItem(STORAGE_KEYS.STORES, JSON.stringify(updated));
      FirebaseService.deleteStore(storeId).catch(() => {});
    } catch {}
  },

  getSheetRows(): SheetRowData[] {
    try {
      const yp = this.getYieldParams();
      const cutWeights = getCutYieldWeightsFromSimulation(yp.carcassWeight, yp.basis || 'carcass', yp);
      const divisor = getEffectiveDesossaCarcassWeight(yp.carcassWeight, yp.basis || 'carcass');
      const data = localStorage.getItem(STORAGE_KEYS.SHEET_ROWS);
      const parsed: SheetRowData[] = data ? JSON.parse(data) : INITIAL_SHEET_ROWS;
      return parsed.map(r => recalculateRowOrderFormulas(r, cutWeights, divisor));
    } catch {
      const yp = this.getYieldParams();
      const cutWeights = getCutYieldWeightsFromSimulation(yp.carcassWeight, yp.basis || 'carcass', yp);
      const divisor = getEffectiveDesossaCarcassWeight(yp.carcassWeight, yp.basis || 'carcass');
      return INITIAL_SHEET_ROWS.map(r => recalculateRowOrderFormulas(r, cutWeights, divisor));
    }
  },

  saveSingleSheetRow(row: SheetRowData) {
    try {
      const current = this.getSheetRows();
      const updated = current.map(r => r.storeId === row.storeId ? row : r);
      localStorage.setItem(STORAGE_KEYS.SHEET_ROWS, JSON.stringify(updated));
      FirebaseService.saveSheetRow(row).catch(err => {
        console.warn('Erro ao salvar linha no Firestore:', err);
      });
    } catch (e) {
      console.warn('Erro local ao salvar linha:', e);
    }
  },

  saveSheetRows(rows: SheetRowData[], syncToCloud = true) {
    safeSetItem(STORAGE_KEYS.SHEET_ROWS, JSON.stringify(rows));
    if (syncToCloud) {
      FirebaseService.saveAllSheetRows(rows).catch(err => {
        console.warn('Persistindo em nuvem:', err);
      });
    }
  },

  getBatches(): PurchaseBatch[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.BATCHES);
      return data ? JSON.parse(data) : INITIAL_BATCHES;
    } catch {
      return INITIAL_BATCHES;
    }
  },

  saveBatches(batches: PurchaseBatch[]) {
    safeSetItem(STORAGE_KEYS.BATCHES, JSON.stringify(batches));
    FirebaseService.saveAllBatches(batches).catch(() => {});
  },

  saveSingleBatch(batch: PurchaseBatch) {
    try {
      const current = this.getBatches();
      const exists = current.some(b => b.id === batch.id);
      const updated = exists ? current.map(b => b.id === batch.id ? batch : b) : [batch, ...current];
      localStorage.setItem(STORAGE_KEYS.BATCHES, JSON.stringify(updated));
      FirebaseService.saveBatch(batch).catch(() => {});
    } catch {}
  },

  deleteBatch(batchId: string) {
    try {
      const current = this.getBatches();
      const updated = current.filter(b => b.id !== batchId);
      localStorage.setItem(STORAGE_KEYS.BATCHES, JSON.stringify(updated));
      FirebaseService.deleteBatch(batchId).catch(() => {});
    } catch {}
  },

  getWasteRecords(): WasteRecord[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.WASTE);
      return data ? JSON.parse(data) : INITIAL_WASTE_RECORDS;
    } catch {
      return INITIAL_WASTE_RECORDS;
    }
  },

  saveWasteRecords(waste: WasteRecord[]) {
    safeSetItem(STORAGE_KEYS.WASTE, JSON.stringify(waste));
    FirebaseService.saveAllWasteRecords(waste).catch(() => {});
  },

  saveSingleWasteRecord(record: WasteRecord) {
    try {
      const current = this.getWasteRecords();
      const exists = current.some(w => w.id === record.id);
      const updated = exists ? current.map(w => w.id === record.id ? record : w) : [record, ...current];
      localStorage.setItem(STORAGE_KEYS.WASTE, JSON.stringify(updated));
      FirebaseService.saveWasteRecord(record).catch(() => {});
    } catch {}
  },

  deleteWasteRecord(recordId: string) {
    try {
      const current = this.getWasteRecords();
      const updated = current.filter(w => w.id !== recordId);
      localStorage.setItem(STORAGE_KEYS.WASTE, JSON.stringify(updated));
      FirebaseService.deleteWasteRecord(recordId).catch(() => {});
    } catch {}
  },

  getSuppliers(): Supplier[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.SUPPLIERS);
      return data ? JSON.parse(data) : INITIAL_SUPPLIERS;
    } catch {
      return INITIAL_SUPPLIERS;
    }
  },

  saveSuppliers(suppliers: Supplier[]) {
    safeSetItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(suppliers));
    FirebaseService.saveAllSuppliers(suppliers).catch(() => {});
  },

  saveSingleSupplier(supplier: Supplier) {
    try {
      const current = this.getSuppliers();
      const exists = current.some(s => s.id === supplier.id);
      const updated = exists ? current.map(s => s.id === supplier.id ? supplier : s) : [supplier, ...current];
      localStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(updated));
      FirebaseService.saveSupplier(supplier).catch(() => {});
    } catch {}
  },

  deleteSupplier(supplierId: string) {
    try {
      const current = this.getSuppliers();
      const updated = current.filter(s => s.id !== supplierId);
      localStorage.setItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(updated));
      FirebaseService.deleteSupplier(supplierId).catch(() => {});
    } catch {}
  },

  savePurchaseOrder(order: any) {
    try {
      FirebaseService.savePurchaseOrder(order).catch(e => {
        console.warn('Erro ao salvar pedido de compra no Firestore:', e);
      });
    } catch {}
  },

  getYieldParams(): { 
    carcassWeight: number; 
    costPerKg: number; 
    fatPriceKg: number; 
    bonePriceKg: number; 
    targetMargin: number; 
    breakagePercent?: number; 
    costFormationMode?: 'VAREJO_PADRAO' | 'COM_GRAXARIA_AUXILIAR'; 
    basis: 'carcass' | 'piece'; 
    recoverGraxaria?: boolean; 
    alcatraoCostKg?: number; 
    costelaCostKg?: number; 
    bandaCostKg?: number;
    mesaProfitMargins?: Record<string, number>;
    mesaCarcassPercents?: Record<string, number>;
    mesaCostFactors?: Record<string, number>;
  } {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.YIELD_PARAMS);
      return data 
        ? { breakagePercent: 25.0, costFormationMode: 'VAREJO_PADRAO', recoverGraxaria: true, alcatraoCostKg: 29.00, costelaCostKg: 25.50, bandaCostKg: 26.00, ...JSON.parse(data) } 
        : { carcassWeight: 240, costPerKg: 26.00, fatPriceKg: 4.85, bonePriceKg: 0.90, targetMargin: 28, breakagePercent: 25.0, costFormationMode: 'VAREJO_PADRAO', basis: 'carcass', recoverGraxaria: true, alcatraoCostKg: 29.00, costelaCostKg: 25.50, bandaCostKg: 26.00 };
    } catch {
      return { carcassWeight: 240, costPerKg: 26.00, fatPriceKg: 4.85, bonePriceKg: 0.90, targetMargin: 28, breakagePercent: 25.0, costFormationMode: 'VAREJO_PADRAO', basis: 'carcass', recoverGraxaria: true, alcatraoCostKg: 29.00, costelaCostKg: 25.50, bandaCostKg: 26.00 };
    }
  },

  saveYieldParams(params: { 
    carcassWeight: number; 
    costPerKg: number; 
    fatPriceKg: number; 
    bonePriceKg: number; 
    targetMargin: number; 
    breakagePercent?: number; 
    costFormationMode?: 'VAREJO_PADRAO' | 'COM_GRAXARIA_AUXILIAR'; 
    basis: 'carcass' | 'piece'; 
    recoverGraxaria?: boolean; 
    alcatraoCostKg?: number; 
    costelaCostKg?: number; 
    bandaCostKg?: number;
    mesaProfitMargins?: Record<string, number>;
    mesaCarcassPercents?: Record<string, number>;
    mesaCostFactors?: Record<string, number>;
  }) {
    safeSetItem(STORAGE_KEYS.YIELD_PARAMS, JSON.stringify(params));
    FirebaseService.saveYieldParams(params).catch(() => {});
  },

  /**
   * Propaga e assume as quantidades de um pedido/lote para as filiais da Planilha Oficial.
   * Atualiza pedidoFinal, bandaPedido e pTransito (em trânsito) recalculando todas as fórmulas.
   */
  propagateOrderToSheetRows(
    currentRows: SheetRowData[],
    orderItems: Array<{
      storeId: string;
      pedido?: number;
      bandaPedido?: number;
      pedidoAlcatraoReal?: number;
      pedidoCostelaReal?: number;
    }>,
    options?: { updateTransit?: boolean }
  ): SheetRowData[] {
    const yp = this.getYieldParams();
    const cutWeights = getCutYieldWeightsFromSimulation(yp.carcassWeight, yp.basis || 'carcass', yp);
    const divisor = getEffectiveDesossaCarcassWeight(yp.carcassWeight, yp.basis || 'carcass');
    const itemMap = new Map(orderItems.map(it => [it.storeId, it]));
    const updated = currentRows.map(row => {
      const item = itemMap.get(row.storeId);
      if (!item) return row;
      const boiPedido = Number(item.pedido !== undefined ? item.pedido : row.pedidoFinal || 0);
      const bandaPedido = Number(item.bandaPedido !== undefined ? item.bandaPedido : row.bandaPedido || 0);
      const alcatraoPedido = Number(item.pedidoAlcatraoReal !== undefined ? item.pedidoAlcatraoReal : row.pedidoAlcatraoReal || 0);
      const costelaPedido = Number(item.pedidoCostelaReal !== undefined ? item.pedidoCostelaReal : row.pedidoCostelaReal || 0);
      const transitVal = options?.updateTransit !== false ? boiPedido : Number(row.pTransito || 0);
      
      const draft = {
        ...row,
        pedidoFinal: boiPedido,
        bandaPedido: bandaPedido,
        pedidoSuino: bandaPedido,
        pedidoAlcatraoReal: alcatraoPedido,
        pedidoCostelaReal: costelaPedido,
        pTransito: transitVal
      };
      return recalculateRowOrderFormulas(draft, cutWeights, divisor);
    });
    this.saveSheetRows(updated);
    return updated;
  },

  // ==========================================
  // CONTROLE & HORÁRIOS DO PORTAL MOBILE (GESTOR)
  // ==========================================
  getPortalLockConfig(): PortalLockConfig {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.PORTAL_LOCK);
      if (data) {
        const parsed = JSON.parse(data) as PortalLockConfig;
        return {
          ...DEFAULT_PORTAL_LOCK,
          ...parsed,
          weeklySchedule: normalizePortalWeeklySchedule(
            parsed.weeklySchedule,
            parsed.startTime || '06:00',
            parsed.endTime || '12:00'
          )
        };
      }
      return DEFAULT_PORTAL_LOCK;
    } catch {
      return DEFAULT_PORTAL_LOCK;
    }
  },

  savePortalLockConfig(config: PortalLockConfig) {
    const normalizedWeekly = normalizePortalWeeklySchedule(
      config.weeklySchedule,
      config.startTime || '06:00',
      config.endTime || '12:00'
    );
    const updated: PortalLockConfig = {
      ...config,
      weeklySchedule: normalizedWeekly,
      updatedAt: Date.now()
    };
    try {
      localStorage.setItem(STORAGE_KEYS.PORTAL_LOCK, JSON.stringify(updated));
    } catch {}
    FirebaseService.savePortalLockConfig(updated).catch(err => {
      console.warn('Erro ao salvar portal_lock no Firestore:', err);
    });
    return updated;
  },

  checkPortalAccess(config?: PortalLockConfig, referenceDate?: Date): {
    isOpen: boolean;
    status: 'LIBERADO' | 'HORARIO_PROGRAMADO' | 'BLOQUEADO';
    title: string;
    message: string;
    scheduleText: string;
    todaySchedule?: PortalDaySchedule;
    nextWindowText?: string;
  } {
    const cfg = config || this.getPortalLockConfig();
    
    if (cfg.mode === 'LIBERADO') {
      return {
        isOpen: true,
        status: 'LIBERADO',
        title: 'Portal Liberado para Lançamentos',
        message: cfg.customMessage || 'Lançamento de estoque liberado pelo Gestor para todas as filiais.',
        scheduleText: 'Acesso Livre (Sempre Liberado)'
      };
    }

    if (cfg.mode === 'BLOQUEADO') {
      return {
        isOpen: false,
        status: 'BLOQUEADO',
        title: 'Portal Temporariamente Bloqueado',
        message: cfg.customMessage || 'O portal de lançamento de estoque foi bloqueado temporariamente pela Gestão. Por favor, aguarde a liberação ou entre em contato com Patrick Pessoa.',
        scheduleText: 'Bloqueado Manualmente pelo Gestor'
      };
    }

    // Modo: HORARIO_PROGRAMADO (Avaliação por dia da semana: Segunda a Domingo)
    const now = referenceDate || new Date();
    const jsDay = now.getDay(); // 0=Dom, 1=Seg, ..., 6=Sab
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    const weeklySchedule = normalizePortalWeeklySchedule(
      cfg.weeklySchedule,
      cfg.startTime || '06:00',
      cfg.endTime || '12:00'
    );

    const todayDef = PORTAL_WEEKDAY_DEFS.find(d => d.jsDay === jsDay) || PORTAL_WEEKDAY_DEFS[0];
    const todayRule = weeklySchedule.find(d => d.day === todayDef.day) || weeklySchedule[0];

    const startMinutes = parseTimeHHMMToMinutes(todayRule.openTime);
    const endMinutes = parseTimeHHMMToMinutes(todayRule.closeTime);
    const isRangeValid = endMinutes > startMinutes;
    const isWithinHours =
      isRangeValid &&
      currentMinutes >= startMinutes &&
      (todayRule.closeTime === '23:59'
        ? currentMinutes <= endMinutes
        : currentMinutes < endMinutes);

    const isTodayOpen = todayRule.enabled && isWithinHours;

    // Calcula próxima janela de liberação se fechado agora
    const findNextWindowText = (): string | undefined => {
      if (todayRule.enabled && isRangeValid && currentMinutes < startMinutes) {
        return `Hoje (${todayRule.label}) às ${todayRule.openTime}`;
      }
      for (let offset = 1; offset <= 7; offset++) {
        const nextJsDay = (jsDay + offset) % 7;
        const nextDef = PORTAL_WEEKDAY_DEFS.find(d => d.jsDay === nextJsDay);
        if (!nextDef) continue;
        const nextRule = weeklySchedule.find(d => d.day === nextDef.day);
        if (nextRule && nextRule.enabled && parseTimeHHMMToMinutes(nextRule.closeTime) > parseTimeHHMMToMinutes(nextRule.openTime)) {
          const dayPrefix = offset === 1 ? `Amanhã (${nextRule.label})` : nextRule.label;
          return `${dayPrefix} às ${nextRule.openTime}`;
        }
      }
      return undefined;
    };

    if (isTodayOpen) {
      return {
        isOpen: true,
        status: 'HORARIO_PROGRAMADO',
        title: `Lançamento Liberado (${todayRule.label})`,
        message:
          cfg.customMessage ||
          `Lançamento de estoque liberado hoje (${todayRule.label}) das ${todayRule.openTime} às ${todayRule.closeTime}.`,
        scheduleText: `${todayRule.label}: liberado das ${todayRule.openTime} às ${todayRule.closeTime}`,
        todaySchedule: todayRule
      };
    }

    const nextWindowText = findNextWindowText();
    const defaultClosedMsg = !todayRule.enabled
      ? `O portal não possui expediente de lançamento programado para ${todayRule.label}.${
          nextWindowText ? ` Próxima abertura agendada: ${nextWindowText}.` : ''
        }`
      : `O portal de estoque está fora do horário programado para ${todayRule.label} (${todayRule.openTime} às ${todayRule.closeTime}).${
          nextWindowText ? ` Próxima abertura agendada: ${nextWindowText}.` : ''
        }`;

    return {
      isOpen: false,
      status: 'HORARIO_PROGRAMADO',
      title: !todayRule.enabled
        ? `Portal Fechado (${todayRule.label})`
        : 'Portal Fechado Fora do Horário',
      message:
        cfg.customMessage && !cfg.customMessage.includes('liberado pelo Gestor')
          ? `${cfg.customMessage}${nextWindowText ? ` • Próxima liberação: ${nextWindowText}` : ''}`
          : defaultClosedMsg,
      scheduleText: todayRule.enabled
        ? `${todayRule.label}: ${todayRule.openTime} às ${todayRule.closeTime}${
            nextWindowText ? ` • Próx.: ${nextWindowText}` : ''
          }`
        : `${todayRule.label}: Sem liberação programada${
            nextWindowText ? ` • Próx.: ${nextWindowText}` : ''
          }`,
      todaySchedule: todayRule,
      nextWindowText
    };
  },

  getStockLaunchRecords(): StockLaunchRecord[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.STOCK_LAUNCHES);
      if (data) return JSON.parse(data);
      // Mock inicial de exemplo para o histórico
      const initialHistory: StockLaunchRecord[] = [
        {
          id: 'launch-001',
          date: '02/10/2026 18:45',
          timestamp: Date.now() - 86400000,
          storeId: '1',
          storeName: 'Loja 01 - Centro',
          operatorName: 'Carlos Silva (Encarregado)',
          totalPieces: 128,
          totalKg: 2450,
          boisEquivalente: 10,
          sugestaoPedido: 2,
          rowData: INITIAL_SHEET_ROWS[0],
          notes: 'Contagem de fechamento semanal realizada na câmara fria 1 e balcão nobres.'
        },
        {
          id: 'launch-002',
          date: '02/10/2026 19:10',
          timestamp: Date.now() - 82800000,
          storeId: '2',
          storeName: 'Loja 02 - Zona Sul',
          operatorName: 'Marcos Souza (Conferente)',
          totalPieces: 95,
          totalKg: 1820,
          boisEquivalente: 8,
          sugestaoPedido: -1,
          rowData: INITIAL_SHEET_ROWS[1],
          notes: 'Contagem com sobra de dianteiro na câmara.'
        }
      ];
      localStorage.setItem(STORAGE_KEYS.STOCK_LAUNCHES, JSON.stringify(initialHistory));
      return initialHistory;
    } catch {
      return [];
    }
  },

  saveStockLaunchRecords(records: StockLaunchRecord[]) {
    safeSetItem(STORAGE_KEYS.STOCK_LAUNCHES, JSON.stringify(records));
  },

  addStockLaunchRecord(record: StockLaunchRecord) {
    const records = this.getStockLaunchRecords();
    const updated = [record, ...records];
    this.saveStockLaunchRecords(updated);
    FirebaseService.addStockLaunch(record).catch(err => {
      console.warn('Erro ao salvar lançamento no Firestore:', err);
    });
    return updated;
  },

  clearAllStockLaunchRecords() {
    try {
      localStorage.removeItem(STORAGE_KEYS.STOCK_LAUNCHES);
      localStorage.removeItem('gapp_stock_launched_stores');
      window.dispatchEvent(new CustomEvent('gapp_stock_launches_cleared'));
    } catch (e) {
      console.warn('Erro ao limpar histórico de lançamentos de estoque:', e);
    }
  },

  // ==========================================
  // HISTÓRICO DE GRAVAÇÕES DA PLANILHA (SNAPSHOTS)
  // ==========================================
  getSheetSnapshots(): SheetSnapshotRecord[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.SHEET_SNAPSHOTS);
      if (data) {
        return JSON.parse(data);
      }

      // Snapshot inicial demonstrativo da matriz oficial v11.1
      const initialYieldParams = this.getYieldParams();
      const initialRows = INITIAL_SHEET_ROWS.map(r => recalculateRowOrderFormulas(r));
      const totals = calculateSheetTotals(initialRows);
      const footerMetrics = calculateSheetFooterRealMetrics(initialRows, totals, initialYieldParams);
      const totalPieces = initialRows.reduce((acc, r) => 
        acc + (r.pedidoDianteiro || 0) + (r.pedidoTraseiro || 0) + (r.pedidoCoxao || 0) + (r.pedidoAlcatrao || 0) + (r.pedidoCostelaGaucha || 0), 0
      );
      const initialSnapshot: SheetSnapshotRecord = {
        id: 'snapshot-initial-v10.1',
        name: 'Planilha Oficial de Compra da Direção v11.1 (Matriz Base)',
        date: '01/10/2026 08:00:00',
        timestamp: new Date('2026-10-01T08:00:00').getTime(),
        author: 'Patrick Pessoa (Direção de Carnes)',
        source: 'AUTO_BACKUP',
        notes: 'Versão inicial homologada de referência da apuração do boi (16 filiais).',
        totalStores: initialRows.length,
        totalPieces: totalPieces,
        totalKg: footerMetrics.totalOrderKg > 0 ? footerMetrics.totalOrderKg : footerMetrics.boiKg,
        totalBois: Math.round(totals.boi || 0),
        totalPurchaseR$: footerMetrics.totalGeralR$,
        rows: initialRows
      };

      const initialList = [initialSnapshot];
      safeSetItem(STORAGE_KEYS.SHEET_SNAPSHOTS, JSON.stringify(initialList));
      return initialList;
    } catch {
      return [];
    }
  },

  saveSheetSnapshots(snapshots: SheetSnapshotRecord[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.SHEET_SNAPSHOTS, JSON.stringify(snapshots));
    } catch (e) {
      console.error('Erro ao salvar snapshots da planilha no storage:', e);
    }
  },

  addSheetSnapshot(snapshot: SheetSnapshotRecord): SheetSnapshotRecord[] {
    const existing = this.getSheetSnapshots();
    const updated = [snapshot, ...existing];
    this.saveSheetSnapshots(updated);
    FirebaseService.addSheetSnapshot(snapshot).catch(err => {
      console.warn('Erro ao salvar snapshot no Firestore:', err);
    });
    return updated;
  },

  deleteSheetSnapshot(id: string): SheetSnapshotRecord[] {
    const existing = this.getSheetSnapshots();
    const updated = existing.filter(s => s.id !== id);
    this.saveSheetSnapshots(updated);
    FirebaseService.deleteSheetSnapshot(id).catch(err => {
      console.warn('Erro ao excluir snapshot no Firestore:', err);
    });
    return updated;
  },

  async syncFromCloud(): Promise<{
    rows?: SheetRowData[];
    snapshots?: SheetSnapshotRecord[];
    launches?: StockLaunchRecord[];
    stores?: Store[];
    suppliers?: Supplier[];
    users?: SystemUser[];
    batches?: PurchaseBatch[];
    waste?: WasteRecord[];
    products?: Product[];
    yieldParams?: { carcassWeight: number; costPerKg: number; fatPriceKg: number; bonePriceKg: number; targetMargin: number; basis: 'carcass' | 'piece' };
  }> {
    try {
      const [
        cloudRows, 
        cloudSnapshots, 
        cloudLaunches, 
        cloudStores, 
        cloudSuppliers, 
        cloudUsers,
        cloudBatches,
        cloudWaste,
        cloudProducts,
        cloudYieldParams
      ] = await Promise.all([
        FirebaseService.getSheetRows(),
        FirebaseService.getSheetSnapshots(),
        FirebaseService.getStockLaunches(),
        FirebaseService.getStores(),
        FirebaseService.getSuppliers(),
        FirebaseService.getUsers(),
        FirebaseService.getBatches(),
        FirebaseService.getWasteRecords(),
        FirebaseService.getProducts(),
        FirebaseService.getYieldParams()
      ]);

      const result: {
        rows?: SheetRowData[];
        snapshots?: SheetSnapshotRecord[];
        launches?: StockLaunchRecord[];
        stores?: Store[];
        suppliers?: Supplier[];
        users?: SystemUser[];
        batches?: PurchaseBatch[];
        waste?: WasteRecord[];
        products?: Product[];
        yieldParams?: { carcassWeight: number; costPerKg: number; fatPriceKg: number; bonePriceKg: number; targetMargin: number; basis: 'carcass' | 'piece' };
      } = {};

      if (cloudRows && cloudRows.length > 0) {
        safeSetItem(STORAGE_KEYS.SHEET_ROWS, JSON.stringify(cloudRows));
        result.rows = cloudRows;
      }
      // CRÍTICO: Nunca sobrescrever a nuvem com dados padrão se a busca falhar ou estiver vazia!

      if (cloudSnapshots && cloudSnapshots.length > 0) {
        safeSetItem(STORAGE_KEYS.SHEET_SNAPSHOTS, JSON.stringify(cloudSnapshots));
        result.snapshots = cloudSnapshots;
      }

      if (cloudLaunches && cloudLaunches.length > 0) {
        safeSetItem(STORAGE_KEYS.STOCK_LAUNCHES, JSON.stringify(cloudLaunches));
        result.launches = cloudLaunches;
      }

      if (cloudStores && cloudStores.length > 0) {
        safeSetItem(STORAGE_KEYS.STORES, JSON.stringify(cloudStores));
        result.stores = cloudStores;
      }

      if (cloudSuppliers && cloudSuppliers.length > 0) {
        safeSetItem(STORAGE_KEYS.SUPPLIERS, JSON.stringify(cloudSuppliers));
        result.suppliers = cloudSuppliers;
      }

      if (cloudBatches && cloudBatches.length > 0) {
        safeSetItem(STORAGE_KEYS.BATCHES, JSON.stringify(cloudBatches));
        result.batches = cloudBatches;
      }

      if (cloudWaste && cloudWaste.length > 0) {
        safeSetItem(STORAGE_KEYS.WASTE, JSON.stringify(cloudWaste));
        result.waste = cloudWaste;
      }

      if (cloudProducts && cloudProducts.length > 0) {
        safeSetItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(cloudProducts));
        result.products = cloudProducts;
      }

      // Sincronização segura de Usuários no Firestore sem sobrescrita não autorizada
      if (cloudUsers && cloudUsers.length > 0) {
        const localUsers = this.getUsers();
        const map = new Map<string, SystemUser>();
        cloudUsers.forEach(u => map.set(u.id, u));
        localUsers.forEach(u => {
          if (!map.has(u.id)) {
            map.set(u.id, u);
          }
        });
        const mergedUsers = Array.from(map.values());
        safeSetItem(STORAGE_KEYS.USERS, JSON.stringify(mergedUsers));
        result.users = mergedUsers;
      }

      if (cloudYieldParams && cloudYieldParams.costPerKg > 0) {
        safeSetItem(STORAGE_KEYS.YIELD_PARAMS, JSON.stringify(cloudYieldParams));
        result.yieldParams = cloudYieldParams;
      }

      return result;
    } catch (err) {
      console.warn('Sincronização em nuvem offline, mantendo base local:', err);
      return {};
    }
  },

  createSnapshotFromRows(
    rows: SheetRowData[],
    name: string,
    author: string,
    source: SheetSnapshotRecord['source'],
    notes?: string
  ): SheetSnapshotRecord {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const formattedDate = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    
    // Calcula métricas exatas consolidadas respeitando os parâmetros reais de desossa e custo
    const totals = calculateSheetTotals(rows);
    const activeYieldParams = this.getYieldParams();
    const footerMetrics = calculateSheetFooterRealMetrics(rows, totals, activeYieldParams);
    const totalPieces = rows.reduce((acc, r) => 
      acc + (r.pedidoDianteiro || 0) + (r.pedidoTraseiro || 0) + (r.pedidoCoxao || 0) + (r.pedidoAlcatrao || 0) + (r.pedidoCostelaGaucha || 0), 0
    );

    return {
      id: `snapshot-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      name: name.trim() || `Planilha Salva - ${formattedDate}`,
      date: formattedDate,
      timestamp: now.getTime(),
      author: author.trim() || 'Direção de Carnes',
      source,
      notes: notes?.trim() || '',
      totalStores: rows.length,
      totalPieces: totalPieces,
      totalKg: footerMetrics.totalOrderKg > 0 ? footerMetrics.totalOrderKg : footerMetrics.boiKg,
      totalBois: Math.round(totals.boi || 0),
      totalPurchaseR$: footerMetrics.totalGeralR$,
      rows: JSON.parse(JSON.stringify(rows)) // Cópia profunda (deep clone imutável)
    };
  },

  resetAllToDefaults() {
    localStorage.removeItem(STORAGE_KEYS.PRODUCTS);
    localStorage.removeItem(STORAGE_KEYS.STORES);
    localStorage.removeItem(STORAGE_KEYS.SHEET_ROWS);
    localStorage.removeItem(STORAGE_KEYS.BATCHES);
    localStorage.removeItem(STORAGE_KEYS.WASTE);
    localStorage.removeItem(STORAGE_KEYS.SUPPLIERS);
    localStorage.removeItem(STORAGE_KEYS.YIELD_PARAMS);
    return {
      products: INITIAL_PRODUCTS,
      stores: INITIAL_STORES,
      sheetRows: INITIAL_SHEET_ROWS.map(r => recalculateRowOrderFormulas(r)),
      batches: INITIAL_BATCHES,
      waste: INITIAL_WASTE_RECORDS,
      suppliers: INITIAL_SUPPLIERS,
    };
  },

  exportSheetToCSV(rows: SheetRowData[]): void {
    const headers = [
      'Filial',
      'Ped. Dianteiro',
      'Ped. Traseiro',
      'Ped. Coxão',
      'Ped. Alcatrão',
      'Ped. Costela Gaúcha',
      'Boi (Somatório)',
      'Venda',
      'Sugestão (Venda - Boi)',
      'Pedido (Confirmado)',
      'P. Trânsito',
      'Câmara Dianteiro',
      'Câmara Traseiro',
      'Câmara Coxão',
      'Câmara Alcatrão',
      'Soma Traseiro',
      'Câmara Costela Gaúcha',
      'Alcatra',
      'Contra Filé',
      'Costela Cong',
      'Total Alcatrão',
      'Picanha (Kg)',
      'Filé Mignon (Kg)',
      'Total Dianteiro',
      'Paleta (Kg)',
      'Paleta (Peças)',
      'Acém (Kg)',
      'Acém (Peças)',
      'Peito (Kg)',
      'Peito (Peças)',
      'Músculo (Kg)',
      'Músculo (Peças)',
      'Total Coxão',
      'Chã (Kg)',
      'Chã (Peças)',
      'Patinho (Kg)',
      'Patinho (Peças)',
      'Lagarto Red. (Kg)',
      'Lagarto Red. (Peças)',
      'Lagarto Plano (Kg)',
      'Lagarto Plano (Peças)',
      'Alcatra Caixa (Cx)',
      'Alcatra Caixa (Kg)',
      'Contra Filé Caixa (Cx)',
      'Contra Filé Caixa (Kg)',
      'Acém Caixa (Cx)',
      'Acém Caixa (Kg)',
      'Paleta Caixa (Cx)',
      'Paleta Caixa (Kg)',
      'Peito Caixa (Cx)',
      'Peito Caixa (Kg)',
      'Banda (Kg)',
      'Banda (Peças)',
      'Costela Suína (Peças)',
      'Pernil (Peças)'
    ];

    const csvRows = [headers.join(';')];
    rows.forEach(r => {
      const rowValues = [
        `"${r.storeName}"`,
        r.pedidoDianteiro,
        r.pedidoTraseiro,
        r.pedidoCoxao,
        r.pedidoAlcatrao,
        r.pedidoCostelaGaucha,
        r.boi,
        r.venda ?? r.boiAVenda,
        r.sugestaoPedido,
        r.pedidoFinal,
        r.pTransito,
        r.camaraDianteiro,
        r.camaraTraseiro,
        r.camaraCoxao,
        r.camaraAlcatrao,
        r.somaDoTraseiro,
        r.camaraCostelaGaucha,
        r.alcatra,
        r.contraFile,
        r.costelaCong,
        r.totalAlcatrao,
        r.picanha,
        r.fileMignon,
        r.totalDianteiro,
        r.paletaKg,
        r.paletaPecas,
        r.acemKg,
        r.acemPecas,
        r.peitoKg,
        r.peitoPecas,
        r.musculoKg,
        r.musculoPecas,
        r.totalCoxao,
        r.chaKg,
        r.chaPecas,
        r.patinhoKg,
        r.patinhoPecas,
        r.lagartoRedondoKg,
        r.lagartoRedondoPecas,
        r.lagartoPlanoKg,
        r.lagartoPlanoPecas,
        r.alcatraCaixa || 0,
        r.alcatraCaixaKg ?? Math.round((r.alcatraCaixa || 0) * 23),
        r.contraFileCaixa || 0,
        r.contraFileCaixaKg ?? Math.round((r.contraFileCaixa || 0) * 23),
        r.acemCaixa || 0,
        r.acemCaixaKg ?? Math.round((r.acemCaixa || 0) * 25),
        r.paletaCaixa || 0,
        r.paletaCaixaKg ?? Math.round((r.paletaCaixa || 0) * 25),
        r.peitoCaixa || 0,
        r.peitoCaixaKg ?? Math.round((r.peitoCaixa || 0) * 25),
        r.bandaKg,
        r.bandaPecas,
        r.costelaSuinaPecas,
        r.pernilPecas
      ];
      csvRows.push(rowValues.join(';'));
    });

    const blob = new Blob(['\ufeff' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Apuracao_do_Boi_Planilha_v11.1_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  // ==========================================
  // GESTÃO DE USUÁRIOS E SESSÃO DO MÓDULO DE GESTÃO (v11.1)
  // ==========================================
  getUsers(): SystemUser[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.USERS);
      let users: SystemUser[] = data ? JSON.parse(data) : INITIAL_USERS;
      
      // Garante que o usuário desenvolvedor "patrick pessoa" sempre exista com senha "190996" e 100% dos módulos
      const hasDev = users.some(u => u.username.toLowerCase() === 'desenvolvedor' || u.role === 'DESENVOLVEDOR');
      if (!hasDev) {
        users = [INITIAL_USERS[0], ...users];
        try {
          localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
        } catch {}
      } else {
        // Assegura que o desenvolvedor tenha senha e acesso 100% íntegros a todos os 14 módulos
        const devIdx = users.findIndex(u => u.username.toLowerCase() === 'desenvolvedor' || u.role === 'DESENVOLVEDOR');
        if (devIdx >= 0) {
          users[devIdx] = {
            ...users[devIdx],
            name: 'Patrick Pessoa',
            username: 'desenvolvedor',
            role: 'DESENVOLVEDOR',
            roleTitle: 'Desenvolvedor do Software',
            storeId: users[devIdx].storeId || 'matriz',
            active: true,
            allowedModules: ALL_SYSTEM_MODULES.map(m => m.id)
          };
        }
      }

      // Migração suave: adiciona automaticamente 'perishables' e 'slaughterhouse_order' aos perfis aplicáveis
      let hasChanges = false;
      users = users.map(user => {
        if (user.role === 'DESENVOLVEDOR') {
          return {
            ...user,
            allowedModules: ALL_SYSTEM_MODULES.map(m => m.id)
          };
        }
        let nextModules = [...(user.allowedModules || [])];
        let changedUser = false;

        if (!nextModules.includes('perishables')) {
          if (user.role === 'DIRETOR' || user.role === 'COMPRADOR' || user.role === 'OPERACIONAL' || user.role === 'VISUALIZADOR') {
            nextModules.push('perishables');
            changedUser = true;
          }
        }
        if (!nextModules.includes('slaughterhouse_order')) {
          if (
            user.role === 'DIRETOR' ||
            user.role === 'COMPRADOR' ||
            (user.role === 'OPERACIONAL' && (nextModules.includes('purchases') || nextModules.includes('sheet')))
          ) {
            nextModules.push('slaughterhouse_order');
            changedUser = true;
          }
        }

        if (changedUser) {
          hasChanges = true;
          return {
            ...user,
            allowedModules: nextModules
          };
        }
        return user;
      });

      if (hasChanges) {
        try {
          localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
        } catch {}
      }

      return users;
    } catch {
      return INITIAL_USERS;
    }
  },

  saveUsers(users: SystemUser[]) {
    try {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
      // Persiste permanentemente no banco em nuvem Firestore
      FirebaseService.saveAllUsers(users).catch((e) => {
        console.warn('Erro ao sincronizar usuários salvos com Firestore:', e);
      });
    } catch (e) {
      console.warn('Erro ao salvar usuários no localStorage:', e);
    }
  },

  addUser(newUser: SystemUser): SystemUser[] {
    const current = this.getUsers();
    // Evita duplicidade de username
    const exists = current.some(u => u.username.toLowerCase() === newUser.username.toLowerCase());
    if (exists) {
      throw new Error(`O login "${newUser.username}" já está em uso por outro usuário.`);
    }
    const updated = [newUser, ...current];
    try {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(updated));
      // Grava diretamente o novo usuário no Firestore para não ser perdido em atualizações
      FirebaseService.saveUser(newUser).catch((e) => {
        console.warn('Erro ao salvar novo usuário no Firestore:', e);
      });
    } catch (e) {
      console.warn('Erro ao salvar usuário no localStorage:', e);
    }
    return updated;
  },

  updateUser(updatedUser: SystemUser): SystemUser[] {
    const current = this.getUsers();
    const updated = current.map(u => u.id === updatedUser.id ? updatedUser : u);
    try {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(updated));
      // Atualiza diretamente no Firestore
      FirebaseService.saveUser(updatedUser).catch((e) => {
        console.warn('Erro ao atualizar usuário no Firestore:', e);
      });
    } catch (e) {
      console.warn('Erro ao atualizar usuário no localStorage:', e);
    }
    
    // Se o usuário atual logado for o editado, atualiza também a sessão
    const session = this.getSessionUser();
    if (session && session.id === updatedUser.id) {
      this.setSessionUser(updatedUser);
    }
    return updated;
  },

  deleteUser(userId: string): SystemUser[] {
    const current = this.getUsers();
    const target = current.find(u => u.id === userId);
    if (target?.role === 'DESENVOLVEDOR' || target?.username.toLowerCase() === 'desenvolvedor') {
      throw new Error('O usuário Desenvolvedor principal não pode ser excluído do sistema.');
    }
    const updated = current.filter(u => u.id !== userId);
    try {
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(updated));
      // Remove permanentemente do Firestore
      FirebaseService.deleteUser(userId).catch((e) => {
        console.warn('Erro ao deletar usuário no Firestore:', e);
      });
    } catch (e) {
      console.warn('Erro ao deletar usuário no localStorage:', e);
    }
    return updated;
  },

  /**
   * Sincronização explícita e prioritária de usuários com a nuvem Firestore
   */
  async syncUsersFromCloud(): Promise<SystemUser[]> {
    try {
      const cloudUsers = await FirebaseService.getUsers();
      if (cloudUsers && cloudUsers.length > 0) {
        const localUsers = this.getUsers();
        const map = new Map<string, SystemUser>();
        
        // 1. Carrega todos os usuários da nuvem Firestore
        cloudUsers.forEach(u => map.set(u.id, u));
        
        // 2. Se houver algum usuário local que ainda não está na nuvem, faz o upload dele
        localUsers.forEach(u => {
          if (!map.has(u.id)) {
            map.set(u.id, u);
            FirebaseService.saveUser(u).catch(() => {});
          }
        });

        // 3. Garante que o Desenvolvedor principal Patrick Pessoa permaneça íntegro
        const hasDev = Array.from(map.values()).some(u => u.username.toLowerCase() === 'desenvolvedor' || u.role === 'DESENVOLVEDOR');
        if (!hasDev) {
          map.set(INITIAL_USERS[0].id, INITIAL_USERS[0]);
          FirebaseService.saveUser(INITIAL_USERS[0]).catch(() => {});
        }

        const merged = Array.from(map.values());
        localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(merged));
        return merged;
      } else {
        // Se a nuvem não retornou usuários (offline, erro ou cota), mantém a base local sem tentar sobrescrever o Firestore
        return this.getUsers();
      }
    } catch (e) {
      console.warn('Erro ao sincronizar usuários com a nuvem Firestore:', e);
      return this.getUsers();
    }
  },

  getSessionUser(): SystemUser | null {
    // Retorna null por padrão para desativar login automático
    return null;
  },

  setSessionUser(_user: SystemUser | null) {
    // Não persiste sessão no localStorage para evitar auto-login indesejado
    try {
      localStorage.removeItem(STORAGE_KEYS.SESSION_USER);
    } catch {}
  },

  clearSessionUser() {
    try {
      localStorage.removeItem(STORAGE_KEYS.SESSION_USER);
      sessionStorage.removeItem('apuracao_boi_temp_user');
    } catch {}
  },

  getSavedTheme(): string {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.THEME);
      if (saved === 'solidcon' || saved === 'light' || saved === 'dark' || saved === 'gapp-new') {
        return saved;
      }
      return 'gapp-new';
    } catch {
      return 'gapp-new';
    }
  },

  saveTheme(theme: string) {
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
    } catch {}
  },

  getSavedActiveTab(): string {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ACTIVE_TAB);
      return saved || 'dashboard';
    } catch {
      return 'dashboard';
    }
  },

  saveActiveTab(tab: string) {
    try {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_TAB, tab);
    } catch {}
  },

  // ========================================================
  // MÓDULO DE APARELHOS CONECTADOS & SESSÕES DE ACESSO
  // ========================================================

  getConnectedDevices(): ConnectedDevice[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.CONNECTED_DEVICES);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) {
          // Filtra e remove resquícios de IDs mockados antigos
          const cleaned = parsed.filter(d => 
            !d.id?.startsWith('dev_str_') && 
            !d.deviceId?.startsWith('dev-samsung-a54-str') && 
            !d.deviceId?.startsWith('dev-iphone-13-str') &&
            !d.deviceId?.startsWith('dev-motorola-g84-str') &&
            !d.deviceId?.startsWith('dev-xiaomi-note12-str') &&
            !d.deviceId?.startsWith('dev-samsung-s22-str') &&
            !d.deviceId?.startsWith('sim-dev-')
          ).map(d => {
            // Se for dispositivo móvel que ficou com nome herdado "Patrick Pessoa (Gestor)" no passado, ajusta para identificação real
            if ((d.connectionType === 'MOBILE_PORTAL' || /Android|iPhone|iPad|Mobile/i.test(d.os || '') || /Android|iPhone|iPad|Mobile/i.test(d.browser || '')) && d.operatorName === 'Patrick Pessoa (Gestor)') {
              return {
                ...d,
                operatorName: 'Operador Móvel (Portal)',
                storeName: 'Portal de Estoque Mobile'
              };
            }
            return d;
          });
          if (cleaned.length !== parsed.length) {
            localStorage.setItem(STORAGE_KEYS.CONNECTED_DEVICES, JSON.stringify(cleaned));
          }
          return cleaned;
        }
      }
      return [];
    } catch {
      return [];
    }
  },

  saveConnectedDevices(devices: ConnectedDevice[]) {
    try {
      localStorage.setItem(STORAGE_KEYS.CONNECTED_DEVICES, JSON.stringify(devices));
      FirebaseService.saveAllConnectedDevices(devices).catch(() => {});
    } catch (e) {
      console.warn('Erro ao salvar aparelhos conectados:', e);
    }
  },

  saveSingleDevice(device: ConnectedDevice): ConnectedDevice[] {
    try {
      const current = this.getConnectedDevices();
      const idx = current.findIndex(d => d.id === device.id || d.deviceId === device.deviceId);
      let updated: ConnectedDevice[];
      if (idx >= 0) {
        updated = [...current];
        updated[idx] = { ...updated[idx], ...device };
      } else {
        updated = [device, ...current];
      }
      localStorage.setItem(STORAGE_KEYS.CONNECTED_DEVICES, JSON.stringify(updated));
      FirebaseService.saveConnectedDevice(device).catch(() => {});
      return updated;
    } catch (e) {
      console.warn('Erro ao salvar dispositivo individual:', e);
      return this.getConnectedDevices();
    }
  },

  setDeviceStatus(deviceId: string, status: DeviceAccessStatus, blockedReason?: string, blockedBy?: string): ConnectedDevice[] {
    const current = this.getConnectedDevices();
    const updated = current.map(d => {
      if (d.id === deviceId || d.deviceId === deviceId) {
        return {
          ...d,
          status,
          blockedReason: status === 'BLOQUEADO' ? (blockedReason || 'Bloqueado pela administração da rede') : undefined,
          blockedAt: status === 'BLOQUEADO' ? Date.now() : undefined,
          blockedBy: status === 'BLOQUEADO' ? (blockedBy || 'Patrick Pessoa (Direção)') : undefined,
          lastSeenAt: Date.now()
        };
      }
      return d;
    });
    this.saveConnectedDevices(updated);
    return updated;
  },

  isDeviceBlocked(deviceId: string): { isBlocked: boolean; device?: ConnectedDevice } {
    const current = this.getConnectedDevices();
    const dev = current.find(d => d.deviceId === deviceId || d.id === deviceId);
    if (dev && dev.status === 'BLOQUEADO') {
      return { isBlocked: true, device: dev };
    }
    return { isBlocked: false, device: dev };
  },

  registerDeviceConnection(info: {
    deviceId: string;
    storeId?: string;
    storeName?: string;
    operatorName?: string;
    ip?: string;
    macAddress?: string;
    deviceModel?: string;
    os?: string;
    browser?: string;
    connectionType?: 'MOBILE_PORTAL' | 'DESKTOP_ERP' | 'TABLET_PWA';
    locationHint?: string;
  }): ConnectedDevice {
    const current = this.getConnectedDevices();
    const existingIndex = current.findIndex(d => d.deviceId === info.deviceId);
    const now = Date.now();

    if (existingIndex >= 0) {
      const existing = current[existingIndex];
      const updated: ConnectedDevice = {
        ...existing,
        storeId: info.storeId || existing.storeId,
        storeName: info.storeName || existing.storeName,
        operatorName: info.operatorName || existing.operatorName,
        ip: info.ip || existing.ip,
        macAddress: info.macAddress || existing.macAddress,
        deviceModel: info.deviceModel || existing.deviceModel,
        os: info.os || existing.os,
        browser: info.browser || existing.browser,
        connectionType: info.connectionType || existing.connectionType,
        accessCount: (existing.accessCount || 0) + 1,
        lastSeenAt: now,
        isOnline: true,
        sessionDurationSeconds: (existing.sessionDurationSeconds || 0) + 60,
        locationHint: info.locationHint || existing.locationHint
      };

      current[existingIndex] = updated;
      this.saveConnectedDevices(current);
      return updated;
    } else {
      const newDev: ConnectedDevice = {
        id: `dev_${info.storeId || 'geral'}_${now.toString(36)}`,
        deviceId: info.deviceId,
        storeId: info.storeId,
        storeName: info.storeName,
        operatorName: info.operatorName || 'Operador Conectado',
        ip: info.ip || '187.58.10.50',
        macAddress: info.macAddress || '02:42:AC:11:00:02',
        deviceModel: info.deviceModel || 'Aparelho Web',
        os: info.os || 'Desconhecido',
        browser: info.browser || 'Navegador Web',
        connectionType: info.connectionType || 'MOBILE_PORTAL',
        status: 'LIBERADO',
        firstConnectedAt: now,
        lastSeenAt: now,
        sessionDurationSeconds: 60,
        accessCount: 1,
        isOnline: true,
        locationHint: info.locationHint
      };

      const updatedList = [newDev, ...current];
      this.saveConnectedDevices(updatedList);
      return newDev;
    }
  },

  updateDeviceHeartbeat(deviceId: string, deltaSeconds: number = 30): void {
    try {
      const current = this.getConnectedDevices();
      const dev = current.find(d => d.deviceId === deviceId || d.id === deviceId);
      if (dev) {
        dev.lastSeenAt = Date.now();
        dev.isOnline = true;
        dev.sessionDurationSeconds = (dev.sessionDurationSeconds || 0) + deltaSeconds;
        localStorage.setItem(STORAGE_KEYS.CONNECTED_DEVICES, JSON.stringify(current));
        FirebaseService.saveConnectedDevice(dev).catch(() => {});
      }
    } catch (e) {
      console.warn('Erro ao atualizar heartbeat do aparelho:', e);
    }
  },

  markDeviceOffline(deviceId: string): void {
    try {
      const current = this.getConnectedDevices();
      const dev = current.find(d => d.deviceId === deviceId || d.id === deviceId);
      if (dev) {
        dev.isOnline = false;
        dev.lastSeenAt = Date.now();
        localStorage.setItem(STORAGE_KEYS.CONNECTED_DEVICES, JSON.stringify(current));
        FirebaseService.saveConnectedDevice(dev).catch(() => {});
      }
    } catch {}
  },

  deleteConnectedDevice(deviceId: string): ConnectedDevice[] {
    const current = this.getConnectedDevices();
    const updated = current.filter(d => d.id !== deviceId && d.deviceId !== deviceId);
    this.saveConnectedDevices(updated);
    FirebaseService.deleteConnectedDevice(deviceId).catch(() => {});
    return updated;
  },

  async clearAllOfflineDevices(): Promise<ConnectedDevice[]> {
    const current = this.getConnectedDevices();
    const now = Date.now();
    const active = current.filter(d => d.isOnline && (now - d.lastSeenAt < 120000));
    this.saveConnectedDevices(active);
    
    // Apaga os inativos do Firestore
    const toDelete = current.filter(d => !active.some(a => a.deviceId === d.deviceId));
    for (const d of toDelete) {
      FirebaseService.deleteConnectedDevice(d.deviceId || d.id).catch(() => {});
    }
    return active;
  },

  updateDeviceMetadata(deviceId: string, updates: { operatorName?: string; storeId?: string; storeName?: string }): ConnectedDevice[] {
    const current = this.getConnectedDevices();
    const updated = current.map(d => {
      if (d.id === deviceId || d.deviceId === deviceId) {
        const item: ConnectedDevice = {
          ...d,
          operatorName: updates.operatorName !== undefined ? updates.operatorName : d.operatorName,
          storeId: updates.storeId !== undefined ? updates.storeId : d.storeId,
          storeName: updates.storeName !== undefined ? updates.storeName : d.storeName,
          lastSeenAt: Date.now()
        };
        FirebaseService.saveConnectedDevice(item).catch(() => {});
        return item;
      }
      return d;
    });
    this.saveConnectedDevices(updated);
    return updated;
  },

  async syncConnectedDevices(): Promise<ConnectedDevice[]> {
    try {
      const cloud = await FirebaseService.getConnectedDevices();
      if (cloud && cloud.length > 0) {
        // Filtra qualquer mock do cloud e deleta do Firestore
        const validCloud: ConnectedDevice[] = [];
        for (const c of cloud) {
          const isMock = c.id?.startsWith('dev_str_') || 
            c.deviceId?.startsWith('dev-samsung-a54-str') || 
            c.deviceId?.startsWith('dev-iphone-13-str') ||
            c.deviceId?.startsWith('dev-motorola-g84-str') ||
            c.deviceId?.startsWith('dev-xiaomi-note12-str') ||
            c.deviceId?.startsWith('dev-samsung-s22-str') ||
            c.deviceId?.startsWith('sim-dev-');
          if (isMock) {
            FirebaseService.deleteConnectedDevice(c.deviceId || c.id).catch(() => {});
          } else {
            // Se for celular que veio com o nome padrão antigo do Gestor, ajusta
            if ((c.connectionType === 'MOBILE_PORTAL' || /Android|iPhone|iPad|Mobile/i.test(c.os || '') || /Android|iPhone|iPad|Mobile/i.test(c.browser || '')) && c.operatorName === 'Patrick Pessoa (Gestor)') {
              c.operatorName = 'Operador Móvel (Portal)';
              c.storeName = 'Portal de Estoque Mobile';
              FirebaseService.saveConnectedDevice(c).catch(() => {});
            }
            validCloud.push(c);
          }
        }

        const local = this.getConnectedDevices();
        const map = new Map<string, ConnectedDevice>();
        validCloud.forEach(c => {
          const key = c.deviceId || c.id;
          map.set(key, c);
        });
        local.forEach(l => {
          const key = l.deviceId || l.id;
          if (!map.has(key)) {
            map.set(key, l);
          }
        });
        const merged = Array.from(map.values());
        localStorage.setItem(STORAGE_KEYS.CONNECTED_DEVICES, JSON.stringify(merged));
        return merged;
      } else {
        const local = this.getConnectedDevices();
        return local;
      }
    } catch (e) {
      console.warn('Erro ao sincronizar aparelhos com a nuvem:', e);
      return this.getConnectedDevices();
    }
  },

  // ========================================================
  // MÓDULO PEDIDO POR FRIGORÍFICO (RASCUNHO & HISTÓRICO)
  // ========================================================
  getSlaughterhouseDraft(): SlaughterhouseOrderDraft | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SLAUGHTERHOUSE_DRAFT);
      return raw ? (JSON.parse(raw) as SlaughterhouseOrderDraft) : null;
    } catch {
      return null;
    }
  },

  saveSlaughterhouseDraft(draft: SlaughterhouseOrderDraft, syncToCloud = true): void {
    try {
      const updated = { ...draft, updatedAt: Date.now() };
      localStorage.setItem(STORAGE_KEYS.SLAUGHTERHOUSE_DRAFT, JSON.stringify(updated));
      if (syncToCloud) {
        FirebaseService.saveSlaughterhouseOrderDraft(updated).catch(() => {});
      }
    } catch (e) {
      console.warn('Erro ao salvar rascunho de Pedido por Frigorífico:', e);
    }
  },

  getSlaughterhouseOrders(): SlaughterhouseOrderRecord[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SLAUGHTERHOUSE_ORDERS);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  saveSlaughterhouseOrder(order: SlaughterhouseOrderRecord): SlaughterhouseOrderRecord[] {
    const current = this.getSlaughterhouseOrders();
    const exists = current.some(o => o.id === order.id);
    const updated = exists
      ? current.map(o => (o.id === order.id ? order : o))
      : [order, ...current];
    try {
      localStorage.setItem(STORAGE_KEYS.SLAUGHTERHOUSE_ORDERS, JSON.stringify(updated));
      FirebaseService.saveSlaughterhouseOrder(order).catch(err => {
        console.warn('Erro ao gravar Pedido por Frigorífico no Firestore:', err);
      });
    } catch (e) {
      console.warn('Erro ao salvar histórico de Pedido por Frigorífico:', e);
    }
    return updated;
  },

  deleteSlaughterhouseOrder(orderId: string): SlaughterhouseOrderRecord[] {
    const current = this.getSlaughterhouseOrders();
    const updated = current.filter(o => o.id !== orderId);
    try {
      localStorage.setItem(STORAGE_KEYS.SLAUGHTERHOUSE_ORDERS, JSON.stringify(updated));
      FirebaseService.deletePurchaseOrder(orderId).catch(() => {});
    } catch {}
    return updated;
  },

  async syncSlaughterhouseDataFromCloud(): Promise<{
    draft: SlaughterhouseOrderDraft | null;
    orders: SlaughterhouseOrderRecord[];
  }> {
    try {
      const [cloudDraft, cloudOrders] = await Promise.all([
        FirebaseService.getSlaughterhouseOrderDraft(),
        FirebaseService.getPurchaseOrders(),
      ]);

      let resolvedDraft = this.getSlaughterhouseDraft();
      if (cloudDraft && (!resolvedDraft || (cloudDraft.updatedAt || 0) > (resolvedDraft.updatedAt || 0))) {
        resolvedDraft = cloudDraft as SlaughterhouseOrderDraft;
        localStorage.setItem(STORAGE_KEYS.SLAUGHTERHOUSE_DRAFT, JSON.stringify(resolvedDraft));
      }

      const localOrders = this.getSlaughterhouseOrders();
      const filteredCloudOrders = Array.isArray(cloudOrders)
        ? (cloudOrders as any[]).filter(o => o?.orderType === 'FRIGORIFICO_CORTES')
        : [];

      const mergedMap = new Map<string, SlaughterhouseOrderRecord>();
      filteredCloudOrders.forEach(o => mergedMap.set(o.id, o as SlaughterhouseOrderRecord));
      localOrders.forEach(o => {
        if (!mergedMap.has(o.id)) {
          mergedMap.set(o.id, o);
        }
      });
      const mergedOrders = Array.from(mergedMap.values()).sort(
        (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
      );
      localStorage.setItem(STORAGE_KEYS.SLAUGHTERHOUSE_ORDERS, JSON.stringify(mergedOrders));

      return { draft: resolvedDraft, orders: mergedOrders };
    } catch {
      return {
        draft: this.getSlaughterhouseDraft(),
        orders: this.getSlaughterhouseOrders(),
      };
    }
  }
};
