const shapes = {
  remix: "M9 9h11v11H9zM5 15H3V3h12v2M12 14h5m-2.5-2.5v5",
  discover: "M12 2a10 10 0 1 0 .01 0M16.5 7.5l-3 6-6 3 3-6Z",
  create: "m12 2 9 5v10l-9 5-9-5V7Zm-9 5 9 5 9-5m-9 5v10",
  collection: "M4 4h6v6H4Zm10 0h6v6h-6ZM4 14h6v6H4Zm10 0h6v6h-6Z",
  progress:
    "M7 3h10v7a5 5 0 0 1-10 0ZM7 6H3v2q0 5 5 5m9-7h4v2q0 5-5 5m-4 2v5m-5 1h10",
  search: "M17 10.5a6.5 6.5 0 1 0-13 0 6.5 6.5 0 1 0 13 0ZM16 16l5 5",
  tools:
    "m4 3 5 5-1 1 11 11 1-1L9 8l-1 1Zm10 4a5 5 0 0 1 6-5l-3 3 2 2 3-3a5 5 0 0 1-6 6l-2 2M9 14l-6 6 2 2 6-6",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  back: "M20 12H4m7-7-7 7 7 7",
  star: "M12 2q1 9 10 10-9 1-10 10Q11 13 2 12 11 11 12 2Z",
  heart: "M12 21 3.9 13C-2 6 6 0 12 6 18 0 26 6 20.1 13Z",
  settings:
    "M9 4 10 2h4l1 2 3 2 2-.2 2 4L20 12l2 2-2 4-2-.2-3 2L14 22h-4l-1-2-3-2-2 .2-2-4L4 12l-2-2 2-4 2 .2ZM15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0Z",
  sliders:
    "M3 6h5m4 0h9M3 12h10m4 0h4M3 18h4m4 0h10M8 4h4v4H8Zm5 6h4v4h-4Zm-6 6h4v4H7Z",
  worlds: "M19 12A7 7 0 1 1 5 12a7 7 0 0 1 14 0Zm-15 1c-9 11 22-1 17-6l-2-.2",
  sequence: "M4 4h16v16H4ZM10 9l5 3-5 3Z",
  nature: "M4 19C1 6 11 8 20 3c2 10-4 20-16 16Zm-2 3 12-11",
  play: "M8 4v16l12-8Z",
  clock: "M12 2a10 10 0 1 0 .01 0M12 6v6l4 2",
};
export function icon(name) {
  const ns = "http://www.w3.org/2000/svg",
    s = document.createElementNS(ns, "svg"),
    p = document.createElementNS(ns, "path");
  for (const [k, v] of Object.entries({
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.85",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    width: "20",
    height: "20",
  }))
    s.setAttribute(k, v);
  p.setAttribute("d", shapes[name] ?? shapes.create);
  s.append(p);
  return s;
}
