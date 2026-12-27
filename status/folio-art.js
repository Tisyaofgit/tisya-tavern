const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const svg = (w, h, s, c = '') =>
  '<svg class="' +
  c +
  '" viewBox="0 0 ' +
  w +
  ' ' +
  h +
  '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
  s +
  '</svg>';
const I = 'currentColor',
  P = 'var(--paper)';
const svgGroup = (shape, prop = '', c = '') =>
  '<g class="' + c + '" ' + (prop ? 'transform="' + prop + '"' : '') + '>' + shape + '</g>';
const spot = (x, y, r, c = I, k = '') =>
  '<circle class="' + k + '" cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>';
const cut = (line, c = I, k = '') => '<path class="' + k + '" d="' + line + '" fill="' + c + '" fill-rule="evenodd"/>';
const thread = (d, w = 1, c = I, k = '', more = '') =>
  '<path class="' + k + '" d="' + d + '" stroke="' + c + '" stroke-width="' + w + '" fill="none" ' + more + '/>';
const turn = (x, y, z, v, s) => svgGroup(s, 'translate(' + x + ' ' + y + ') rotate(' + z + ') scale(' + v + ')');
const type = (x, y, s, sz, c = I, track = 0, align = 'start', cl = '') =>
  '<text x="' +
  x +
  '" y="' +
  y +
  '" fill="' +
  c +
  '" font-size="' +
  sz +
  '" letter-spacing="' +
  track +
  '" text-anchor="' +
  align +
  '" class="' +
  cl +
  '">' +
  s +
  '</text>';
const smallNum = (x, y, s, sz, c = I, align = 'start') => type(x, y, s, sz, c, 1, align, 'number');
function walker(c = I, w = 1) {
  return svgGroup(
    spot(1, -46, 4.4, c) +
      cut(
        'M-3-40 Q0-42 4-40 L7-28 11-23 10-21 4-27 3-21 5-12 12-3 16-1 15 0 9 0 1-9 -2-16 -4-10 -9-2 -7 0H-15L-9-14 -7-24 -12-18 -13-20 -7-32 Z',
        c
      ),
    'scale(' + w + ' 1)'
  );
}
function coverSign() {
  const path = 'M17 110V51A40 40 0 0 1 97 51V70H106L87 90 68 70H77V51A20 20 0 0 0 37 51V119Z';
  return svgGroup(
    spot(60, 60, 59) +
      cut(path, P) +
      spot(27, 70, 3.2) +
      cut('M49 122L59 84H61L68 122Z', P) +
      turn(60, 85, 0, 0.56, walker(P, -1)),
    '',
    'sign'
  );
}
function seal() {
  return svg(120, 120, coverSign());
}
function faceplate() {
  return svg(
    360,
    151,
    turn(28, 17, 0, 0.97, coverSign()) +
      type(181, 50, '卷一', 12, I, 5) +
      type(178, 95, '回头路', 32, I, 8) +
      thread('M182 115H218', 0.95) +
      cut('M337 152L361 128V152Z', 'var(--ground)') +
      cut('M338 151V129H360Z'),
    'plate'
  );
}
function hook() {
  return cut('M0 0 Q3-23 53-23T106 0V9Q106 14 101 14H82Q77 14 77 9V-1Q56-9 29-1V9Q29 14 24 14H5Q0 14 0 9Z');
}
const T = 'var(--mid)',
  D = 'var(--dark)',
  S = 'var(--light)';
const dim = (a, s, k = '') => '<g class="' + k + '" opacity="' + a + '">' + s + '</g>';
const ring = (x, y, r, c = I, w = 0.85) =>
  '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" stroke="' + c + '" stroke-width="' + w + '" fill="none"/>';
