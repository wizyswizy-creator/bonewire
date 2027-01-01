// Bonewire's own icons, drawn as simple lines. Any element with data-icon gets one.
(function () {
const ICONS = {
  logo: '<path d="M12 2l7 16.800L2 10.600l20-4L3.700 21.500z" stroke-linejoin="miter"/>',
  file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4"/>', folder: '<path d="M3 6h6l2 2h10v11H3z"/>', picture: '<path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4"/><circle cx="15.500" cy="9" r="1.300"/>',
  pencil: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>', lasso: '<path d="M12 4c5 0 9 2.500 9 6s-4 6-9 6c-1.500 0-3-.200-4-.600"/><path d="M8 15.400C5 14.600 3 12.500 3 10c0-3.500 4-6 9-6"/><circle cx="7" cy="16.500" r="2"/><path d="M6 18.500c0 1.500-1 2.500-2 2.500"/>',
  zoom: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500 21 21M10.500 8v5M8 10.500h5"/>', turnRight: '<path d="M19 12a7 7 0 1 1-2-5l2 2M19 4v5h-5"/>', turnLeft: '<path d="M5 12a7 7 0 1 0 2-5L5 9M5 4v5h5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  save: '<path d="M12 4v11m-4-4 4 4 4-4M5 19h14"/>',
  undo: '<path d="M8 5 4 9l4 4M4 9h9a6 6 0 0 1 0 12h-3"/>', redo: '<path d="m16 5 4 4-4 4M20 9h-9a6 6 0 0 0 0 12h3"/>',
  play: '<path d="M8 5v14l11-7z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  start: '<path d="M6 5v14"/><path d="M19 5v14L9 12z" fill="currentColor"/>',
  prev: '<path d="m15 6-6 6 6 6"/>', next: '<path d="m9 6 6 6-6 6"/>',
  loop: '<path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4"/>',
  volume: '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/>',
  select: '<path d="M6 3v16l4.500-4 3 6 2.500-1.200-3-5.800H19z"/>',
  move: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.500" fill="currentColor"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  brush: '<path d="M20 4c-4 1-9 6-10 9l1.500 1.500C14.500 13.500 19 8 20 4z"/><path d="M9 14c-3 0-3 4-6 5 3 2 8 1 8-3"/>',
  eraser: '<path d="m4 15 9-10 7 6-8 9H8z"/><path d="m9 9.500 7 6M12 20h8"/>',
  fill: '<path d="m5 12 7-7 7 7-7 7zM5 12h14M9 3l3 3"/><path d="M21 16c1 2 1 4-.500 4s-1.500-2 .500-4z" fill="currentColor"/>',
  line: '<path d="M5 19 19 5"/>', rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>', ellipse: '<circle cx="12" cy="12" r="8"/>',
  hand: '<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  trash: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>',
  eye: '<path d="M2 12c4-7 16-7 20 0-4 7-16 7-20 0z"/><circle cx="12" cy="12" r="2.500"/>',
  eyeOff: '<path d="M2 12c4-7 16-7 20 0-4 7-16 7-20 0zM4 20 20 4"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.500-2"/>',
  camera: '<rect x="3" y="7" width="12" height="10" rx="2"/><path d="m15 11 6-3v8l-6-3"/>', note: '<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/>',
  layer: '<path d="m12 4 9 5-9 5-9-5zM3 14l9 5 9-5"/>',
  effects: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/>', onion: '<circle cx="9" cy="12" r="6"/><path d="M13 6.500a6 6 0 1 1 0 11"/>',
  pick: '<path d="m13 7 4 4M5 19l1-4 8-8 3 3-8 8zM15 5l1.500-1.500a2 2 0 0 1 3 3L18 8"/>', flip: '<path d="M12 4v16M9 8 4 16h5zM15 8l5 8h-5z"/>', puppet: '<circle cx="12" cy="6" r="3" fill="currentColor"/><path d="M12 9v6M5 11l7 0 6-3M12 15l-4 6M12 15l4 6" stroke-width="3"/>',
  sheet: '<path d="M4 5h16v14H4zM4 10h16M4 14.500h16M10 5v14"/>', flag: '<path d="M6 21V4h11l-3 4 3 4H6"/>',
  guides: '<path d="M12 12 3 5M12 12l9-7M12 12 3 19M12 12l9 7M12 3v18"/>',
  keys: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M12 10h.01M17 10h.01M8 14h8"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
};
function setIcon(el, name) {
  let svg = el.querySelector(":scope > svg");
  if (!svg) {
    svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    el.prepend(svg);
  }
  if (svg.dataset.name !== name) { svg.innerHTML = ICONS[name]; svg.dataset.name = name; }
}
for (const el of document.querySelectorAll("[data-icon]")) setIcon(el, el.dataset.icon);
globalThis.Bonewire.setIcon = setIcon;
})();
