/**
 * 3.9.1 (the owner: a percentage on screen is never rounded up). Cuts a value at its last shown digit, toward zero, so
 * neither a share nor a change is overstated. The tiny nudge keeps a float like 28.999999999999996 (0.29 × 100) at 29.
 */
export function truncPct(value: number): number {
  return Math.trunc(value + (value >= 0 ? 1e-9 : -1e-9));
}
