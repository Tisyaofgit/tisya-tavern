const shapes = {
  eye: 'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
  closed: 'M2 8Q12 21 22 8M6 12L3 16M11 15V19M17 13L20 17',
  down: 'm6 9 6 6 6-6',
  up: 'm6 15 6-6 6 6',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  plus: 'M5 12h14M12 5v14',
  x: 'm5 5 14 14M5 19 19 5',
  ok: 'm4 12 5 5 11-11',
  swap: 'M2 8h19l-5-5M22 16H3l5 5',
  edit: 'M4 16 16 4q4-4 6 2L9 19l-6 2ZM14 6l5 4',
  set: 'M3 6h4m5 0h9M3 18h9m5 0h4M12 6a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0M17 18a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0',
  disk: 'M4 4h13l3 3v13H4ZM8 4v5h8V4M8 20v-7h8v7',
  load: 'M12 3v11m-5-5 5 5 5-5M3 14v6h18v-6',
  man: 'M8 8a4 4 0 1 1 8 0 4 4 0 0 1-8 0M4 21c0-9 16-9 16 0',
  heart: 'M12 21C-7 9 5 -1 12 7 19 -1 31 9 12 21ZM5.8 9q0-2 2-2',
  ring: 'M14 14a6 6 0 1 1-12 0 6 6 0 1 1 12 0M22 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0',
  thorn: 'M2 5q9 0 19 17M21 3Q17 16 2 20M7 7 6 2m7 9 1-6m2 11-6-1m-3 1L4 13M17 10l5-1',
  moon: 'M19 17A9 9 0 0 1 8 3a9.5 9.5 0 1 0 11 14ZM17 2q0 6-5 6 5 0 5 5 0-5 5-5-5 0-5-6',
  star: 'M12 1Q13 11 23 12 13 13 12 23 11 13 1 12 11 11 12 1Z',
  feather: 'M3 22 16 9M6 18Q6 4 22 2L19 11 13 14h4Q14 18 6 18M10 14V9',
  time: 'M5 3h14M5 21h14M7 4c0 8 10 8 10 16M17 4c0 8-10 8-10 16M9 18h6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 3',
  pin: 'M8 3h10l-2 4v4l3 4H5l3-4V7L6 3ZM12 15v7',
  stack: 'M2 8 12 3l10 5-10 5L2 8ZM2 12l10 5 10-5M2 16l10 5 10-5',
  more: 'M5 12h.4m6.5 0h.4m6.5 0h.4',
  pic: 'M3 4h18v16H3ZM3 17l6-6 5 5 3-3 4 4M17 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  focus: 'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  box: 'M4 21V6h16v15H4ZM2 3h20v4H2Zm7 8h6'
};
const I = (t, s = 18) =>
  '<svg width="' +
  s +
  '" height="' +
  s +
  '" fill="none" stroke="currentColor" stroke-width="' +
  (t === 'more' ? 3.5 : 1.55) +
  '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" viewBox="0 0 24 24"><path d="' +
  shapes[t] +
  '"/></svg>';
const corner =
  '<svg class="flourish" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width=".82"><path d="M3 57V26C3 12 12 3 26 3H58M3 49C3 25 38 12 31 6c-4-3-9 7-2 7S43 3 56 3M3 53C3 38 12 34 12 27S4 23 6 29c4 12 19-26 48-26"/><path d="M6 6q9 14 15 14Q16 21 6 6Z M12 5 8 8l-3 4-1-8Z" fill="currentColor"/></svg>';
const gleam =
  '<svg width="125" height="14" viewBox="0 0 125 14" aria-hidden="true"><path fill="currentColor" d="M0 7 45 6.4 49 5l5 2-5 2-4-1.4Zm56 0q7 0 7-7 0 7 7 7-7 0-7 7 0-7-7-7m15 0 5-2 5 1.4 44 .6-44 .6L76 9Z"/></svg>';
const sprig =
  '<svg viewBox="0 0 120 115" class="sprig" stroke="currentColor" stroke-width=".78" fill="none" aria-hidden="true"><path d="M118 87Q91 80 66 95 36 111 19 107M73 91Q90 66 85 49M96 85Q108 75 111 52M44 104Q58 93 57 79M32 105Q47 93 42 74"/><path d="M111 52Q98 35 117 5 118 29 111 52ZM107 70Q97 61 99 40q11 18 8 30ZM83 74Q79 54 107 30 99 56 83 74ZM82 76Q69 69 71 54q11 9 11 22ZM63 96Q62 80 79 71Q76 84 63 96ZM54 98Q50 92 70 81Q67 95 54 98ZM45 89Q35 82 30 63q14 11 15 26ZM35 105Q24 91 6 98q20 8 29 7ZM77 91q21 1 28 14-18 0-28-14Z"/><path fill="currentColor" d="M88 42q0 7-7 7 7 0 7 7 0-7 7-7-7 0-7-7M58 68q0 7-7 7 7 0 7 7 0-7 7-7-7 0-7-7"/></svg>';

export { I, corner, gleam, sprig };
