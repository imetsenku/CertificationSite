import { dark } from "@clerk/themes";

const ink = "#f7f8f8";
const inkMuted = "#d0d6e0";
const inkSubtle = "#8a8f98";
const surface = "#0f1011";
const surface2 = "#141516";

export const clerkAppearance = {
  baseTheme: dark,
  variables: {
    colorPrimary: "#5e6ad2",
    colorBackground: surface,
    colorInputBackground: surface2,
    colorInputText: ink,
    colorInputForeground: ink,
    colorText: ink,
    colorTextSecondary: inkMuted,
    colorTextOnPrimaryBackground: "#ffffff",
    colorNeutral: ink,
    borderRadius: "8px",
    fontFamily: 'Inter, "SF Pro Display", -apple-system, system-ui, sans-serif',
  },
  elements: {
    card: {
      backgroundColor: surface,
      boxShadow: "none",
      border: "1px solid #23252a",
    },
    headerTitle: { color: ink },
    headerSubtitle: { color: inkMuted },
    formFieldLabel: { color: inkMuted },
    formFieldInput: {
      color: ink,
      backgroundColor: surface2,
      "&::placeholder": {
        color: inkSubtle,
        opacity: 1,
      },
    },
    identityPreviewText: { color: ink },
    identityPreviewEditButton: { color: inkMuted },
    dividerText: { color: inkSubtle },
    footer: { backgroundColor: surface },
    footerActionText: { color: inkSubtle },
    footerActionLink: { color: "#828fff" },
    socialButtonsBlockButton: { color: ink },
    socialButtonsBlockButtonText: { color: ink },
  },
};
