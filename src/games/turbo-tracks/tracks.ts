/** Turbo Tracks — the circuits. Each is a closed curve through control points (world pixels); the
 *  road is `width` wide. Themes decide the ground, the scenery and how grippy things are. */
export type Theme = 'park' | 'city' | 'desert' | 'snow' | 'night' | 'gp';
export interface TrackDef { name: string; place: string; theme: Theme; width: number; pts: [number, number][]; laps: number }

const S = 1.35; // all circuits were sketched on a smaller grid
const sc = (pts: [number, number][]) => pts.map(([x, y]) => [x * S, y * S] as [number, number]);

export const TRACKS: TrackDef[] = [
  { name: 'Riverside Park', place: 'A gentle loop by the river with one tricky chicane.', theme: 'park', width: 132, laps: 3,
    pts: sc([[300, 300], [1200, 250], [1900, 350], [2100, 700], [1900, 1050], [1500, 1100], [1300, 900], [1100, 1100], [600, 1200], [300, 1000], [200, 650]]) },
  { name: 'Downtown Loop', place: 'Square corners between the tower blocks.', theme: 'city', width: 124, laps: 3,
    pts: sc([[300, 300], [1400, 300], [1500, 400], [1500, 700], [1600, 800], [2000, 800], [2100, 900], [2100, 1300], [2000, 1400], [400, 1400], [300, 1300]]) },
  { name: 'Desert Canyon', place: 'Fast sweeping bends — the sand off the road is slow.', theme: 'desert', width: 134, laps: 3,
    pts: sc([[300, 800], [600, 300], [1100, 250], [1400, 600], [1800, 300], [2300, 500], [2200, 1100], [1700, 1300], [1300, 1000], [900, 1350], [400, 1250]]) },
  { name: 'Snowy Pass', place: 'Mountain roads with icy patches. Brake early.', theme: 'snow', width: 128, laps: 3,
    pts: sc([[300, 400], [900, 300], [1300, 500], [1700, 300], [2200, 450], [2250, 900], [1900, 1200], [1400, 1000], [1000, 1300], [500, 1200], [250, 800]]) },
  { name: 'Harbour Nights', place: 'A street race round the docks, lit by street lamps.', theme: 'night', width: 126, laps: 3,
    pts: sc([[300, 300], [2000, 300], [2150, 450], [2000, 600], [800, 650], [700, 800], [800, 950], [2000, 1000], [2150, 1150], [2000, 1300], [300, 1300], [200, 800]]) },
  { name: 'Grand Prix', place: 'The full circuit: long straights and a hairpin.', theme: 'gp', width: 138, laps: 3,
    pts: sc([[300, 1200], [300, 500], [500, 250], [900, 300], [1100, 600], [1400, 650], [1650, 350], [2100, 300], [2350, 600], [2200, 900], [1700, 950], [1600, 1150], [2000, 1300], [2150, 1500], [1800, 1600], [900, 1550], [600, 1400]]) },
];