const spark = (x, y, a, c = I) => turn(x, y, 0, a, cut('M0-6Q.5-.5 5 0Q.5.5 0 6Q-.5.5-5 0Q-.5-.5 0-6Z', c));
const bird = (x, y, r, c = I) => turn(x, y, 0, r, cut('M-14-6Q-3-4 0 0Q4-7 14-7Q6-4 0 4Q-6-3-14-6Z', c));
const band = (w, h, s, k = '') => svg(w, h, s, 'print ' + k);
const cr = (x, y, r, c = I) => spot(x, y, r, c) + spot(x + r * 0.53, y - r * 0.23, r * 0.87, P);
function threshold() {
  const arch = cut('M40 195V97a70 70 0 0 1 140 0V195Z');
  const pin =
    spot(109, 50, 9, P) +
    times(4, (i) => spark([73, 157, 166, 59][i], [63, 78, 125, 113][i], [0.52, 0.83, 0.36, 0.41][i], P));
  const left = cut('M76 78L94 93V195H76Z', T, 'porchL');
  const right = cut('M144 78L126 93V195H144Z', T, 'porchR');
  const stage =
    cut('M76 78H144V195H76Z', P) + left + right + dim(0.45, thread('M81 147H139M81 150H139M81 152H139', 0.58, T));
  return band(
    192,
    195,
    dim(0.8, thread('M27 195V97a83 83 0 0 1 166 0V195 M33 195V97a77 77 0 0 1 154 0V195', 0.75, T)) +
      arch +
      pin +
      stage +
      svgGroup(turn(108, 195, 0, 1.17, walker()), '', 'todayMan') +
      svgGroup(turn(87, 195, 0, 0.93, walker(T, -1)), '', 'memoryMan') +
      spot(27, 97, 2.5) +
      thread('M17 97H37', 1) +
      bird(35, 28, 0.7) +
      bird(17, 44, 0.38) +
      bird(64, 15, 0.37)
  );
}
function shadowLine() {
  return band(
    360,
    60,
    thread('M0 .6H360', 1.2) +
      cut('M244 0H310L229 60H119Z') +
      svgGroup(svgGroup(walker(P), 'matrix(1.29 0 1.94 -1.1 276 0)'), '', 'shadowMan') +
      spot(63, 30, 3.2) +
      thread('M70 30H131', 0.9) +
      times(4, (i) => thread('M' + (264 + i * 12) + ' 57l17 -12', 1, T))
  );
}
function shore() {
  return band(
    360,
    60,
    spot(257, 31, 18, S) +
      ring(257, 31, 24, S, 0.45) +
      cut('M0 37H360V61H0Z', D) +
      times(28, (i) =>
        thread('M' + (222 + ((i * 17) % 51)) + ' ' + (37 + ((i * 13) % 22)) + 'h' + (4 + ((i * 7) % 22)), 0.68, S)
      ) +
      cut('M0 18L28 28 52 20 114 41 151 40 176 51H0ZM291 44L338 14 360 28V60H286Z', T) +
      cut('M0 33L62 40 77 46 174 53 192 60H0ZM285 55L318 39 360 26V60H263Z', D) +
      bird(172, 14, 0.52, S) +
      bird(191, 25, 0.32, S) +
      bird(156, 24, 0.32, S) +
      cut('M44 36V18L69 10 95 17V43Z', D) +
      thread('M40 18L69 9 99 17M56 14V3', 1.35, S) +
      thread('M51 22V35M56 21V35M61 20V35M79 20V35M84 21V35M89 22V35', 2.2, S)
  );
}
function openDoors() {
  return band(
    64,
    64,
    cut('M6 56V10H58V56H54V14H10V56Z M12 16L25 21V61L12 56Z M52 16L39 21V61L52 56Z') +
      spot(21, 39, 1, P) +
      spot(43, 39, 1, P)
  );
}
function reel(x, y, a, n) {
  const reel =
    spot(0, 0, a) +
    ring(0, 0, a - 4, P, 0.75) +
    ring(0, 0, a - 10, P, 0.6) +
    spot(0, 0, 4, P) +
    times(3, (i) => turn(0, 0, 120 * i, a / 39, cut('M-6-10L-10-24A26 26 0 0 1 18-19L7-9Z', P))) +
    spot(-a * 0.76, 0, 1.8, P);
  return turn(x, y, 0, 1, svgGroup(reel, '', 'spool roll' + n));
}
function wheels() {
  return band(
    176,
    169,
    thread('M51 16H100A63 63 0 0 1 163 79V116 M124 157H62M10 111V56', 1.3) +
      thread('M51 96H124M79 27V147', 0.64, T) +
      reel(51, 56, 40, 0) +
      reel(124, 116, 40, 1) +
      turn(15, 159, 0, 0.54, walker()) +
      turn(39, 159, 0, 0.54, walker(I, -1)) +
      smallNum(132, 50, 'A', 16, I, 'middle') +
      smallNum(47, 119, 'B', 16, I, 'middle') +
      thread('M115 64H148M35 124H60', 0.9) +
      spot(132, 64, 2.2) +
      spot(40, 124, 2.2)
  );
}
function beats() {
  return band(
    360,
    36,
    thread('M0 18H360', 0.7) +
      times(89, (i) => {
        const a = (i % 5 ? 1.5 : 4) + Math.abs(Math.sin(i * 0.133) * Math.cos(i * 0.33)) * 10;
        return thread('M' + (4 + i * 4) + ' ' + (18 - a) + 'v' + 2 * a, i % 5 ? 0.9 : 1.5, I, 'beat');
      }) +
      cut('M52 0H60L56 6Z M56 6H57V35H56Z', I, 'needle')
  );
}
function trackSteps() {
  return band(
    120,
    80,
    times(4, (i) =>
      turn(
        28 + i * 23,
        57 - i * 8,
        -27 + i * 26,
        1,
        cut('M-3 1C-1-3-6-6-3-9C0-12 5-5 3 0L2 1ZM-2 3H2V6H-2Z') +
          cut('M4 11C4 8 3 1 7 2S11 8 9 12ZM5 13L9 14 8 17 4 16Z', T)
      )
    ) + thread('M0 66Q9 31 40 42T83 38T119 11', 0.9, I, '', 'stroke-dasharray="2 3"')
  );
}
function lineIn() {
  const braid = times(12, (i) => thread('M' + (244 + i * 6) + ' 102c-10 -14 14 -14 6 0c-6 12 -11 2 -6 0', 1.3));
  return band(
    360,
    160,
    thread('M341 42C372 82 353 101 310 102 M244 102Q218 102 218 124T190 146H89', 1.5) +
      braid +
      svgGroup(turn(244, 61, -13, 0.96, hook()), '', 'receiver') +
      times(3, (i) => thread('M' + (225 - 5 * i) + ' ' + (46 - 5 * i) + 'q-10 12 1 23', 1.55, I, 'ringing')) +
      times(25, (i) => {
        const a = 1 + Math.abs(Math.cos(i * 0.61) * Math.sin(i * 0.133)) * 14;
        return thread('M' + (10 + i * 3.1) + ' ' + (146 - a) + 'v' + a * 2, 1.4, I, 'pulse');
      }) +
      times(7, (i) => spot(259 + i * 13, 145, 1.75, i === 6 ? I : T))
  );
}
function stairs() {
  return band(
    123,
    126,
    cut('M0 124H22V107H44V90H66V73H88V56H123V126H0Z') +
      svgGroup(turn(75, 69, -15, 0.78, walker(I, -1)), '', 'skip') +
      thread('M13 94Q15 60 55 63', 0.9, I, '', 'stroke-dasharray="2 4"') +
      times(3, (i) => spot(13 + i * 22, 119 - i * 17, 1.8, I)) +
      spark(17, 48, 4 / 6)
  );
}

