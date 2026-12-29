export type MeatCategory = 
  | 'quarto_osso'       // Dianteiro c/ osso, Traseiro c/ osso, Ponta de Agulha
  | 'corte_traseiro'    // Alcatra, Contra Filé, Picanha, Mignon, Chã, Patinho, Lagarto
  | 'corte_dianteiro'   // Paleta, Acém, Peito, Músculo
  | 'suino'             // Costela Suína, Pernil
  | 'subproduto';       // Osso, Sebo, Graxa

export interface Product {
  id: string;
  code: string;
  name: string;
  category: MeatCategory;
  defaultPriceKg: number;      // Preço de referência da planilha / custo base
  sellingPriceKg: number;      // Preço praticado no balcão
  averageWeightPieceKg: number;// Peso médio por peça (ex: Banda 120kg, Quarto 60kg, Picanha 1.6kg)
  targetMarginPercent: number; // Margem alvo sobre venda (%)
  unit: 'KG' | 'PECA';
  isBoneOrFatWaste?: boolean;  // Sebo ou Osso
  yieldPercentStandard?: number; // % padrão esperado na desossa
}

export interface Store {
  id: string;
  code: string;
  name: string;
  city: string;
  manager: string;
  chamberCapacityPieces: number; // Capacidade da câmara fria (peças)
  active: boolean;
}

export interface Supplier {
  id: string;
  code: string;                 // Código interno (ex: FORN-01)
  name: string;                 // Razão Social / Nome Frigorífico
  tradeName?: string;           // Nome Fantasia / Marca
  cnpj: string;                 // CNPJ
  stateRegistration?: string;   // Inscrição Estadual (IE)
  sifNumber?: string;           // Selo SIF (ex: SIF 42)
  city: string;                 // Cidade da planta
  state: string;                // UF da planta
  contactName: string;          // Contato / Representante
  phone: string;                // Telefone / WhatsApp
  email: string;                // E-mail comercial
  paymentTerms?: string;        // Condições de pagamento (ex: 7 / 14 / 21 dias)
  standardCarcassWeightKg?: number; // Peso médio carcaça (ex: 260kg)
  active: boolean;              // Ativo / Inativo
  notes?: string;               // Observações
}

export interface SheetRowData {
  storeId: string;
  storeName: string;
  // DADOS PARA A GERAÇÃO DE PEDIDO
  pedidoDianteiro: number;
  pedidoTraseiro: number;
  pedidoCoxao: number;
  pedidoAlcatrao: number;          // Alcatrão Estoque / Soma (Câmara + Desossa)
  pedidoAlcatraoReal?: number;     // PEDIDO ALCATRAO (Quantidade pedida pela filial)
  pedidoCostelaGaucha: number;     // Costela G. Estoque / Câmara
  pedidoCostelaReal?: number;      // PEDIDO COSTELA (Quantidade pedida pela filial)
  venda?: number;              // Venda projetada / giro da filial (alias de boiAVenda)
  vendaReportQtyKg?: number;   // Total QTDE (kg) importado do relatório de vendas para recálculo dinâmico por Desossa (Carcaça / Meia Carcaça)
  boiAVenda: number;           // Mantido para compatibilidade total
  boi?: number;                // Somatório: (dianteiro + traseiro + coxão + alcatrão) / 2
  sugestaoPedido: number;      // Fórmula: venda - boi
  pedidoFinal?: number;        // Coluna "Pedido" adicionada para quantidade pedida pelo usuário
  pTransito: number;           // Peça Trânsito
  recebeuBoiHoje?: boolean;    // Confirmação se a filial recebeu boi hoje (SIM / NÃO)
  
  // PEÇA INTEIRA CÂMARA
  camaraDianteiro: number;
  camaraTraseiro: number;
  camaraCoxao: number;
  camaraAlcatrao: number;
  somaDoTraseiro: number;
  camaraCostelaGaucha: number;

