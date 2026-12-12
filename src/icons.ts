// Original inline glyphs, sharing one 24-unit grid and inheriting the HUD color.
const paths: Record<string, string> = {
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m-6 0 6-6"/>',
  full: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  exit: '<path d="M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5"/>',
  settings:
    '<path d="m10 2-.6 2.6-2.1 1.2-2.6-.7-2 3.5 1.9 1.9v3L2.7 15.4l2 3.5 2.6-.7 2.1 1.2L10 22h4l.6-2.6 2.1-1.2 2.6.7 2-3.5-1.9-1.9v-3l1.9-1.9-2-3.5-2.6.7-2.1-1.2L14 2z"/><circle cx="12" cy="12" r="3.4"/>',
  prev: '<path d="m14 5-7 7 7 7"/>',
  next: '<path d="m10 5 7 7-7 7"/>',
  switch: '<path d="M3 8h17l-4-4M21 16H4l4 4"/>',
  play: '<path d="M5 2.7 21 12 5 21.3z" fill="currentColor" stroke-width="1.5"/>',
  pause: '<path stroke-width="4" d="M8 5v14m8-14v14"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
  check: '<path d="m4 13 5 5L20 6"/>',
  rocket:
    '<path d="M8 10 8 6 4 9l-1 5 4-1m7 3h4l-3 4-5 1 1-4m-4-5C11 5 15 3 21 3c0 6-2 10-9 14zM7 17l-4 4"/><circle cx="15" cy="9" r="1.6"/>',
  infinity: '<path d="M12 12c4-7 10-7 10 0s-6 7-10 0S2 5 2 12s6 7 10 0Z"/>',
  shield: '<path d="m12 2 9 4-1 8q-2 5-8 8-6-3-8-8L3 6ZM8 12l3 3 5-6"/>',
  cpu: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3M9 10v3m6-3v3"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 20q0-6 7-6t7 6m0-16a4 4 0 0 1 0 8m2 2q4 1 4 6"/>',
  arsenal:
    '<g fill="currentColor" stroke="none"><path d="m22.8 1.1-1.6 5.3L10 17.5l-3.2-3.2L17.9 3.1zm-4.5 5.7-1-1-7.5 7.6 1 1z" fill-rule="evenodd"/><path d="m3.8 11.9 8.3 8.3-1.5 1.4-3.5-2.7-3.4 3.6-2.2-2.2L5 16.8l-2.6-3.5z"/><path d="m1 1 5 1.8 4.7 4.8-3.1 3.1-4.8-4.9zm15.7 12.2 1.7 1.7 2.2-2.5 1.6 1.5-3.2 3 3.8 3.6-2.2 2.2-3.7-3.7-3 3.1-1.6-1.4 2.7-2.6-1.6-1.7z"/></g>',
  skills:
    '<path fill="currentColor" stroke="none" d="M10.1 1h10L13 9h7L5 23.5l4-10H3z"/><path opacity=".65" d="M5 6a9 9 0 0 0 0 12m14 0a9 9 0 0 0 1-11"/>',
  medals:
    '<path d="M6 6H2c0 5 3 8 7 8M18 6h4c0 5-3 8-7 8M12 15v5m-4 1h8"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M5 2h14l-1 8a6 6 0 0 1-12 0zm7 2L11 7l-3 .2 2.4 2-.7 3 2.3-1.6 2.3 1.6-.7-3 2.4-2-3-.2zM7 19h10l1 3H6z"/>',
  stats:
    '<path d="M3 21h18"/><path fill="currentColor" stroke="none" d="M3 12h4v6H3zm7-4h4v10h-4zm7-5h4v15h-4z"/><path d="m3 8 6-5m-3 0h3v3" stroke-width="1.6"/>',
  aim: '<circle cx="12" cy="12" r="8"/><path d="M2 12h5m10 0h5M12 2v5m0 10v5"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 10-13h-8z"/>',
  home: '<path d="M3 10 12 2l9 8v11h-6v-7H9v7H3z"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9 9c0-5 7-5 7 0 0 3-4 3-4 6m0 3v.1"/>',
  flip: '<circle cx="12" cy="12" r="8"/><path d="M4 9C-3 12 3 16 12 16s15-4 8-7m-4 4-3 3 3 3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  medal:
    '<path d="m5 2 4 8m6 0 4-8m-9 0 2 4 2-4"/><circle cx="12" cy="15" r="7"/><path d="M10 15h4m-2-2v4"/>',
  coin: '<g stroke="none"><path fill="#ffc348" d="M12 0 22.5 6v12L12 24 1.5 18V6z"/><path fill="#fff092" d="M12 0 22.5 6l-3.3 2L12 4 4.8 8v8l-3.3 2V6z"/><path fill="#ae5709" d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path fill="#ffad18" d="m12 5 6.5 3.6v7.2L12 19.5l-6.5-3.7V8.6z"/><path fill="#fff9a5" d="m12 6 1.9 4.2 4.1 1.9-4.1 1.8L12 18l-1.9-4.1-4.1-1.8 4.1-1.9z"/></g>',
}
export const icon = (id: string) =>
  '<svg aria-hidden="true" class="icon i-' +
  id +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">' +
  (paths[id] ?? '') +
  '</svg>'
