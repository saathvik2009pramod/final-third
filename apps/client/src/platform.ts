// Portal SDKs must be supplied by an approved integration; no scripts, ads or payments load by default.
export interface Platform {
  initialise(): Promise<void>;
  gameplayStarted(): void;
  gameplayStopped(): void;
  requestInterstitial(): Promise<boolean>;
  requestRewarded(): Promise<boolean>;
  isAvailable(): boolean;
  invite(code: string, fallback: string): string;
  inviteCode(): string | null;
}
class Standalone implements Platform {
  async initialise() {}
  gameplayStarted() {}
  gameplayStopped() {}
  async requestInterstitial() {
    return false;
  }
  async requestRewarded() {
    return false;
  }
  isAvailable() {
    return false;
  }
  invite(_code: string, fallback: string) {
    return fallback;
  }
  inviteCode() {
    return null as string | null;
  }
}
type Crazy = {
  init: () => Promise<void>;
  game: {
    loadingStart?: () => void;
    loadingStop?: () => void;
    gameplayStart: () => void;
    gameplayStop: () => void;
    inviteLink: (params: Record<string, string>) => string;
    getInviteParam: (key: string) => string | null;
  };
};
type Poki = {
  init: () => Promise<void>;
  gameLoadingFinished: () => void;
  gameplayStart: () => void;
  gameplayStop: () => void;
};
const portalWindow = window as Window & {
  CrazyGames?: { SDK: Crazy };
  PokiSDK?: Poki;
};
export class CrazyGamesAdapter extends Standalone {
  private sdk: Crazy | null = null;
  override async initialise() {
    try {
      const sdk = portalWindow.CrazyGames?.SDK;
      if (!sdk) return;
      await sdk.init();
      this.sdk = sdk;
      sdk.game.loadingStart?.();
      sdk.game.loadingStop?.();
    } catch {
      this.sdk = null;
    }
  }
  override gameplayStarted() {
    try {
      this.sdk?.game.gameplayStart();
    } catch {
      /* optional */
    }
  }
  override gameplayStopped() {
    try {
      this.sdk?.game.gameplayStop();
    } catch {
      /* optional */
    }
  }
  override isAvailable() {
    return !!this.sdk;
  }
  override invite(code: string, fallback: string) {
    try {
      return this.sdk?.game.inviteLink({ room: code }) || fallback;
    } catch {
      return fallback;
    }
  }
  override inviteCode() {
    try {
      return this.sdk?.game.getInviteParam("room") || null;
    } catch {
      return null;
    }
  }
}
export class PokiAdapter extends Standalone {
  private sdk: Poki | null = null;
  override async initialise() {
    try {
      const sdk = portalWindow.PokiSDK;
      if (!sdk) return;
      await sdk.init();
      this.sdk = sdk;
      sdk.gameLoadingFinished();
    } catch {
      this.sdk = null;
    }
  }
  override gameplayStarted() {
    try {
      this.sdk?.gameplayStart();
    } catch {
      /* optional */
    }
  }
  override gameplayStopped() {
    try {
      this.sdk?.gameplayStop();
    } catch {
      /* optional */
    }
  }
  override isAvailable() {
    return !!this.sdk;
  }
}
export const platform: Platform =
  import.meta.env.VITE_PLATFORM === "crazygames"
    ? new CrazyGamesAdapter()
    : import.meta.env.VITE_PLATFORM === "poki"
      ? new PokiAdapter()
      : new Standalone();
export const telemetry: { event: string; at: number }[] = [];
export function track(event: string) {
  telemetry.push({ event, at: performance.now() });
  if (telemetry.length > 200) telemetry.shift();
}