  // BALCÃO / CÂMARA / DESOSSA (NOBRES)
  alcatra: number;
  alcatraPecas?: number;
  alcatraKg?: number;
  contraFile: number;
  contraFilePecas?: number;
  contraFileKg?: number;
  costelaCong: number;
  totalAlcatrao: number;
  picanha: number;
  picanhaPecas?: number;
  picanhaKg?: number;
  fileMignon: number;
  fileMignonPecas?: number;
  fileMignonKg?: number;

  // BALCÃO E DESOSSA - DIANTEIRO
  totalDianteiro: number;
  paletaKg: number;
  paletaPecas: number;
  acemKg: number;
  acemPecas: number;
  peitoKg: number;
  peitoPecas: number;
  musculoKg: number;
  musculoPecas: number;

  // BALCÃO E DESOSSA - COXÃO
  totalCoxao: number;
  chaKg: number;
  chaPecas: number;
  patinhoKg: number;
  patinhoPecas: number;
  lagartoRedondoKg: number;
  lagartoRedondoPecas: number;
  lagartoPlanoKg: number;
  lagartoPlanoPecas: number;

  // CARNE EM CAIXA (Alcatra/Contra Filé = 23kg/cx; Acém/Paleta/Peito = 25kg/cx)
  alcatraCaixa?: number;
  alcatraCaixaKg?: number;
  contraFileCaixa?: number;
  contraFileCaixaKg?: number;
  acemCaixa?: number;
  acemCaixaKg?: number;
  paletaCaixa?: number;
  paletaCaixaKg?: number;
  peitoCaixa?: number;
  peitoCaixaKg?: number;

  // CÂMARA / BALCÃO E DESOSSA
  bandaKg: number;
  bandaPecas: number;
  bandaVenda?: number;
  vendaSuino?: number;
  bandaSugestao?: number;
  bandaPedido?: number;
  pedidoSuino?: number;
  costelaSuinaPecas: number;
  pernilPecas: number;
}

export interface PurchaseBatchItem {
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
}

export interface PurchaseBatch {
  id: string;
  date: string;
  supplier: string;          // Frigorífico
  invoiceNumber: string;     // NF ou Número do Pedido
  headsCount: number;        // Qtd de bois / cabeças
  totalGrossWeightKg: number;// Peso total bruto
  arrobaPrice: number;       // Preço da arroba (@) em R$
  totalCostR$: number;       // Custo total da compra
  costPerKg: number;         // Custo por kg de carcaça
  targetStoreId?: string;    // 'TODAS' ou ID da loja
  status: 'PENDENTE' | 'RECEBIDO' | 'DESOSSADO';
  notes?: string;
  deliveryDate?: string;     // Previsão de entrega
  items?: PurchaseBatchItem[]; // Detalhamento por loja das 16 filiais
}

export interface YieldParams {
  carcassWeight: number;
  costPerKg: number;
  fatPriceKg: number;
  bonePriceKg: number;
  targetMargin: number;
  breakagePercent?: number; // % de quebra total padrão (default 25.0%, faixa 20% a 30%)
  costFormationMode?: 'VAREJO_PADRAO' | 'COM_GRAXARIA_AUXILIAR'; // Padrão de formação de custo
  basis: 'carcass' | 'piece';
  recoverGraxaria?: boolean;
  alcatraoCostKg?: number; // Custo de compra Alcatrão (R$/kg)
  costelaCostKg?: number;  // Custo de compra Costela Gaúcha (R$/kg)
  bandaCostKg?: number;    // Custo de compra Banda Suína (R$/kg)
  mesaProfitMargins?: Record<string, number>;
  mesaCarcassPercents?: Record<string, number>;
  mesaCostFactors?: Record<string, number>;
}

