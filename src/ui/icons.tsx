import type { ReactNode } from "react";

// Small hand-drawn style icons for the game controls PlopUI does not ship.
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const PauseIcon = () => (
  <Icon>
    <path d="M8.5 5.5v13M15.5 5.5v13" />
  </Icon>
);

export const PlayIcon = () => (
  <Icon>
    <path d="M7.5 5.2l11 6.8-11 6.8z" />
  </Icon>
);

export const EyeIcon = () => (
  <Icon>
    <path d="M2.5 12.2C5 7.6 8.3 5.5 12 5.5s7 2.1 9.5 6.7c-2.5 4.4-5.8 6.3-9.5 6.3s-7-1.9-9.5-6.3z" />
    <circle cx="12" cy="12" r="3" />
  </Icon>
);

export const FitIcon = () => (
  <Icon>
    <path d="M4 9V5.2C4 4.5 4.5 4 5.2 4H9M15 4h3.8c.7 0 1.2.5 1.2 1.2V9M20 15v3.8c0 .7-.5 1.2-1.2 1.2H15M9 20H5.2c-.7 0-1.2-.5-1.2-1.2V15" />
  </Icon>
);

export const RestartIcon = () => (
  <Icon>
    <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5" />
    <path d="M4.2 4.5v4h4" />
  </Icon>
);

export const HomeIcon = () => (
  <Icon>
    <path d="M4 11.2L12 4.5l8 6.7" />
    <path d="M6.5 9.5v9.5h11V9.5" />
  </Icon>
);

export const BackIcon = () => (
  <Icon>
    <path d="M14.5 5.5L8 12l6.5 6.5" />
  </Icon>
);

export const SoundOffIcon = () => (
  <Icon>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    <path d="M16 9.5l5 5M21 9.5l-5 5" />
  </Icon>
);

export const SoundOnIcon = () => (
  <Icon>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
  </Icon>
);

export const UploadIcon = () => (
  <Icon>
    <path d="M12 15.5V4.5M7.5 8.8L12 4.5l4.5 4.3" />
    <path d="M4.5 14.5v3.8c0 .7.5 1.2 1.2 1.2h12.6c.7 0 1.2-.5 1.2-1.2v-3.8" />
  </Icon>
);

export const PuzzleIcon = () => (
  <Icon>
    <path d="M5 5h4.2a2.3 2.3 0 1 1 4.6 0H18v4.2a2.3 2.3 0 1 1 0 4.6V19h-4.2a2.3 2.3 0 1 0-4.6 0H5v-4.2a2.3 2.3 0 1 0 0-4.6z" />
  </Icon>
);

export const HelpIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9.5" />
    <path d="M9.4 9.4a2.7 2.7 0 1 1 3.9 2.4c-.9.5-1.3 1-1.3 2" />
    <path d="M12 17.4v.1" />
  </Icon>
);
