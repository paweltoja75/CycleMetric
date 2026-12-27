/**
 * Rejestr modułów (features). Powłoka (shell.js) wstawia w HTML puste miejsca `<div data-feat="…">`,
 * a ten rejestr montuje w nich moduły po każdym renderze. Dzięki temu logika i dane modułów
 * żyją w osobnych plikach TypeScript, a nie w jednym wielkim pliku widoku.
 */
import { tagIds } from '../core/jarvisView';
import { mountCalendar } from './macro/calendarView';
import { mountLiquidity } from './macro/liquidityView';
import { mountCorrelation } from './macro/correlationView';
import { mountCycles } from './cycles/cycleView';
import { mountWhere } from './cycles/whereView';
import { mountWaves, phaseText } from './cycles/wavesView';
import { mountPolicy } from './start/policyView';
import { mountReplay } from './start/replayView';
import { mountReplayGame } from './start/replayGame';
import { mountBot } from './bot/botView';
import { mountEtf, mountOnchain } from './risk/onchainView';
import { mountBackup } from './settings/backupView';
import { mountGold } from './macro/goldView';
import { mountRates } from './macro/ratesView';
import { mountCurve } from './macro/curveView';
import { mountInterest } from './sentiment/interestView';
import { mountStreet } from './sentiment/streetView';
import { mountMonthly } from './brief/monthlyView';
import { mountHashRibbons, mountStables } from './risk/chainExtraView';
import { mountAlerts } from './start/alertsView';
import { mountUpdateBanner } from './settings/updateView';
import { mountRiskChart } from './risk/riskChartView';
import { mountCycleLevels, mountSthRegime } from './risk/trendView';
import { mountCostBasis } from './risk/costBasisView';
import { mountChangelog, openHelp } from './settings/changelogView';
import { mountStrategy } from './settings/strategyView';
import { mountGoals } from './portfolio/goalsView';
import { mountLifeGoals } from './portfolio/lifeGoalsView';
import { mountRiskHeatmap } from './risk/heatmapView';
import { mountBottomOrder, mountBusinessClock } from './macro/businessView';
import { mountRiskHistory } from './risk/riskHistoryView';
import { mountLeverage } from './sentiment/leverageView';
import { mountFng } from './sentiment/fngView';
import { mountLedger } from './portfolio/ledgerView';
import { mountMyDca, mountSnow, openDcaConfig, openHoldEdit } from './portfolio/kulaView';
import { mountJarvisSettings } from './settings/jarvisView';
import { mountAnalog } from './cycles/analogView';
import { mountAcademy, mountCompass, mountDrawdown, mountMidtermMonths, mountWatch } from './compass/compassView';
import { mountHoldAdd } from './portfolio/holdAddView';
import { mountSnowChart } from './portfolio/snowChartView';
import { mountFngGauge, mountQuick } from './start/quickView';
import { mountNotify } from './notify/notifyView';
import { mountBrief, mountScenarios } from './brief/briefView';
import { mountLongCycles } from './cycles/longCycles';
import { mountMemo } from './start/memoView';
import { mountDataCenter } from './settings/dataCenter';
import { mountLoukas } from './cycles/loukasView';
import { mountQuantFan } from './risk/quantFanView';
import { mountRiskBands } from './risk/riskBandsView';
import { mountOnchainRisk } from './risk/onchainRiskView';
import { mountCycleClock } from './cycles/cycleClockView';
import { mountStress } from './macro/stressView';
import { mountCommodities } from './macro/commoditiesView';
import { findAndFlash, mountSearch, mountSearchButton } from './search/searchView';
import type { NavTarget } from './search/searchIndex';
import { mountSummaryHist } from './risk/summaryHistView';
import { mountRiskDca } from './risk/riskDcaView';
import { mountMidterm } from './cycles/midtermView';
import { mountHorizon, mountMetcalfe } from './compass/planTools';
import { mountCowenButton, openInbox } from './cowen/cowenInbox';
import { mountKnow } from './compass/itcNotes';
import { mountCapitulation } from './sentiment/capitView';
import { initMorningOpen, mountMorning } from './start/morningView';
import { mountDvol, mountExpiries } from './risk/optionsView';
import { mountAltRisk, mountAltSeason } from './risk/altView';
import { mountAggregate } from './start/aggregateView';

