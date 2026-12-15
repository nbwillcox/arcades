/* Board layouts. Tiles sit on a half-tile grid (x, y in half-tile units, a tile covers 2 x 2) and stack in layers (z).
   Every board is drawn by hand, one ASCII picture per part: '#' is a tile at column c, row r of that picture.
   A part is [z, rows, dx, dy]; dx, dy shift the whole picture by half tiles (1 = half a tile), which is how the half-offset layers,
   the turtle's head and tail and the single caps are placed. Boards are short and wide so the tiles come out big on a landscape screen. */
(function (G) {
  'use strict';
  const SIZES = [{ key: 'S', name: 'Small', nfaces: 12 }, { key: 'M', name: 'Medium', nfaces: 14 }, { key: 'L', name: 'Large', nfaces: 16 }, { key: 'XL', name: 'Extra large', nfaces: 18 }];
  const part = (z, rows, dx, dy) => { const t = []; rows.forEach((s, r) => { for (let c = 0; c < s.length; c++) if (s[c] === '#') t.push([2 * c + (dx || 0), 2 * r + (dy || 0), z]); }); return t; };
  const defs = [
    /* Small: 5 rows at most */
    { id: 'invader', name: 'Pixel Invader', hue: 4, size: 'S', parts: [   /* antennae, two eye holes, claws and feet; raised brow, nose and belly */
      [0, ['..#.....#..', '.#########.', '###.###.###', '###########', '#..##.##..#']],
      [1, ['', '...#####...', '.....#.....', '..#######..']]] },
    { id: 'saturn', name: 'Ringed Planet', hue: 2, size: 'S', parts: [    /* round planet, the ring is the long middle row; domed top */
      [0, ['....#####....', '...#######...', '#############', '...#######...', '....#####....']],
      [1, ['', '.....###.....', '...#######...', '.....###.....']],
      [2, ['', '', '.....##'], 1, 0]] },
    { id: 'ziggurat', name: 'Ziggurat', hue: 3, size: 'S', parts: [       /* three terraces: 8 x 4, 6 x 3, 3 x 2 */
      [0, ['########', '########', '########', '########']],
      [1, ['.######', '.######', '.######'], 0, 1],
      [2, ['', '..###', '..###'], 1, 0]] },
    /* Medium: 5 or 6 rows */
    { id: 'ring', name: 'Ring Station', hue: 3, size: 'M', parts: [       /* oval ring, three-tile hub floating in the hole; raised arcs and hub cap */
      [0, ['...#######...', '.###.....###.', '###.......###', '###.......###', '.###.....###.', '...#######...']],
      [0, ['', '', '.....###'], 0, 1],
      [1, ['...#######...', '', '.#.........#.', '.#.........#.', '', '...#######...']],
      [1, ['', '', '......#'], 0, 1]] },
    { id: 'galaxy', name: 'Galaxy Core', hue: 5, size: 'M', parts: [      /* slanted disc with two curling arms; half-offset core */
      [0, ['....####...#.', '...######..##', '.#########..#', '#..#########.', '##..######...', '.#...####....']],
      [1, ['', '....####', '....####', '....####'], 1, 1],
      [2, ['', '', '......#', '......#']]] },
    { id: 'comet', name: 'Comet Tail', hue: 1, size: 'M', parts: [        /* round head on the right, three tail streaks fanning out to the left */
      [0, ['####.....###.', '...####.#####', '.############', '...####.#####', '####.....###.']],
      [1, ['', '.........###.', '...#########.', '.........###.']],
      [2, ['', '..........#..', '.........###.', '..........#..']]] },
    { id: 'cross', name: 'Nova Cross', hue: 5, size: 'M', parts: [        /* cross with four diagonal rays; half-offset ridge along both arms */
      [0, ['.#...###...#.', '..#..###..#..', '#############', '#############', '..#..###..#..', '.#...###...#.']],
      [1, ['.....##', '.....##', '.##########', '.....##', '.....##'], 1, 1],
      [2, ['', '', '......#', '......#']]] },
    /* Large: 6 rows */
    { id: 'towers', name: 'Twin Towers', hue: 2, size: 'L', parts: [      /* two three-layer towers joined by a flat bridge */
      [0, ['###.......###', '###.......###', '#############', '#############', '###.......###', '###.......###']],
      [1, ['', '##........##', '##........##', '##........##', '##........##'], 1, 0],
      [2, ['', '', '.#.........#.', '.#.........#.']]] },
    { id: 'diamond', name: 'Crystal Diamond', hue: 1, size: 'L', parts: [ /* lozenge with a half-offset diamond on top and a two-tile peak */
      [0, ['.....###.....', '..#########..', '#############', '#############', '..#########..', '.....###.....']],
      [1, ['.....##', '....####', '..########', '....####', '.....##'], 1, 1],
      [2, ['', '', '......#', '......#']]] },
    { id: 'fighter', name: 'Starfighter', hue: 0, size: 'L', parts: [     /* swept wings, long hull, two-tile nose on the centre line; raised hull and canopy */
      [0, ['#####........', '.#######.....', '###########..', '###########..', '.#######.....', '#####........']],
      [0, ['', '', '...........##'], 0, 1],
      [1, ['', '..###........', '..#######....', '..#######....', '..###........']],
      [2, ['', '', '.....####'], 0, 1]] },
    /* Extra large */
    { id: 'hourglass', name: 'Hourglass Nebula', hue: 4, size: 'XL', parts: [ /* two bulbs meeting at a one-tile neck */
      [0, ['#############', '..#########..', '....#####....', '......#......', '....#####....', '..#########..', '#############']],
      [1, ['..#########..', '....#####....', '', '......#......', '', '....#####....', '..#########..']],
      [2, ['.....###.....', '', '', '', '', '', '.....###.....']]] },
    { id: 'turtle', name: 'Classic Turtle', hue: 0, size: 'XL', parts: [  /* body with four legs, head (left) and tail (right) on the half row, shell 6 x 4, 4 x 2 and one cap */
      [0, ['############', '..########..', '.##########.', '.##########.', '..########..', '############']],
      [0, ['', '', '#..........##'], 0, 1],
      [1, ['', '...######', '...######', '...######', '...######']],
      [2, ['', '', '....####', '....####']],
      [3, ['', '', '.....#'], 1, 1]] },
  ];
  const LS = defs.map((d) => {
    const tiles = [].concat(...d.parts.map((p) => part(p[0], p[1], p[2], p[3])));
    let mx = 0, my = 0, mz = 0; for (const t of tiles) { mx = Math.max(mx, t[0] + 2); my = Math.max(my, t[1] + 2); mz = Math.max(mz, t[2]); }
    return { id: d.id, name: d.name, hue: d.hue, tiles, n: tiles.length, w: mx, h: my, zmax: mz, size: d.size, nfaces: SIZES.find((s) => s.key === d.size).nfaces };
  });
  G.layouts = LS;
  G.sizes = SIZES;
  G.layoutById = (id) => LS.find((l) => l.id === id) || LS[0];
  if (typeof module !== 'undefined') module.exports = LS;
})((typeof window !== 'undefined' ? (window.SGS = window.SGS || {}) : (global.SGS = global.SGS || {})));
