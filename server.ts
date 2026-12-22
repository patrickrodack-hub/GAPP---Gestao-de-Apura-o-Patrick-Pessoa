import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { scrapeCepeaRealTime } from './src/services/cepeaScraper';
import { marketQuotesCacheService } from './src/services/marketQuotesCacheService';
import { perishablesTvPromoScraperService } from './src/services/perishablesTvPromoScraper';
import { getRealFinancialMarkets } from './src/services/financialMarketsServerService';
import type { FinancialPeriod } from './src/services/financialMarketsService';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const isProduction = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    next();
  });

  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  // Inicia Polling de Segundo Plano Contínuo (Ciclo de 60s)
  marketQuotesCacheService.startBackgroundPolling(60000);

  // Endpoint de Saúde
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'GAPP Apuração do Boi API',
      timestamp: new Date().toISOString()
    });
  });

  // Endpoint de Cotações com Cache TTL e Polling de Segundo Plano (Hub, Cortes & Balcão, Varejo 12 Redes)
  app.get('/api/market/quotes', async (_req, res) => {
    try {
      const data = await marketQuotesCacheService.getQuotes();
      res.setHeader('Cache-Control', 'public, max-age=30');
      res.json(data);
    } catch (err: any) {
      console.error('[API /api/market/quotes] Erro:', err);
      res.status(500).json({
        error: 'Erro ao carregar cotações com cache TTL',
        message: err?.message || 'Falha de comunicação'
      });
    }
  });

  // Endpoint para Forçar Sincronização Imediata
  app.post('/api/market/sync', async (_req, res) => {
    try {
      const data = await marketQuotesCacheService.forceSync();
      res.json(data);
    } catch (err: any) {
      console.error('[API /api/market/sync] Erro ao sincronizar mercado:', err);
      res.status(500).json({
        error: 'Erro ao forçar sincronização de mercado',
        message: err?.message || 'Falha de comunicação'
      });
    }
  });

  // Endpoint de Mercado Financeiro em Tempo Real (Dólar, Euro, Ouro, Bitcoin + Histórico)
  app.get('/api/markets/financial', async (req, res) => {
    try {
      const rawRange = String(req.query.range || '1mo');
      const allowed: FinancialPeriod[] = ['1d', '5d', '1mo', '3mo', '6mo', '1y'];
      const period: FinancialPeriod = allowed.includes(rawRange as FinancialPeriod)
        ? (rawRange as FinancialPeriod)
        : '1mo';
      const forceFresh = req.query.fresh === 'true';

      const data = await getRealFinancialMarkets(period, forceFresh);
      res.setHeader('Cache-Control', 'no-store');
      res.json(data);
    } catch (err: any) {
      console.error('[API /api/markets/financial] Erro ao buscar cotações:', err);
      res.status(500).json({
        error: 'Erro ao consultar cotações financeiras em tempo real',
        message: err?.message || 'Falha de comunicação externa'
      });
    }
  });

  // Endpoint de Scraping em Tempo Real do CEPEA/ESALQ (utiliza o cache em segundo plano)
  app.get('/api/cepea/scrape', async (_req, res) => {
    try {
      const cachedMarket = await marketQuotesCacheService.getQuotes();
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.json(cachedMarket.cepea);
    } catch (err: any) {
      try {
        const directScrape = await scrapeCepeaRealTime();
        res.setHeader('Cache-Control', 'public, max-age=60');
        res.json(directScrape);
      } catch (fallbackErr: any) {
        console.error('[API /api/cepea/scrape] Erro durante scraping:', fallbackErr);
        res.status(500).json({
          error: 'Erro ao executar scraping das cotações CEPEA',
          message: fallbackErr?.message || 'Falha de comunicação'
        });
      }
    }
  });

  // =========================================================================
  // ENDPOINTS DE SCRAPING REAL & AUDITORIA DE OFERTAS TV / ENCARTES RJ
  // =========================================================================

  // Endpoint de Consulta Real em Tempo Real das Ofertas Publicadas nas Redes do RJ
  app.get('/api/perishables/tv-promos/scrape', async (req, res) => {
    try {
      const forceFresh = req.query.fresh === 'true';
      const categoryId = typeof req.query.categoryId === 'string' && req.query.categoryId ? req.query.categoryId as any : undefined;
      const flvSubdivision = typeof req.query.flvSubdivision === 'string' && req.query.flvSubdivision ? req.query.flvSubdivision as any : undefined;
      const data = await perishablesTvPromoScraperService.scrapeTvPromosRealTime(forceFresh, {
        categoryId,
        flvSubdivision,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json(data);
    } catch (err: any) {
      console.error('[API /api/perishables/tv-promos/scrape] Erro:', err);
      res.status(500).json({
        error: 'Erro ao consultar ofertas oficiais das redes do RJ',
        message: err?.message || 'Falha de comunicação'
      });
    }
  });

  // Endpoint de Sincronização Real em Tempo Real das Redes Supermercadistas RJ (Motor de Perecíveis)
  app.post('/api/perishables/sync', async (req, res) => {
    try {
      const products = Array.isArray(req.body?.products) ? req.body.products : undefined;
      const categoryId = typeof req.body?.categoryId === 'string' && req.body.categoryId ? req.body.categoryId : undefined;
      const flvSubdivision = typeof req.body?.flvSubdivision === 'string' && req.body.flvSubdivision ? req.body.flvSubdivision : undefined;
      const forceFresh = req.body?.forceFresh !== false;
      const data = await perishablesTvPromoScraperService.syncAllPerishablesRealTime(products, {
        categoryId,
        flvSubdivision,
        forceFresh,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json(data);
    } catch (err: any) {
      console.error('[API /api/perishables/sync] Erro:', err);
      res.status(500).json({
        error: 'Erro ao executar sincronização ao vivo de perecíveis com as redes do RJ',
        message: err?.message || 'Falha de comunicação'
      });
    }
  });

  app.get('/api/perishables/sync', async (req, res) => {
    try {
      const categoryId = typeof req.query.categoryId === 'string' && req.query.categoryId ? req.query.categoryId as any : undefined;
      const flvSubdivision = typeof req.query.flvSubdivision === 'string' && req.query.flvSubdivision ? req.query.flvSubdivision as any : undefined;
      const forceFresh = req.query.fresh !== 'false';
      const data = await perishablesTvPromoScraperService.syncAllPerishablesRealTime(undefined, {
        categoryId,
        flvSubdivision,
        forceFresh,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json(data);
    } catch (err: any) {
      console.error('[API /api/perishables/sync] Erro:', err);
      res.status(500).json({
        error: 'Erro ao executar sincronização ao vivo de perecíveis com as redes do RJ',
        message: err?.message || 'Falha de comunicação'
      });
    }
  });

  // Endpoint de Auditoria de Integridade e Detecção de Discrepâncias de Preço
  app.post('/api/perishables/tv-promos/audit', async (req, res) => {
    try {
      const products = req.body?.products;
      if (!Array.isArray(products)) {
        return res.status(400).json({ error: 'Array de produtos é obrigatório para auditoria' });
      }
      const report = perishablesTvPromoScraperService.auditProductParity(products);
      res.json(report);
    } catch (err: any) {
      console.error('[API /api/perishables/tv-promos/audit] Erro:', err);
      res.status(500).json({
        error: 'Erro ao executar auditoria de dados de perecíveis',
        message: err?.message || 'Falha de processamento'
      });
    }
  });

  // Endpoint de Harmonização Automática para Restaurar Paridade de 100%
  app.post('/api/perishables/tv-promos/harmonize', async (req, res) => {
    try {
      const products = req.body?.products;
      if (!Array.isArray(products)) {
        return res.status(400).json({ error: 'Array de produtos é obrigatório para harmonização' });
      }
      const result = perishablesTvPromoScraperService.harmonizeProducts(products);
      res.json(result);
    } catch (err: any) {
      console.error('[API /api/perishables/tv-promos/harmonize] Erro:', err);
      res.status(500).json({
        error: 'Erro ao harmonizar preços de perecíveis',
        message: err?.message || 'Falha de processamento'
      });
    }
  });

  // Endpoint de Análise e Classificação de PDF ou Imagem de Vendas de Cortes (Pedido por Frigorífico)
  app.post('/api/slaughterhouse-order/parse-sales-pdf', async (req, res) => {
    try {
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return res.status(400).json({
          error: 'Corpo da requisição inválido',
          message: 'Envie um objeto JSON contendo o documento ou texto de vendas.'
        });
      }
      const { fileName, fileBase64, pdfBase64, mimeType, rawText, stores } = req.body;
      const { parseSalesPdfDocument } = await import('./src/services/pdfSalesParserServer');
      const result = await parseSalesPdfDocument({
        fileName: String(fileName || 'vendas-cortes.pdf').slice(0, 200),
        fileBase64: typeof fileBase64 === 'string' ? fileBase64 : undefined,
        pdfBase64: typeof pdfBase64 === 'string' ? pdfBase64 : undefined,
        mimeType: typeof mimeType === 'string' ? mimeType.slice(0, 100) : undefined,
        rawText: typeof rawText === 'string' ? rawText.slice(0, 500_000) : undefined,
        stores: Array.isArray(stores) ? stores.slice(0, 200) : undefined,
      });
      return res.json(result);
    } catch (err: any) {
      console.error('[API /api/slaughterhouse-order/parse-sales-pdf] Erro:', err);
      const status = typeof err?.statusCode === 'number' ? err.statusCode : 422;
      return res.status(status).json({
        error: 'Não foi possível processar o documento de vendas',
        message: err?.message || 'Falha ao extrair cortes vendidos do documento'
      });
    }
  });

  // Tratamento global de erros de parsing de requisição (ex.: PayloadTooLargeError, JSON inválido)
  app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!err) return next();
    if (err.type === 'entity.too.large' || err.status === 413) {
      return res.status(413).json({
        error: 'Tamanho do payload excedido',
        message: 'A requisição ultrapassou o limite permitido pelo servidor (25MB).'
      });
    }
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({
        error: 'Requisição JSON inválida',
        message: 'O corpo enviado não está em formato JSON válido.'
      });
    }
    return res.status(err.status || 500).json({
      error: 'Erro interno no servidor',
      message: err?.message || 'Falha inesperada no processamento da requisição.'
    });
  });

  // Garante que rotas /api/* nunca caiam no fallback HTML (<!doctype html>) do SPA
  app.all('/api/*', (req, res) => {
    res.status(404).json({
      error: 'Endpoint de API não encontrado',
      path: req.originalUrl
    });
  });

  // Integração com Vite
  if (!isProduction) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        host: '0.0.0.0',
        port: PORT,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[GAPP Server] Servidor Full-Stack rodando na porta ${PORT} (dev: ${!isProduction})`);
  });

  const gracefulShutdown = (signal: string) => {
    console.log(`[GAPP Server] Recebido ${signal}, encerrando polling e servidor com segurança...`);
    marketQuotesCacheService.stopBackgroundPolling();
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.once('SIGINT', () => gracefulShutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('[GAPP Server] Falha catastrófica ao inicializar servidor:', err);
  process.exit(1);
});
