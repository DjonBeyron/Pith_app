/** «1 фраза», «3 фразы», «11 фраз» */
export function phrasesLabel(n) {
  const d = n % 10, t = n % 100
  return `${n} ${d === 1 && t !== 11 ? 'фраза' : d >= 2 && d <= 4 && (t < 12 || t > 14) ? 'фразы' : 'фраз'}`
}