export interface PrimaryDesmembramentoMesa {
  id: string;
  code: string;
  name: string;
  alias: 'PEÇA DIANTEIRO' | 'PEÇA TRAZEIRO' | 'PEÇA COXAO' | 'PEÇA ALCATRAO' | 'PONTA DE AGULHA';
  carcassPercent: number; // % zootécnico sobre o boi casado (ex: 39%, 48%, 30%, 18%, 13%)
  marketCostFactor: number; // Multiplicador de mercado vs boi casado (ex: 0.81x, 1.246x, 1.16x, 1.39x, 0.73x)
  calculatedCostKg: number; // Custo por kg calculado pelo sistema
  weightKg: number; // Peso da peça no lote/carcaça
  totalCostR$: number; // Custo total da peça no lote
  sellingPriceKg: number; // Preço de venda da peça inteira
  averageDerivedPriceKg: number; // Preço médio de venda dos cortes desossados que saem da peça
  derivedCleanWeightKg: number; // Peso líquido dos cortes que saem da peça
  derivedRevenueR$: number; // Faturamento gerado no balcão pela desossa dessa peça
  marginOnCostPercent: number; // Markup s/ compra da peça
  marginOnSalePercent: number; // Margem s/ venda da peça desossada
  derivedCutCodes: string[];
  derivedCutNames: string[];
  description: string;
}

export interface YieldAnalysisCuts {
  productCode?: string;     // Código oficial do produto na base do ERP (ex: COR-PICANHA)
  name: string;
  category: 'NOBRE' | 'SEGUNDA' | 'COXAO' | 'COSTELA' | 'DESCARTE' | 'MESA_PRIMARIA';
  weightKg: number;
  yieldPercent: number;     // % do corte em relação à carcaça
  costPriceKg: number;      // Custo atribuído
  sellingPriceKg: number;   // Preço de venda praticado
  revenueR$: number;        // Faturamento gerado
  marginOnSalePercent: number; // Margem s/ venda %
  marginOnCostPercent: number; // Margem s/ compra (markup) %
  isWaste?: boolean;
  isPrimaryPiece?: boolean;  // Identifica PEÇA DIANTEIRO, PEÇA TRAZEIRO, PEÇA COXAO, PEÇA ALCATRAO
  parentMesaCode?: string;   // Código da mesa de desmembramento de origem (ex: BOI-DIANT, BOI-ALCAT, BOI-COXAO)
  parentMesaName?: string;   // Nome da mesa de desmembramento
  derivedCutsList?: string[]; // Cortes derivados que compõem a mesa
}

export interface WasteRecord {
  id: string;
  date: string;
  storeId: string;
  batchId?: string;
  fatWeightKg: number;       // Peso do sebo
  boneWeightKg: number;      // Peso do osso
  carcassOriginWeightKg: number; // Peso da carcaça de origem
  fatSalePriceKg: number;    // Preço recebido pelo sebo (R$/kg)
  boneSalePriceKg: number;   // Preço recebido pelo osso (R$/kg)
  fatRevenueR$: number;      // Receita com sebo
  boneRevenueR$: number;     // Receita com osso
  wastePercent: number;      // % total de quebra e descarte
  renderingPlant: string;    // Graxaria / Coletor
}

export interface StoreInventory {
  storeId: string;
  chamberPieces: number;     // Peças na câmara
  chamberWeightKg: number;   // Kg na câmara
  counterPieces: number;     // Peças desossadas / balcão
  counterWeightKg: number;   // Kg no balcão
  inTransitPieces: number;   // Peças em trânsito
  inTransitWeightKg: number; // Kg em trânsito
}

export interface StandardPurchaseOrderItem {
  storeId: string;
  storeName: string;
  dianteiro: number;
  traseiro: number;
  coxao: number;
  alcatrao: number;
  costelaGaucha: number;
  boi: number;               // (D + T + C + A) / 2
  venda: number;
  sugestao: number;          // Venda - Boi
  pedido: number;            // Quantidade de bois/peças pedidas
  estimatedWeightKg: number;
  estimatedTotalR$: number;
}

