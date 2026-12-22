import { perishablesTvPromoScraperService } from '../../../src/services/perishablesTvPromoScraper.js';

export default async function handler(req: any, res: any) {
  try {
    const forceFresh = req.query?.fresh === 'true';
    const categoryId =
      typeof req.query?.categoryId === 'string' && req.query.categoryId
        ? req.query.categoryId
        : undefined;
    const flvSubdivision =
      typeof req.query?.flvSubdivision === 'string' && req.query.flvSubdivision
        ? req.query.flvSubdivision
        : undefined;

    const data = await perishablesTvPromoScraperService.scrapeTvPromosRealTime(forceFresh, {
      categoryId,
      flvSubdivision,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.status(200).json(data);
  } catch (err: any) {
    console.error('[Vercel API /api/perishables/tv-promos/scrape] Erro:', err);
    return res.status(500).json({
      error: 'Erro ao consultar ofertas oficiais das redes do RJ',
      message: err?.message || 'Falha de comunicação',
    });
  }
}
