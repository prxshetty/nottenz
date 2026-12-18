/** Theme-aware identity colour per ranked slot (see --player-* tokens in
 *  globals.css: pastels on dark, deepened equivalents on light). Deliberately
 *  avoids the mint/coral used for win/loss status. */
export function playerColor(i: number): string {
  return `var(--player-${(i % 5) + 1})`;
}