export interface StandardPurchaseOrder {
  id: string;
  orderNumber: string;
  date: string;
  deliveryDate: string;
  supplier: string;          // Frigorífico
  buyer: string;             // Comprador (Patrick Pessoa - GRUPO GAPP)
  arrobaPrice: number;       // Preço @ (ex: R$ 390,00)
  pricePerKg: number;        // Preço R$/kg (ex: R$ 26,00)
  totalBois: number;
  totalPieces: number;
  totalWeightKg: number;
  totalCostR$: number;
  items: StandardPurchaseOrderItem[];
  status: 'RASCUNHO' | 'ENVIADO' | 'CONFIRMADO';
  notes?: string;
}

export interface StockLaunchRecord {
  id: string;
  date: string;                 // Data formatada (ex: 03/10/2026 14:30)
  timestamp: number;            // Timestamp numérico
  storeId: string;              // ID da loja
  storeName: string;            // Nome da loja
  operatorName: string;         // Nome do usuário/encarregado que lançou
  totalPieces: number;          // Total de peças contadas
  totalKg: number;              // Total de kg calculados
  boisEquivalente: number;      // Bois calculados
  sugestaoPedido: number;       // Sugestão resultante
  rowData: SheetRowData;        // Snapshot dos cortes e dados salvos na planilha
  recebeuBoiHoje?: boolean;     // Se a loja informou que recebeu boi hoje
  notes?: string;
}

export interface SheetSnapshotRecord {
  id: string;
  name: string;                 // Título / Identificador da gravação
  date: string;                 // Data e hora legível (ex: "03/10/2026 13:45:10")
  timestamp: number;            // Timestamp numérico para ordenação e filtro
  author: string;               // Autor / Operador (ex: "Patrick Pessoa (Direção)", "Carlos Silva (Loja 01)")
  source: 'MANUAL_SHEET' | 'PORTAL_MOBILE' | 'INVENTORY_TAB' | 'AUTO_BACKUP' | 'PURCHASE_ORDER';
  notes?: string;               // Observações / Motivo da gravação
  totalStores: number;          // Quantidade de lojas salvas (16 lojas)
  totalPieces: number;          // Total de peças (pedidos + estoque)
  totalKg: number;              // Peso total estimado em Kg
  totalBois: number;            // Total de bois equivalentes calculados
  totalPurchaseR$: number;      // Custo financeiro estimado da compra
  rows: SheetRowData[];         // Snapshot completo das 16 linhas com todos os cortes e câmaras
}

export type DayOfWeekKey =
  | 'segunda'
  | 'terca'
  | 'quarta'
  | 'quinta'
  | 'sexta'
  | 'sabado'
  | 'domingo';

export interface PortalDaySchedule {
  day: DayOfWeekKey;
  label: string;         // Ex: "Segunda-feira"
  shortLabel: string;    // Ex: "Seg"
  enabled: boolean;      // Dia liberado para acesso dentro do horário
  openTime: string;      // Horário de abertura (HH:mm)
  closeTime: string;     // Horário de fechamento (HH:mm)
}

export interface PortalLockConfig {
  mode: 'LIBERADO' | 'HORARIO_PROGRAMADO' | 'BLOQUEADO';
  startTime: string;            // Horário padrão/fallback (Ex: "06:00")
  endTime: string;              // Horário padrão/fallback (Ex: "12:00")
  weeklySchedule?: PortalDaySchedule[]; // Programação semanal de Segunda a Domingo
  customMessage?: string;       // Mensagem personalizada exibida aos encarregados
  updatedBy?: string;           // Quem configurou (ex: "Patrick Pessoa - Gestor")
  updatedAt?: number;           // Timestamp da última alteração
}

// ==========================================
// USUÁRIOS E PERMISSÕES DO MÓDULO DE GESTÃO
// ==========================================
export type UserRole = 
  | 'DESENVOLVEDOR' 
  | 'DIRETOR' 
  | 'COMPRADOR' 
  | 'OPERACIONAL' 
  | 'VISUALIZADOR';

