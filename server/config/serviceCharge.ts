import type { DatabaseSync } from 'node:sqlite';

export interface ServiceChargeSettings {
  enabled: boolean;
  percent: number;
  capRupees: number;
  noticeText: string;
  noticeCustom: boolean;
}

export const DEFAULT_SERVICE_CHARGE_PERCENT = 20;
export const DEFAULT_SERVICE_CHARGE_CAP_RUPEES = 60;

export function formatDefaultServiceChargeNotice(percent: number, capRupees: number): string {
  const cleanPct = Number.isFinite(percent) ? Number(percent.toFixed(2)) : DEFAULT_SERVICE_CHARGE_PERCENT;
  const cleanCap = Number.isFinite(capRupees) ? Number(capRupees.toFixed(2)) : DEFAULT_SERVICE_CHARGE_CAP_RUPEES;
  return `A ${cleanPct}% service fee applies to all orders, capped at a maximum of ₹${cleanCap}.`;
}

export const DEFAULT_SERVICE_CHARGE_NOTICE = formatDefaultServiceChargeNotice(
  DEFAULT_SERVICE_CHARGE_PERCENT,
  DEFAULT_SERVICE_CHARGE_CAP_RUPEES
);

/**
 * Exact half-up integer paise calculation:
 * charge = min(percent% of amountPaise, capRupees in paise)
 * Returns 0 when disabled, amount <= 0, or percent <= 0.
 */
export function calculateServiceChargePaise(
  amountPaise: number,
  settings: Pick<ServiceChargeSettings, 'enabled' | 'percent' | 'capRupees'>
): number {
  if (!settings.enabled) return 0;
  const safeAmount = Math.max(0, Math.floor(Number(amountPaise) || 0));
  if (safeAmount <= 0) return 0;

  const pct = Number(settings.percent);
  const capRs = Number(settings.capRupees);
  if (!Number.isFinite(pct) || pct <= 0) return 0;
  if (!Number.isFinite(capRs) || capRs <= 0) return 0;

  // Half-up rounding to nearest paise (handles fractional percentages cleanly)
  const rawPctPaise = Math.floor((safeAmount * pct) / 100 + 0.5 + 1e-9);
  const capPaise = Math.floor(capRs * 100 + 0.5 + 1e-9);
  return Math.min(rawPctPaise, capPaise);
}

/**
 * Convenience reader for service charge settings from SQLite `system_settings`.
 */
export function getServiceChargeSettings(db: DatabaseSync): ServiceChargeSettings {
  const rows = db
    .prepare(
      `SELECT setting_key, setting_value
       FROM system_settings
       WHERE setting_key IN (
         'service_charge_enabled',
         'service_charge_percent',
         'service_charge_cap_rupees',
         'service_charge_notice_text',
         'service_charge_notice_custom'
       )`
    )
    .all() as Array<{ setting_key: string; setting_value: string }>;

  const map = new Map<string, string>();
  for (const r of rows) {
    map.set(String(r.setting_key), String(r.setting_value));
  }

  const enabledRaw = (map.get('service_charge_enabled') ?? 'true').toLowerCase();
  const enabled = enabledRaw === 'true' || enabledRaw === '1' || enabledRaw === 'on';

  const parsedPct = Number(map.get('service_charge_percent') ?? DEFAULT_SERVICE_CHARGE_PERCENT);
  const percent = Number.isFinite(parsedPct) && parsedPct >= 0 && parsedPct <= 100 ? parsedPct : DEFAULT_SERVICE_CHARGE_PERCENT;

  const parsedCap = Number(map.get('service_charge_cap_rupees') ?? DEFAULT_SERVICE_CHARGE_CAP_RUPEES);
  const capRupees = Number.isFinite(parsedCap) && parsedCap >= 0 ? parsedCap : DEFAULT_SERVICE_CHARGE_CAP_RUPEES;

  const noticeCustomRaw = (map.get('service_charge_notice_custom') ?? 'false').toLowerCase();
  const noticeCustom = noticeCustomRaw === 'true' || noticeCustomRaw === '1';

  const storedNotice = (map.get('service_charge_notice_text') || '').trim();
  const noticeText = noticeCustom && storedNotice ? storedNotice : formatDefaultServiceChargeNotice(percent, capRupees);

  return {
    enabled,
    percent,
    capRupees,
    noticeText,
    noticeCustom,
  };
}
