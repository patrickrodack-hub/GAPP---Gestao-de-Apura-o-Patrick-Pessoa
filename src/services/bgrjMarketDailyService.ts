/**
 * BOLSA DE GÊNEROS ALIMENTÍCIOS DO RIO DE JANEIRO (BGRJ)
 * METADADOS DO BOLETIM DIÁRIO DE COTAÇÃO NO VAREJO FLUMINENSE
 *
 * Princípios de veracidade:
 * 1. Zero dados simulados ou preenchimento artificial.
 * 2. Cotações automáticas obtidas diretamente das APIs e encartes oficiais das redes do RJ.
 * 3. Redes sem API pública aberta permanecem em branco (—) até lançamento manual do comprador,
 *    e todos os lançamentos manuais são preservados entre sincronizações.
 */

import {
  PerishableProductItem,
  PerishableTvPromoOffer,
} from '../types/perishablesQuotes';

const BGRJ_LAST_CHECK_KEY = 'bgrj_market_bulletin_last_check_date_v12';

export interface BgrjBulletinMeta {
  bulletinNumber: string;
  tradingDateFormatted: string;
  dayOfWeekLabel: string;
  retailCycleTitle: string;
  validityWindow: string;
  marketStatus: 'PREGÃO ABERTO' | 'FECHAMENTO DIÁRIO';
  methodology: string;
  inspectedSources: string[];
}

export class BgrjMarketDailyService {
  /**
   * Obtém os metadados do Boletim Diário para a data atual
   */
  public static getBulletinMeta(currentDate: Date = new Date()): BgrjBulletinMeta {
    const pad = (n: number) => String(n).padStart(2, '0');
    const day = pad(currentDate.getDate());
    const month = pad(currentDate.getMonth() + 1);
    const year = currentDate.getFullYear();
    const dateFormatted = `${day}/${month}/${year}`;
    const dayOfWeek = currentDate.getDay();

    const nextDay = new Date(currentDate);
    nextDay.setDate(currentDate.getDate() + (dayOfWeek === 5 ? 2 : 1));
    const endDay = pad(nextDay.getDate());
    const endMonth = pad(nextDay.getMonth() + 1);
    const endYear = nextDay.getFullYear();
    const validityWindow = `${day}/${month} a ${endDay}/${endMonth}/${endYear}`;

    let dayOfWeekLabel = 'Dia Útil';
    let retailCycleTitle = 'Pesquisa de Perecíveis no Varejo Fluminense';

    switch (dayOfWeek) {
      case 0:
        dayOfWeekLabel = 'Domingo';
        retailCycleTitle = 'Ciclo de Fim de Semana • Perecíveis RJ';
        break;
      case 1:
        dayOfWeekLabel = 'Segunda-feira';
        retailCycleTitle = 'Reposição Semanal • Perecíveis RJ';
        break;
      case 2:
        dayOfWeekLabel = 'Terça-feira';
        retailCycleTitle = 'Terça e Quarta do Açougue & Feirão RJ';
        break;
      case 3:
        dayOfWeekLabel = 'Quarta-feira';
        retailCycleTitle = 'Quarta do Açougue & Feirão de Carnes RJ';
        break;
      case 4:
        dayOfWeekLabel = 'Quinta-feira';
        retailCycleTitle = 'Quinta e Sexta do Hortifrúti & Perecíveis RJ';
        break;
      case 5:
        dayOfWeekLabel = 'Sexta-feira';
        retailCycleTitle = 'Sexta da Carne & Fim de Semana RJ';
        break;
      case 6:
        dayOfWeekLabel = 'Sábado';
        retailCycleTitle = 'Fim de Semana Carioca • Carnes & Hortifrúti';
        break;
    }

    return {
      bulletinNumber: `BGRJ-${year}${month}${day}-VIVO`,
      tradingDateFormatted: dateFormatted,
      dayOfWeekLabel,
      retailCycleTitle,
      validityWindow,
      marketStatus: 'PREGÃO ABERTO',
      methodology:
        'Consulta ao vivo nas APIs e encartes oficiais das redes do RJ (Prezunic, Atacadão, Mundial, Zona Sul, Hortifruti e Guanabara). Redes sem API pública aberta permanecem em branco (—) para lançamento manual de pesquisa de campo.',
      inspectedSources: [
        'Prezunic RJ • API Oficial de Catálogo Online (VTEX)',
        'Atacadão RJ • API Oficial de Catálogo Online (VTEX)',
        'Supermercados Mundial • API Oficial de Encartes e Ofertas (GraphQL)',
        'Supermercados Zona Sul • API Oficial de Catálogo Online (VTEX)',
        'Hortifruti Natural da Terra • API Oficial de Catálogo Online (VTEX)',
        'Supermercados Guanabara • Portal Oficial de Ofertas (/produtos)',
      ],
    };
  }

  /**
   * Formata horário de referência de divulgação (mantido para compatibilidade de tipo)
   */
  public static getDynamicAdBroadcastTime(_mediaType: string, date: Date = new Date()): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    const day = pad(date.getDate());
    const month = pad(date.getMonth() + 1);
    return `Hoje (${day}/${month}) • Consulta Oficial RJ`;
  }

  /**
   * Não altera nem fabrica preços: preserva rigorosamente as cotações reais e manuais.
   */
  public static applyBgrjQuotationMethodology(
    products: PerishableProductItem[],
    _promoRegistry?: Record<string, PerishableTvPromoOffer>
  ): PerishableProductItem[] {
    return products;
  }

  /**
   * Mantido apenas para compatibilidade de assinatura — não sobrescreve preços com dados estáticos.
   */
  public static performDailyMarketCheck(
    currentProducts: PerishableProductItem[],
    _promoRegistry?: Record<string, PerishableTvPromoOffer>,
    _force = false
  ): {
    products: PerishableProductItem[];
    wasUpdated: boolean;
    bulletinMeta: BgrjBulletinMeta;
  } {
    return {
      products: currentProducts,
      wasUpdated: false,
      bulletinMeta: this.getBulletinMeta(),
    };
  }

  public static shouldRunDailyCheck(): boolean {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return false;
    const todayStr = new Date().toISOString().slice(0, 10);
    const lastCheck = localStorage.getItem(BGRJ_LAST_CHECK_KEY);
    return lastCheck !== todayStr;
  }

  public static markDailyCheckCompleted(): void {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
    const todayStr = new Date().toISOString().slice(0, 10);
    localStorage.setItem(BGRJ_LAST_CHECK_KEY, todayStr);
  }
}