export interface SystemUser {
  id: string;
  name: string;             // Nome completo (ex: "Patrick Pessoa")
  username: string;         // Login de acesso (ex: "desenvolvedor")
  password: string;         // Senha de acesso (ex: "190996")
  role: UserRole;           // Cargo/Perfil no sistema
  roleTitle?: string;       // Título exibido (ex: "Desenvolvedor do Software")
  storeId?: string;         // Filial vinculada ao usuário (ou 'matriz')
  email?: string;
  avatar?: string;
  active: boolean;          // Ativo / Inativo
  allowedModules: string[]; // IDs dos módulos permitidos: 'dashboard', 'parameters', 'sheet', 'purchases', 'yield', 'quotes', 'perishables', 'inventory', 'portal', 'results', 'waste', 'devices', 'backup', 'users'
  preferredTheme?: 'solidcon' | 'light' | 'dark' | 'gapp-new'; // Tema padrão preferido pelo usuário
  createdAt: number;
  lastLoginAt?: number;
}

// ==========================================
// MÓDULO DE BACKUP ONLINE & AGENDAMENTOS
// ==========================================
export type BackupTriggerType = 'MANUAL' | 'AUTOMATICO_AGENDADO';
export type BackupStatus = 'SUCCESS' | 'FAILED' | 'IN_PROGRESS';
export type BackupPeriodicity = 'DIARIO' | 'INTERVALO_HORAS' | 'SEMANAL';

export interface BackupDataPayload {
  sheetRows: SheetRowData[];
  sheetSnapshots: SheetSnapshotRecord[];
  stockLaunches: StockLaunchRecord[];
  stores: Store[];
  suppliers: Supplier[];
  products: Product[];
  yieldParams: any;
  users?: SystemUser[];
  batches?: PurchaseBatch[];
  wasteRecords?: WasteRecord[];
}

export interface CloudBackupItem {
  id: string;                    // e.g. "BKP-20261004-201833"
  title: string;
  timestamp: number;
  dateFormatted: string;
  triggerType: BackupTriggerType;
  status: BackupStatus;
  author: string;
  recordsCount: number;
  sizeBytes: number;
  checksum: string;
  storageTarget: 'FIRESTORE_NUVEM' | 'LOCAL_CACHE';
  payload?: BackupDataPayload;
  notes?: string;
}

export interface BackupScheduleConfig {
  enabled: boolean;              // Ativo / Inativo
  periodicity: BackupPeriodicity;// 'DIARIO' | 'INTERVALO_HORAS' | 'SEMANAL'
  scheduledTime: string;         // 'HH:mm' (ex: "23:00")
  intervalHours: number;         // 1, 2, 4, 6, 12, 24 horas
  selectedDaysOfWeek: number[];  // 0 = Domingo, 1 = Segunda, etc.
  retentionDays: number;         // 7, 15, 30, 90, 0 = ilimitado
  autoNotify: boolean;           // Exibir notificação / toast na tela
  lastBackupTimestamp?: number;
  lastBackupStatus?: BackupStatus;
  nextScheduledTimestamp?: number;
}

// ==========================================
// MÓDULO DE APARELHOS CONECTADOS & SESSÕES
// ==========================================
export type DeviceAccessStatus = 'LIBERADO' | 'BLOQUEADO';

