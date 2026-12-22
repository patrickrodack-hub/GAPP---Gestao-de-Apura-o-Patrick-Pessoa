import { perishablesTvPromoScraperService } from '../../src/services/perishablesTvPromoScraper.js';

export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return res.status(204).end();
  }

  try {
    let body: any = req.body;
    if (typeof body === 'string' && body.trim()) {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }
    body = body && typeof body === 'object' ? body : {};

    const products = Array.isArray(body.products) ? body.products : undefined;
    const categoryId =
      typeof body.categoryId === 'string' && body.categoryId
        ? body.categoryId
        : typeof req.query?.categoryId === 'string' && req.query.categoryId
        ? req.query.categoryId
        : undefined;
    const flvSubdivision =
      typeof body.flvSubdivision === 'string' && body.flvSubdivision
        ? body.flvSubdivision
        : typeof req.query?.flvSubdivision === 'string' && req.query.flvSubdivision
        ? req.query.flvSubdivision
        : undefined;
    const forceFresh = body.forceFresh !== false && req.query?.fresh !== 'false';

    const data = await perishablesTvPromoScraperService.syncAllPerishablesRealTime(products, {
      categoryId,
      flvSubdivision,
      forceFresh,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.status(200).json(data);
  } catch (err: any) {
    console.error('[Vercel API /api/perishables/sync] Erro:', err);
    const detail =
      err instanceof Error
        ? err.message
        : typeof err === 'string'
        ? err
        : err?.message
        ? String(err.message)
        : 'Falha de comunicação';
    return res.status(500).json({
      error: 'Erro ao executar sincronização ao vivo de perecíveis com as redes do RJ',
      message: detail,
    });
  }
}
