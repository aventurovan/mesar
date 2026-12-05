/* MeSAR — Garmin inReach (MapShare KML) bez zależności od Workera (testy: server/test/inreach.test.mjs) */
/* ostatni punkt z kanału KML Garmin MapShare (inReach): <Placemark> z <TimeStamp><when> i <Point><coordinates>lon,lat,alt */
export function parseInreachKml(x) {
  let best = null;
  for (const m of x.matchAll(/<Placemark>([\s\S]*?)<\/Placemark>/g)) {
    const b = m[1], c = /<Point>[\s\S]*?<coordinates>\s*([-\d.]+),([-\d.]+)(?:,([-\d.]+))?/.exec(b), w = /<when>([^<]+)<\/when>/.exec(b);
    if (!c) continue;
    const at = w ? Date.parse(w[1]) : 0, v = /<Data name="Velocity">\s*<value>([\d.]+)/.exec(b);
    if (!best || at > best.at) best = { lat: +c[2], lon: +c[1], alt: c[3] != null ? +c[3] : null, at: at || Date.now(), spd: v ? +v[1] / 3.6 : null };
  }
  return best && Math.abs(best.lat) <= 90 && Math.abs(best.lon) <= 180 ? best : null;
}