function drama() {
  const side = (right) => {
    const stage = dim(
      0.68,
      times(4, (i) =>
        thread('M' + (28 + i * 6) + ' 166V109Q' + (28 + i * 6) + ' ' + (14 + i * 6) + ' 180 ' + (14 + i * 6), 0.68, S)
      )
    );
    const light = cut('M131 18H154L166 158H51Z', S, 'lamp');
    const person = turn(right ? 116 : 109, 154, 0, 0.99, walker(D, right ? -1 : 1));

    const folds =
      cut('M0 0H66Q66 61 24 113L41 176H0Z', T) +
      cut('M8 2Q12 84 22 111Q33 85 46 2H54Q46 62 25 110L19 112Q4 67 0 3Z', D) +
      thread('M2 109L25 113L25 117L2 113Z', 1.5, S);
    return svgGroup(
      stage + svgGroup(light + person + spot(106, 162, 2, D), '', 'beam') + folds,
      right ? 'translate(360 0) scale(-1 1)' : '',
      right ? 'east' : 'west'
    );
  };
  return band(
    360,
    190,
    cut('M0 0H360V190H0Z', D) +
      side(false) +
      side(true) +
      spark(180, 49, 1.42, S) +
      spot(180, 70, 1.5, S) +
      dim(0.7, thread('M0 158H360M0 169H360M0 179H360', 0.64, S)) +
      times(17, (i) => spot(36 + i * 18, 169, 1.7, S)) +
      cut('M0 189H360V191H0Z', S)
  );
}
function twins() {
  function half(right) {
    const fill = right ? S : D,
      empty = right ? D : S;
    const face = cut(
      'M0 0H68C69 18 64 27 74 40L91 62C95 68 95 71 83 74Q76 76 79 82L82 87Q82 91 76 92Q83 95 78 101L73 105C69 110 79 126 69 129C58 132 41 129 40 135L39 146H0Z',
      fill
    );
    const eye =
      cut('M15 36Q39 17 60 36Q39 55 15 36Z', empty) +
      svgGroup(spot(42, 36, 8, fill) + spot(44, 33, 2, empty), '', 'pupil');
    return svgGroup(face + svgGroup(eye, '', 'lid'), right ? 'translate(360 0) scale(-1 1)' : '');
  }
  return band(
    360,
    146,
    cut('M0 0H180V146H0Z', S) +
      cut('M180 0H360V146H180Z', D) +
      half(false) +
      half(true) +
      cut('M180 43A30 30 0 1 0 180 103Z', D) +
      cut('M180 43A30 30 0 1 1 180 103Z', S) +
      turn(163, 90, 0, 0.53, walker(S)) +
      turn(197, 90, 0, 0.53, walker(D, -1)) +
      spark(138, 35, 0.87, D) +
      spark(222, 111, 0.87, S)
  );
}

