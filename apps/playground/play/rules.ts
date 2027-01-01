/** How much health a hit takes away. */
export function damageOf(strength: number, armor: number): number {
  return strength - armor;
}
