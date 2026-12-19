import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Check, RefreshCw, Settings2 } from 'lucide-react';
import type { WorkspacePayload } from '../../types/crewlife';
import { authFetch } from '../../lib/firebase';
import { convertCurrency, formatMoneyDisplay, getCurrencyDecimals } from '../../lib/money';
import {
  formatExchangeRateDisplay,
  getDefaultUsdTarget,
  resolveUsdDisplayFromSources,
  type SimpleRateRow,
} from '../../lib/rateDisplay';

interface CurrencyRateBarProps {
  workspace: WorkspacePayload;
  onRefreshWorkspace: () => Promise<void>;
  onOpenSettings: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

interface UsdRatesResponse {
  baseCurrency: 'USD';
  preferredCurrency: string;
  isLive: boolean;
  source: string;
  updatedAt: string;
  liveRates: Record<string, string> | null;
  persistedRates: SimpleRateRow[];
}

function formatUpdatedShort(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function CurrencyRateBar({
  workspace,
  onRefreshWorkspace,
  onOpenSettings,
  onNotify,
}: CurrencyRateBarProps) {
  const [open, setOpen] = useState(false);
  const [usdData, setUsdData] = useState<UsdRatesResponse | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [savingRate, setSavingRate] = useState(false);
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [usdAmount, setUsdAmount] = useState('100');
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchRates = useCallback(async (forceRefresh = false) => {
    setRefreshing(true);
    try {
      const res = await authFetch(
        forceRefresh ? '/api/exchange-rates/usd?refresh=1' : '/api/exchange-rates/usd',
      );
      if (!res.ok) return;
      const data = (await res.json()) as UsdRatesResponse;
      setUsdData(data);
    } catch {
      // Keep workspace PostgreSQL fallback rates silently
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setSelectedTarget(null);
  }, [workspace.user.preferredCurrency]);

  useEffect(() => {
    fetchRates(false);
  }, [fetchRates, workspace.user.preferredCurrency, workspace.exchangeRates.length]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const targetCode = getDefaultUsdTarget(workspace.user.preferredCurrency, selectedTarget);
  const persistedList: SimpleRateRow[] = usdData?.persistedRates ?? workspace.exchangeRates;
  const resolved = resolveUsdDisplayFromSources(
    targetCode,
    workspace.user.id,
    persistedList,
    usdData?.liveRates ?? null,
    usdData?.updatedAt ?? null,
    usdData?.source,
  );

  const selectableCurrencies = workspace.currencies.filter((c) => c.code !== 'USD');

  const safeUsdInput = /^\d+(\.\d{1,4})?$/.test(usdAmount.trim()) && Number(usdAmount) >= 0;
  const convertedPreview =
    resolved && safeUsdInput && usdAmount.trim() !== ''
      ? convertCurrency(usdAmount.trim(), resolved.rate)
      : null;

  const canSaveLiveRate = Boolean(
    resolved?.liveMarketRate &&
      (!resolved.isManual || resolved.rate !== resolved.liveMarketRate),
  );

  const handleApplyLiveRate = async () => {
    if (!resolved?.liveMarketRate) return;
    setSavingRate(true);
    try {
      const res = await authFetch('/api/exchange-rates', {
        method: 'POST',
        body: JSON.stringify({
          baseCurrency: 'USD',
          targetCurrency: targetCode,
          rate: resolved.liveMarketRate,
          source: usdData?.source || 'Live FX (open.er-api.com)',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save exchange rate.');
      await Promise.all([onRefreshWorkspace(), fetchRates(false)]);
      onNotify(`Saved USD → ${targetCode} rate to your account.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save rate.', 'error');
    } finally {
      setSavingRate(false);
    }
  };

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={`USD to ${targetCode} exchange rate`}
        className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--cl-usd-rate-bg)] border border-[#42C99A]/45 text-xs hover:border-[#42C99A] transition-colors whitespace-nowrap cursor-pointer"
      >
        <ArrowLeftRight className="w-3.5 h-3.5 text-[#42C99A] shrink-0" />
        <span className="text-cl-muted hidden sm:inline">1 USD =</span>
        <span className="text-cl-muted sm:hidden">USD</span>
        <span className="font-mono-num font-semibold text-[var(--cl-usd-rate-text)]">
          {resolved ? formatExchangeRateDisplay(resolved.rate) : '—'} {targetCode}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="USD currency exchange rate"
          className="absolute left-0 mt-2 w-[310px] sm:w-[340px] max-w-[calc(100vw-2rem)] cl-glass-elevated rounded-2xl p-4 shadow-2xl z-50 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-cl-text">USD Exchange Rate</p>
              <p className="text-xs text-cl-muted">
                Default base USD → {targetCode}
              </p>
            </div>
            <button
              type="button"
              onClick={() => fetchRates(true)}
              disabled={refreshing}
              aria-label="Refresh exchange rate"
              className="p-2 rounded-lg text-cl-muted hover:text-cl-text hover:bg-cl-border/50 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="rounded-xl bg-[var(--cl-usd-rate-bg)] border border-[#42C99A]/35 p-3 space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs text-cl-muted">1 USD</span>
              <span className="font-mono-num text-lg font-bold text-[var(--cl-usd-rate-text)]">
                {resolved ? `${formatExchangeRateDisplay(resolved.rate)} ${targetCode}` : 'Unavailable'}
              </span>
            </div>
            {resolved && (
              <div className="flex items-baseline justify-between gap-2 text-xs text-cl-muted">
                <span>Inverse</span>
                <span className="font-mono-num">
                  1 {targetCode} = {formatExchangeRateDisplay(resolved.inverseRate)} USD
                </span>
              </div>
            )}
            {resolved?.isManual && resolved.liveMarketRate && (
              <div className="pt-1.5 mt-1.5 border-t border-cl-border/70 flex items-baseline justify-between gap-2 text-xs text-cl-muted">
                <span>Live market reference</span>
                <span className="font-mono-num text-cl-gold">
                  {formatExchangeRateDisplay(resolved.liveMarketRate)} {targetCode}
                </span>
              </div>
            )}
          </div>

          {resolved && (
            <p className="text-xs text-cl-muted">
              {resolved.isManual
                ? 'Custom rate'
                : resolved.isLive
                  ? 'Live FX rate'
                  : 'Reference rate'}{' '}
              · {formatUpdatedShort(resolved.updatedAt)}
            </p>
          )}

          {/* Switch target currency & quick USD converter */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="rate-bar-target" className="block text-xs text-cl-muted mb-1">
                Target currency
              </label>
              <select
                id="rate-bar-target"
                value={targetCode}
                onChange={(e) => setSelectedTarget(e.target.value)}
                className="cl-input w-full px-2.5 py-2 text-xs"
              >
                {selectableCurrencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} · {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="rate-bar-amount" className="block text-xs text-cl-muted mb-1">
                Quick check (USD)
              </label>
              <input
                id="rate-bar-amount"
                type="number"
                min="0"
                step="0.01"
                value={usdAmount}
                onChange={(e) => setUsdAmount(e.target.value)}
                className="cl-input w-full px-2.5 py-2 text-xs font-mono-num"
              />
            </div>
          </div>

          {convertedPreview && (
            <div className="flex items-center justify-between text-xs px-1">
              <span className="text-cl-muted">
                ${Number(usdAmount).toLocaleString('en-US', { maximumFractionDigits: 2 })} USD equals
              </span>
              <span className="font-mono-num font-semibold text-cl-success">
                {formatMoneyDisplay(convertedPreview, targetCode, getCurrencyDecimals(targetCode))}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-cl-border">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenSettings();
              }}
              className="text-xs text-cl-muted hover:text-cl-text inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              Manage rates
            </button>

            {canSaveLiveRate && (
              <button
                type="button"
                disabled={savingRate}
                onClick={handleApplyLiveRate}
                className="cl-btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                {savingRate ? 'Saving…' : 'Use live rate'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