(window as unknown as { __CM_WAVEPH__: typeof phaseText }).__CM_WAVEPH__ = phaseText;

const REGISTRY: Record<string, (el: HTMLElement) => void> = {
  calendar: mountCalendar,
  liquidity: mountLiquidity,
  correlation: mountCorrelation,
  cycles: mountCycles,
  where: mountWhere,
  waves: mountWaves,
  policy: mountPolicy,
  replay: mountReplay,
  replaygame: mountReplayGame,
  bot: mountBot,
  onchain: mountOnchain,
  etf: mountEtf,
  backup: mountBackup,
  update: mountUpdateBanner,
  costbasis: mountCostBasis,
  lifegoals: mountLifeGoals,
  strategy: mountStrategy,
  gold: mountGold,
  rates: mountRates,
  curve: mountCurve,
  business: mountBusinessClock,
  bottomorder: mountBottomOrder,
  riskhist: mountRiskHistory,
  heatmap: mountRiskHeatmap,
  goals: mountGoals,
  changelog: mountChangelog,
  riskchart: mountRiskChart,
  alerts: mountAlerts,
  hashribbons: mountHashRibbons,
  stables: mountStables,
  monthly: mountMonthly,
  interest: mountInterest,
  street: mountStreet,
  leverage: mountLeverage,
  fng: mountFng,
  ledger: mountLedger,
  snow: mountSnow,
  mydca: mountMyDca,
  jarvis: mountJarvisSettings,
  holdadd: mountHoldAdd,
  snowchart: mountSnowChart,
  loukas: mountLoukas,
  compass: mountCompass,
  watch: mountWatch,
  drawdown: mountDrawdown,
  midtermmonths: mountMidtermMonths,
  academy: mountAcademy,
  know: mountKnow,
  'fng-gauge': mountFngGauge,
  quick: mountQuick,
  notify: mountNotify,
  brief: mountBrief,
  longcycles: mountLongCycles,
  memo: mountMemo,
  datacenter: mountDataCenter,
  scenarios: mountScenarios,
  quantfan: mountQuantFan,
  riskbands: mountRiskBands,
  onchainrisk: mountOnchainRisk,
  cycleclock: mountCycleClock,
  analog: mountAnalog,
  stress: mountStress,
  commodities: mountCommodities,
  sumhist: mountSummaryHist,
  riskdca: mountRiskDca,
  midterm: mountMidterm,
  capit: mountCapitulation,
  morning: mountMorning,
  dvol: mountDvol,
  expiries: mountExpiries,
  altseason: mountAltSeason,
  altrisk: mountAltRisk,
  aggregate: mountAggregate,
  horizon: mountHorizon,
  metcalfe: mountMetcalfe,
  sthregime: mountSthRegime,
  cyclelevels: mountCycleLevels,
};

export function mountFeatures(root: ParentNode = document): void {
  tagIds(root);
  root.querySelectorAll<HTMLElement>('[data-feat]').forEach((el) => {
    if (el.dataset.mounted) return;
    el.dataset.mounted = '1';
    try {
      REGISTRY[el.dataset.feat ?? '']?.(el);
    } catch (e) {
      console.error(e);
      el.innerHTML = '<p class="sm">Ten moduł chwilowo nie działa. Reszta aplikacji działa normalnie.</p>';
    }
  });
}

declare global {
  interface Window {
    __CM_FEAT__?: (root: ParentNode) => void;
    __CM_FIND__?: (text: string) => void;
  }
}

export function initFeatures(): void {
  window.__CM_FEAT__ = mountFeatures;
  window.__CM_FIND__ = findAndFlash;
  window.__CM_KULA_SHEET__ = (s) => (s === 'dca' ? openDcaConfig() : openHoldEdit());
  document.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('[data-help],#d-help')) { openHelp(); return; }
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-nav]');
    if (!b) return;
    try {
      const t = JSON.parse(b.dataset.nav!) as NavTarget & { inbox?: 'sug' };
      if (t.inbox) openInbox(t.inbox);
      else window.__CM_NAV__?.(t);
    } catch {
      /* zły adres */
    }
  });
  const drawer = document.getElementById('drawer');
  if (drawer) mountSearch(drawer);
  mountSearchButton();
  mountCowenButton();
  initMorningOpen();
  const settings = document.getElementById('sheet');
  if (settings) mountFeatures(settings);
}
