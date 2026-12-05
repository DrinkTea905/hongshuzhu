import {
  DEFAULT_SETTINGS,
  type HszSettings,
  type LineHeightPreset,
  type ResolvedTheme,
  type ThemeMode,
} from './types';

export const STORAGE_KEY = 'hsz_settings_v1';

const VALID_THEMES = new Set<ThemeMode>(['system', 'light', 'dark', 'sepia']);
const VALID_LINE_HEIGHTS = new Set<LineHeightPreset>(['compact', 'comfortable', 'relaxed']);

export function clampFontScale(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) {
    return DEFAULT_SETTINGS.fontScale;
  }
  const rounded = Math.round(num / 5) * 5;
  return Math.min(150, Math.max(100, rounded));
}

export function sanitizeSettings(raw: Partial<Record<keyof HszSettings, unknown>> | null | undefined): HszSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }

  const theme = VALID_THEMES.has(raw.theme as ThemeMode)
    ? (raw.theme as ThemeMode)
    : DEFAULT_SETTINGS.theme;

  const lineHeight = VALID_LINE_HEIGHTS.has(raw.lineHeight as LineHeightPreset)
    ? (raw.lineHeight as LineHeightPreset)
    : DEFAULT_SETTINGS.lineHeight;

  return {
    fontScale: clampFontScale(raw.fontScale),
    lineHeight,
    theme,
    hideLive: typeof raw.hideLive === 'boolean' ? raw.hideLive : DEFAULT_SETTINGS.hideLive,
    hideShortVideo:
      typeof raw.hideShortVideo === 'boolean' ? raw.hideShortVideo : DEFAULT_SETTINGS.hideShortVideo,
    hideRedDots:
      typeof raw.hideRedDots === 'boolean' ? raw.hideRedDots : DEFAULT_SETTINGS.hideRedDots,
    hideSearchSuggestions:
      typeof raw.hideSearchSuggestions === 'boolean'
        ? raw.hideSearchSuggestions
        : DEFAULT_SETTINGS.hideSearchSuggestions,
  };
}

export function loadSettings(): HszSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_SETTINGS };
    }
    const parsed = JSON.parse(raw) as Partial<Record<keyof HszSettings, unknown>>;
    return sanitizeSettings(parsed);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: HszSettings): HszSettings {
  const clean = sanitizeSettings(settings);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota or private-mode restrictions gracefully.
  }
  return clean;
}

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  if (mode !== 'system') {
    return mode;
  }
  try {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Fall through to light
  }
  return 'light';
}
