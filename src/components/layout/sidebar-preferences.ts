export const sidebarWidthCookie = "lensistry_sidebar_width";
export const sidebarWidthMin = 224;
export const sidebarWidthMax = 360;

export function clampSidebarWidth(value: number) {
  return Math.min(sidebarWidthMax, Math.max(sidebarWidthMin, Math.round(value)));
}

export function readSidebarWidth(value?: string) {
  const width = Number.parseInt(value ?? "", 10);
  return Number.isFinite(width) ? clampSidebarWidth(width) : 288;
}
