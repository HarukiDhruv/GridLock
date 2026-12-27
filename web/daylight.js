const latitude = 26.161;
const longitude = 91.774;
const istMinutes = 330;
const radians = Math.PI / 180;
const dayMs = 86_400_000;

// NOAA's fractional-year approximation, evaluated at local noon.
// https://gml.noaa.gov/grad/solcalc/solareqns.PDF
export function cityDaylight(date) {
  const local = new Date(date.getTime() + istMinutes * 60_000);
  const year = local.getUTCFullYear();
  const yearStart = Date.UTC(year, 0, 1);
  const daysInYear = (Date.UTC(year + 1, 0, 1) - yearStart) / dayMs;
  const day = Math.floor((local.getTime() - yearStart) / dayMs);
  const angle = 2 * Math.PI * day / daysInYear;
  const {cos, sin} = Math;
  const equation = 229.18 * (0.000075 + 0.001868*cos(angle) - 0.032077*sin(angle)
    - 0.014615*cos(2*angle) - 0.040849*sin(2*angle));
  const declination = 0.006918 - 0.399912*cos(angle) + 0.070257*sin(angle)
    - 0.006758*cos(2*angle) + 0.000907*sin(2*angle) - 0.002697*cos(3*angle) + 0.00148*sin(3*angle);
  const noon = 720 + istMinutes - 4*longitude - equation;
  function minutesFromNoon(elevation) {
    const cosine = (sin(elevation*radians) - sin(latitude*radians)*sin(declination))
      / (cos(latitude*radians)*cos(declination));
    return 4 * Math.acos(cosine) / radians;
  }
  const horizon = minutesFromNoon(-0.833);
  const sunrise = noon - horizon, sunset = noon + horizon;
  const minute = local.getUTCHours()*60 + local.getUTCMinutes() + local.getUTCSeconds()/60;
  const morning = minute < noon;
  const fromHorizon = morning ? minute - sunrise : sunset - minute;
  const twilight = minutesFromNoon(-6) - horizon;
  const daylight = Math.max(0, Math.min(1, (fromHorizon + twilight) / (2*twilight)));
  const phase = daylight === 0 ? "Night" : daylight === 1 ? "Day" : morning ? "Dawn" : "Dusk";
  return {daylight, phase};
}

// Night, twilight, and day colors. A distinct twilight stop keeps dusk cool.
const colors = {
  land: ["161920","42444f","e3ded2"], parks: ["20302b","455854","afc6a3"],
  landuse: ["21242a","50515b","d5cfbf"], water: ["112b3d","305266","8db9cc"],
  streams: ["204358","466979","74a6bb"], blocks: ["30333c","57565f","eee8db"],
  outlines: ["292b33","494850","c5bcad"], streets: ["464950","73707a","b5ad9e"],
  arterials: ["65636a","93858a","a2947e"], routes: ["ff893a","ff9444","bc460a"],
  selected: ["ffd28a","ffca80","893407"], labels: ["d5d1cd","f2eae4","39372f"],
  halo: ["0d1015","252831","f4efe4"], riverLabel: ["92bacf","b6d8e8","315e70"]
};

export function mapPalette(daylight) {
  const stop = daylight < 0.5 ? 0 : 1;
  const fraction = daylight*2 - stop;
  const result = {};
  for (const [name, stops] of Object.entries(colors)) {
    const channels = [0,2,4].map(offset => {
      const a = parseInt(stops[stop].slice(offset,offset+2),16);
      const b = parseInt(stops[stop+1].slice(offset,offset+2),16);
      return Math.round(a + fraction*(b-a));
    });
    result[name] = "rgb(" + channels.join(",") + ")";
  }
  return result;
}
