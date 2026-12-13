// Smart glasses bridge.
//
// Meta's Wearables Device Access Toolkit ships native iOS (Swift) and Android
// (Kotlin) SDKs that stream camera frames from the glasses to a phone app.
// Expo can't load them directly, so the plan is a local Expo native module
// (modules/glasses, created with `npx create-expo-module --local`) that
// implements this interface on each platform. Until then the app uses the
// mock below, which reports glasses as unavailable.
//
// Publishing glasses features is currently limited to Meta's select partners,
// so build and test this on your own pair first.

export interface GlassesFrame {
  /** File URI of a JPEG frame from the glasses camera. */
  uri: string;
  width: number;
  height: number;
}

export interface GlassesBridge {
  isAvailable(): Promise<boolean>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  /** Called for each frame worth scanning (the native side throttles to ~1 fps). */
  onFrame(listener: (frame: GlassesFrame) => void): () => void;
  /** Speaks through the glasses' speakers. */
  speak(text: string): Promise<void>;
  /** Shows a one-line card on display glasses; ignored on glasses without a display. */
  showOnLens(lines: string[]): Promise<void>;
}

class UnavailableGlasses implements GlassesBridge {
  async isAvailable() {
    return false;
  }
  async connect() {
    throw new Error('Glasses support needs the native module. See src/glasses/index.ts.');
  }
  async disconnect() {}
  onFrame() {
    return () => {};
  }
  async speak() {}
  async showOnLens() {}
}

export const glasses: GlassesBridge = new UnavailableGlasses();

/** What the glasses say after a scan, e.g. "Emberwing ex. One forty-two fifty. Big hit." */
export function spokenResult(name: string, price: number | null, tierLabel: string): string {
  if (price == null) return `${name}. No price yet.`;
  const dollars = Math.floor(price);
  const cents = Math.round((price - dollars) * 100);
  const amount = cents ? `${dollars} dollars ${cents}` : `${dollars} dollars`;
  return `${name}. ${amount}. ${tierLabel}.`;
}