export interface ConnectedDevice {
  id: string;                      // ID único do dispositivo ou da sessão (ex: "dev-store1-169...")
  deviceId: string;                // Fingerprint persistente do aparelho (localStorage)
  storeId?: string;                // ID da filial conectada
  storeName?: string;              // Nome da filial conectada
  operatorName?: string;           // Nome do operador / encarregado conectado
  ip: string;                      // Endereço IP do cliente ou simulado/detectado
  macAddress: string;              // Endereço MAC ou Identificador de Hardware Simulado / Hash de Rede
  deviceModel: string;             // Modelo do celular / computador (ex: "Samsung Galaxy S23", "iPhone 15", "Chrome Windows")
  os: string;                      // Sistema operacional (ex: "Android 14", "iOS 17.4", "Windows 11")
  browser: string;                 // Navegador (ex: "Chrome Mobile 123", "Safari Mobile")
  connectionType: 'MOBILE_PORTAL' | 'DESKTOP_ERP' | 'TABLET_PWA';
  status: DeviceAccessStatus;      // 'LIBERADO' ou 'BLOQUEADO'
  firstConnectedAt: number;        // Timestamp da primeira conexão
  lastSeenAt: number;              // Timestamp da última atividade (heartbeat)
  sessionDurationSeconds: number;  // Tempo total de permanência / conectado em segundos
  accessCount: number;             // Quantidade total de acessos / conexões realizadas
  isOnline: boolean;               // Conectado em tempo real no momento (heartbeat < 2 min)
  blockedReason?: string;          // Motivo do bloqueio caso status seja 'BLOQUEADO'
  blockedAt?: number;              // Timestamp de quando foi bloqueado
  blockedBy?: string;              // Quem bloqueou (ex: "Patrick Pessoa (Direção)")
  locationHint?: string;           // Localização aproximada (ex: "Rio de Janeiro, RJ")
}

// ==========================================
// MÓDULO PEDIDO POR FRIGORÍFICO (CORTES & PDF)
// ==========================================
export type SlaughterhouseCutCategory =
  | 'dianteiro'
  | 'traseiro'
  | 'coxao'
  | 'alcatrao'
  | 'costela';

export type DesossaCategoryGroup =
  | 'SEGUNDA'
  | 'TRASEIRO'
  | 'COXAO'
  | 'NOBRE'
  | 'COSTELA';

export interface SlaughterhouseCategoryStandard {
  category: SlaughterhouseCutCategory;
  label: string;
  desossaGroup: DesossaCategoryGroup;
  standardWeightKg: number;      // Peso padrão da peça para conversão Venda KG -> Peças (ex: Dianteiro 45kg)
  carcassPercent: number;        // % sobre carcaça da Desossa (ex: 39%, 48%, 30%, 18%, 13%)
  costPerKg: number;             // Custo negociado com o frigorífico (R$/kg)
  includedCutsLabel: string;     // Lista de cortes pertencentes à categoria
}

export interface SlaughterhouseCategoryStock {
  pieces: number;
  chamberPieces: number;
  debonedPieces: number;
  kg: number;
  debonedKg: number;
  breakdown: string[];
}

export interface SlaughterhouseStoreStock {
  dianteiro: SlaughterhouseCategoryStock;
  traseiro: SlaughterhouseCategoryStock;
  coxao: SlaughterhouseCategoryStock;
  alcatrao: SlaughterhouseCategoryStock;
  costela: SlaughterhouseCategoryStock;
}

export interface SlaughterhouseSalesEntry {
  dianteiroKg: number;
  traseiroKg: number;
  coxaoKg: number;
  alcatraoKg: number;
  costelaKg: number;
}

export interface SlaughterhouseStoreOrderRow {
  storeId: string;
  storeName: string;
  pedidoDianteiro: number;
  pedidoTraseiro: number;
  pedidoCoxao: number;
  pedidoAlcatrao: number;
  pedidoCostela: number;
  sales: SlaughterhouseSalesEntry;
  notes?: string;
}

export interface PdfSalesParsedCutItem {
  id: string;
  cutName: string;
  rawCategory?: string;
  rawStore?: string;
  matchedStoreId?: string;
  matchedStoreName?: string;
  category: SlaughterhouseCutCategory;
  desossaGroup: DesossaCategoryGroup;
  weightKg: number;
  units?: number;
  revenueR$?: number;
  matchedBy: string;
}

export interface PdfSalesCategorySummary {
  category: SlaughterhouseCutCategory;
  label: string;
  desossaGroup: DesossaCategoryGroup;
  totalKg: number;
  standardWeightKg: number;
  exactPieces: number;
  roundedPieces: number;
  itemsCount: number;
}

