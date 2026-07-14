import { create } from 'zustand';

export interface UIState {
  /**
   * D-04: whether the user has manually dismissed the "Verify your email" banner
   * this session. Not persisted — re-appears every fresh app load until the user
   * actually verifies (at which point authStore.verifiedFlag flips true and screens
   * hide the banner regardless).
   */
  verifyBannerDismissed: boolean;
}

export interface UIActions {
  dismissVerifyBanner: () => void;
  resetVerifyBanner: () => void;
}

/**
 * Ephemeral UI state. Not persisted across sessions — the verify banner (D-04)
 * should re-appear every fresh app load until the user actually verifies their email.
 * Consumers: Plan 06 VerifyEmailBanner component (dismiss on tap), Plan 06 root
 * layout (resetVerifyBanner on session change).
 */
export const useUIStore = create<UIState & UIActions>((set) => ({
  verifyBannerDismissed: false,
  dismissVerifyBanner: () => set({ verifyBannerDismissed: true }),
  resetVerifyBanner: () => set({ verifyBannerDismissed: false }),
}));
