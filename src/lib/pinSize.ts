export function pinSize(zoom: number, dense: boolean): number {
  if (zoom < 13) return dense ? 11 : 13;
  if (zoom < 14.5) return dense ? 15 : 20;
  if (zoom < 16.5) return dense ? 22 : 27;
  return 34;
}
