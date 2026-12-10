/** Spør før en ny enhet med samme navn overtar plassen til en som allerede er med. */
export function askOvertake(navn, at) {
  const min = at ? Math.max(0, Math.round((Date.now() - at) / 60000)) : null;
  const nylig = min !== null && min < 15;
  return Promise.resolve(typeof confirm !== 'function' ? true : confirm(`«${navn}» er allerede med i rommet${min !== null ? ` (logget inn for ${min} min siden)` : ''}.${nylig ? ' Den andre enheten er sannsynligvis i bruk nå.' : ''}\n\nOverta plassen? Den andre enheten mister den.`));
}