export interface PdfSalesStoreSummary {
  storeId: string;
  storeName: string;
  itemsCount: number;
  totalKg: number;
  isUnmappedStore?: boolean;
  rawStoreLabel?: string;
  salesEntry: SlaughterhouseSalesEntry;
  pieces: {
    dianteiroPecas: number;
    traseiroPecas: number;
    coxaoPecas: number;
    alcatraoPecas: number;
    costelaPecas: number;
  };
}

export interface PdfSalesStoreTotal {
  storeId?: string;
  storeName: string;
  rawLabel?: string;
  totalQtyKg: number;
  revenueR$?: number;
  source: 'report_total_row' | 'sum_of_cuts';
}

export interface PdfSalesImportResult {
  fileName: string;
  parsedAt: number;
  parserEngine: 'gemini' | 'text_parser';
  rawSummaryNote?: string;
  targetStoreId?: string;
  recognizedStores?: { storeId: string; storeName: string; rawLabels: string[] }[];
  storeTotals?: PdfSalesStoreTotal[];
  unassignedCount?: number;
  items: PdfSalesParsedCutItem[];
  unclassifiedLines: string[];
}

export interface SlaughterhouseOrderDraft {
  supplierId: string;
  supplierName: string;
  orderNumber: string;
  orderDate: string;
  deliveryDate: string;
  buyer: string;
  paymentTerms: string;
  notes: string;
  standards: Record<SlaughterhouseCutCategory, SlaughterhouseCategoryStandard>;
  storeRows: SlaughterhouseStoreOrderRow[];
  lastPdfImport?: PdfSalesImportResult | null;
  updatedAt: number;
}

export interface SlaughterhouseOrderReportRow {
  storeId: string;
  storeName: string;
  stock: {
    dianteiroPecas: number;
    dianteiroKg: number;
    traseiroPecas: number;
    traseiroKg: number;
    coxaoPecas: number;
    coxaoKg: number;
    alcatraoPecas: number;
    alcatraoKg: number;
    costelaPecas: number;
    costelaKg: number;
  };
  sales: {
    dianteiroKg: number;
    dianteiroPecas: number;
    traseiroKg: number;
    traseiroPecas: number;
    coxaoKg: number;
    coxaoPecas: number;
    alcatraoKg: number;
    alcatraoPecas: number;
    costelaKg: number;
    costelaPecas: number;
  };
  order: {
    pedidoDianteiro: number;
    pedidoTraseiro: number;
    pedidoCoxao: number;
    pedidoAlcatrao: number;
    pedidoCostela: number;
    totalPieces: number;
    totalWeightKg: number;
    totalCostR$: number;
  };
}

export interface SlaughterhouseOrderRecord {
  id: string;
  orderType: 'FRIGORIFICO_CORTES';
  orderNumber: string;
  date: string;
  deliveryDate: string;
  supplier: string;
  supplierId?: string;
  supplierDetails?: Supplier;
  buyer: string;
  paymentTerms?: string;
  totalBois: number;               // Equivalente em cabeças/carcaças para compatibilidade com Firestore rules
  totalPieces: number;
  totalWeightKg: number;
  totalCostR$: number;
  status: 'RASCUNHO' | 'ENVIADO' | 'CONFIRMADO';
  notes?: string;
  standards: Record<SlaughterhouseCutCategory, SlaughterhouseCategoryStandard>;
  rows: SlaughterhouseOrderReportRow[];
  lastPdfImport?: PdfSalesImportResult | null;
  createdAt: number;
}

export interface OfficialSupplierOrderOptions {
  onlyStoresWithOrder?: boolean;
  freightType?: 'CIF (Entrega pelo Fornecedor)' | 'FOB (Retirada pelo Comprador)';
  deliveryLocation?: string;
  temperatureSpec?: string;
  validityDate?: string;
  customNotes?: string;
  stores?: Store[];
}



