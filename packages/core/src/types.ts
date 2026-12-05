export type ThemeMode = 'system' | 'light' | 'dark' | 'sepia';
export type ResolvedTheme = 'light' | 'dark' | 'sepia';
export type LineHeightPreset = 'compact' | 'comfortable' | 'relaxed';

export interface HszSettings {
  /** Font scale percentage: 100 - 150 */
  fontScale: number;
  /** Reading line-height preset */
  lineHeight: LineHeightPreset;
  /** Theme preference */
  theme: ThemeMode;
  /** Hide live stream entries (/livelist) */
  hideLive: boolean;
  /** Hide short video entries (/red_video) */
  hideShortVideo: boolean;
  /** Hide notification red-dot badges */
  hideRedDots: boolean;
  /** Hide "猜你想搜" search suggestions */
  hideSearchSuggestions: boolean;
}

export interface HszNativeBridge {
  saveImage?: (url: string) => void;
  onThemeChanged?: (theme: ResolvedTheme) => void;
  setPullRefreshEnabled?: (enabled: boolean) => void;
  showToast?: (message: string) => void;
  reloadPage?: () => void;
  getAppVersion?: () => string;
  notifyCoreReady?: (version: string) => void;
  checkForUpdates?: (manual: boolean) => void;
  getUpdateInfo?: () => string;
  setUpdateMirror?: (prefix: string) => void;
  resetOtaCore?: () => void;
}

declare global {
  interface Window {
    HszBridge?: HszNativeBridge;
    __HSZ_INITIALIZED__?: boolean;
    __HSZ_RUNTIME__?: {
      ensureDomMounted: () => void;
    };
    __HSZ_HANDLE_BACK__?: () => boolean;
    __HSZ_CAN_PULL_REFRESH__?: () => boolean;
    __HSZ_OPEN_SETTINGS__?: () => void;
  }
}

export const LINE_HEIGHT_VALUES: Record<LineHeightPreset, number> = {
  compact: 1.48,
  comfortable: 1.68,
  relaxed: 1.88,
};

export const DEFAULT_SETTINGS: Readonly<HszSettings> = Object.freeze({
  fontScale: 120,
  lineHeight: 'comfortable',
  theme: 'system',
  hideLive: true,
  hideShortVideo: false,
  hideRedDots: false,
  hideSearchSuggestions: false,
});