const R = 'var(--rubric)';
function inkBook() {
  const leaf = cut('M5 26Q32 22 58 43V101Q33 85 5 89Z');
  const other = svgGroup(leaf, 'translate(120 0) scale(-1 1)');
  return (
    leaf +
    other +
    cut('M62 40Q70 12 101 4L100 22Q78 24 62 40Z') +
    cut('M41 93V64a19 19 0 0 1 38 0V93L61 106Z', P) +
    turn(60, 89, 0, 0.7, walker()) +
    spot(42, 19, 7) +
    cut('M5 93Q33 90 52 102L53 106Q31 96 5 99ZM115 93Q87 90 68 102L67 106Q89 96 115 99Z')
  );
}
function seal2() {
  return svg(120, 120, inkBook());
}
function faceplate2() {
  return svg(
    360,
    151,
    turn(25, 21, 0, 1, inkBook()) +
      type(181, 50, '卷二', 12, I, 5) +
      type(178, 95, '书中人', 32, I, 8) +
      thread('M182 115H218', 0.95) +
      cut('M337 152L361 128V152Z', 'var(--ground)') +
      cut('M338 151V129H360Z'),
    'plate'
  );
}
function postage() {
  let edge =
    times(12, (i) => spot(6 + 10 * i, 0, 2.85, P) + spot(6 + 10 * i, 137, 2.85, P)) +
    times(14, (i) => spot(0, 4 + i * 10, 2.85, P) + spot(122, 4 + i * 10, 2.85, P));
  let seal = turn(
    28,
    111,
    -16,
    1,
    ring(0, 0, 28, R, 1.7) +
      ring(0, 0, 24.7, R, 0.75) +
      thread('M-24-7H24 M-24 8H24', 0.9, R) +
      type(0, 4, '退 回', 11, R, 1, 'middle') +
      spark(0, -15, 1, R) +
      spark(0, 16, 1, R)
  );
  const houses = times(5, (i) => {
    const x = i * 21 + 12,
      h = [74, 63, 79, 56, 70][i];
    return svgGroup(
      cut('M0 0V' + (h - 104) + 'l10-7 10 7V0Z', I) +
        times(4, (j) => cut('M' + (4 + (j % 2) * 9) + ' ' + (h - 98 + 11 * Math.floor(j / 2)) + 'h3v6h-3Z', P)),
      'translate(' + x + ' 104)'
    );
  });
  const city =
    cut('M0 0H122V137H0Z') +
    edge +
    cut('M8 8H114V129H8Z', P) +
    thread('M11 11H111V126H11Z', 1, I) +
    spot(75, 49, 24, T) +
    houses +
    cut('M11 102H111V126H11Z') +
    smallNum(88, 121, '07', 16, P, 'middle') +
    bird(33, 35, 0.66) +
    bird(48, 25, 0.36) +
    bird(18, 26, 0.27);
  return band(
    154,
    164,
    turn(25, 10, 7, 0.94, city) +
      svgGroup(seal, '', 'post-hit') +
      svgGroup(
        times(3, (i) => thread('M53 ' + (94 + 6 * i) + ' q17 -10 34 -4t44 -4', 1.6, R)),
        '',
        'post-line'
      )
  );
}
function paperFlight() {
  return band(
    360,
    68,
    thread('M-5 50Q30 23 89 39C180 61 160-4 125 18C91 40 195 94 270 32', 1, I, '', 'stroke-dasharray="2.5 4"') +
      svgGroup(cut('M252 28L319 6 282 55 273 37 307 12 269 32Z') + cut('M273 37L270 52 278 46Z', R), '', 'aerogram') +
      times(3, (i) => bird(48 + i * 15, 20 - i * 5, 0.27))
  );
}
function slipBook() {
  const paper =
    cut('M0 6Q33 -4 64 9V112Q32 99 0 108Z', S) + times(10, (i) => thread('M9 ' + (17 + i * 8) + 'q25 -5 45 2', 1, T));
  const bound =
    cut('M5 38L79 41 154 38V154Q108 146 80 161Q42 148 5 154Z', S) +
    cut('M7 40L80 45 152 40V151Q115 143 80 158Q41 144 7 151Z', I);
  const moving = svgGroup(
    cut('M0 9L50-21V85L0 112Z', T) + thread('M12 17L42 -1 M12 23L42 5M12 29L42 11', 1, I),
    '',
    'turning'
  );
  return band(
    166,
    168,
    bound +
      turn(13, 37, 0, 1, paper) +
      svgGroup(paper, 'translate(146 37) scale(-1 1)') +
      svgGroup(moving, 'translate(80 37)') +
      turn(80, 151, 0, 1, cut('M-3 0H3V17L0 14 -3 17Z', R)) +
      turn(80, 147, 0, 0.99, walker(D, -1)) +
      spark(30, 20, 0.85, S) +
      spark(49, 11, 0.45, S)
  );
}
function blockPress() {
  const block =
    cut('M6 18L35 1H107L81 18Z', T) +
    cut('M81 18L107 1V77L81 95Z', I) +
    cut('M6 18H81V95H6Z', R) +
    thread('M11 23H76V90H11Z', 1, P) +
    type(43, 75, '我', 48, P, 0, 'middle');
  return band(
    136,
    143,
    thread('M-3 121H132 M24 127H116', 0.9) +
      cut('M7 117H114L128 103H25Z', T) +
      svgGroup(turn(2, 2, -6, 1.03, block), '', 'sort-block') +
      thread('M110 46l19 -10M114 57l15 -4', 1, R)
  );
}
function proofHand() {
  return band(
    104,
    56,
    cut(
      'M1 16H22V49H1ZM25 18Q32 7 44 6L93 6Q103 6 99 12Q97 15 62 16Q71 19 67 26Q73 32 66 37Q70 43 62 47Q42 53 25 45Z'
    ) + thread('M31 24L49 17 60 17Q67 18 56 24L47 28M52 29L65 28M52 38L64 37M7 20V44M18 20V44', 1.45, P)
  );
}

function nib() {
  const pen =
    cut('M17 100L29 55L61 23L81 43L49 75Z M20 97L41 67L37 63Z', R) +
    spot(41, 62, 4, P) +
    cut('M63 21L75 9L95 29L83 41Z');
  return band(
    140,
    130,
    thread('M5 108H136 M14 117H85', 1, T) +
      times(4, (i) =>
        cut('M0 0H18V25H0Z M3 3V22H15V3Z', I, i === 1 ? 'erased' : '').replace(
          '<path ',
          '<path transform="translate(' + (10 + i * 30) + ' 78)" '
        )
      ) +
      svgGroup(pen, '', 'nib') +
      spark(111, 48, 0.87, R) +
      spark(121, 34, 0.5, R)
  );
}
export {
  faceplate,
  faceplate2,
  seal,
  seal2,
  threshold,
  shadowLine,
  shore,
  openDoors,
  wheels,
  beats,
  trackSteps,
  lineIn,
  stairs,
  drama,
  twins,
  postage,
  paperFlight,
  slipBook,
  blockPress,
  proofHand,
  nib
};
