/** Prüft alle Klangdateien: Übersteuern, harte Sprünge, Ein- und Ausklang, Gleichanteil, Schleifennaht. */
const fs = require('fs'), path = require('path'), D = path.join(__dirname, '../public/toene'); let bad = 0;
for (const f of fs.readdirSync(D).filter((n) => n.endsWith('.wav')).sort()) {
  const b = fs.readFileSync(path.join(D, f)), rate = b.readUInt32LE(24), n = (b.length - 44) / 2, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = b.readInt16LE(44 + i * 2) / 32768;
  let clip = 0, pk = 0, dc = 0, jump = 0; for (let i = 0; i < n; i++) { const a = Math.abs(x[i]); pk = Math.max(pk, a); if (a > 0.985) clip++; dc += x[i]; if (i) jump = Math.max(jump, Math.abs(x[i] - x[i - 1])); }
  const loop = f.startsWith('giessen'), err = []; if (clip) err.push(`${clip} übersteuerte Werte`); if (Math.abs(dc / n) > 0.004) err.push('Gleichanteil');
  if (loop) {
    // Die Naht darf nicht auffälliger sein als das Innere der Aufnahme
    const seam = Math.abs(x[0] - x[n - 1]); if (seam > jump) err.push('Sprung an der Naht');
    const w = Math.round(rate * 0.1), e = []; for (let i = 0; i + w <= n; i += w) { let q = 0; for (let k = 0; k < w; k++) q += x[i + k] ** 2; e.push(10 * Math.log10(q / w)); }
    const steps = e.map((v, i) => Math.abs(v - e[(i + 1) % e.length])), at = steps[steps.length - 1], inner = Math.max(...steps.slice(0, -1)); if (at > inner) err.push(`Lautstärkesprung an der Naht ${at.toFixed(1)} dB`);
    console.log(`${f}: Naht ${seam.toFixed(4)} (größter Sprung innen ${jump.toFixed(4)}), Pegelstufe an der Naht ${at.toFixed(1)} dB (innen bis ${inner.toFixed(1)} dB)`);
  } else { const m = Math.round(rate * 0.002); let tail = 0; for (let i = n - m; i < n; i++) tail = Math.max(tail, Math.abs(x[i])); if (Math.abs(x[0]) > 0.02) err.push('harter Anfang'); if (tail > 0.01) err.push('hartes Ende'); }
  if (err.length) { bad++; console.log(`FEHLER ${f}: ${err.join(', ')}`); }
}
console.log(bad ? `${bad} Dateien mit Fehlern` : 'Alle Klangdateien sind sauber.'); process.exit(bad ? 1 : 0);
