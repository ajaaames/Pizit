export interface Preset {
  id: string;
  title: string;
  group: string;
  url: string;
  /** Shown in the credits list. */
  credit: string;
}

const base = import.meta.env.BASE_URL;

export const PRESETS: Preset[] = [
  { id: "sunset-hills", title: "Sunset hills", group: "Illustrated", url: `${base}presets/sunset-hills.svg`, credit: "Pizit original" },
  { id: "night-village", title: "Night village", group: "Illustrated", url: `${base}presets/night-village.svg`, credit: "Pizit original" },
  { id: "patchwork", title: "Patchwork quilt", group: "Illustrated", url: `${base}presets/patchwork.svg`, credit: "Pizit original" },
  { id: "balloon-festival", title: "Balloon festival", group: "Illustrated", url: `${base}presets/balloon-festival.svg`, credit: "Pizit original" },
];

export const PRESET_GROUPS = [...new Set(PRESETS.map((p) => p.group))];
