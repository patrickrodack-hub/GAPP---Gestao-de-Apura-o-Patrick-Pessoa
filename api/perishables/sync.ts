import { perishablesTvPromoScraperService } from '../../src/services/perishablesTvPromoScraper';

export default async function handler(req: any, res: any) {
  try {
    const products = Array.isArray(req.body?.products) ? req.body.products : undefined;
    const categoryId =
      typeof req.body?.categoryId === 'string' && req.body.categoryId
        ? req.body.categoryId
        : typeof req.query?.categoryId === 'string' && req.query.categoryId
        ? req.query.categoryId
        : undefined;
    const flvSubdivision =
      typeof req.body?.flvSubdivision === 'string' && req.body.flvSubdivision
        ? req.body.flvSubdivision
        : typeof req.query?.flvSubdivision === 'string' && req.query.flvSubdivision
        ? req.query.flvSubdivision
        : undefined;
    const forceFresh = req.body?.forceFresh !== false && req.query?.fresh !== 'false';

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
    return res.status(500).json({
      error: 'Erro ao executar sincronização ao vivo de perecíveis com as redes do RJ',
      message: err?.message || 'Falha de comunicação',
    });
  }
}
