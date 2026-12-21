/**
 * Gavel: a gavel on a round sound block. The handle pivots at its foot, so the head swings in an arc
 * above the block. The pointer tilts it: nearer the block, lower; to either side, it yaws. At rest it
 * hangs raised, with the head's rim bright. strike() brings it down onto the block and lifts it again.
 *
 * The pattern: a continuous push (two springs, hit-tested on the ground plane) plus one discrete,
 * scripted gesture that the page calls when the verdict arrives.
 */
const { Cam, circ, clamp, disposer, facing, fit, hull, mk, open, pointer, poly, prism, proj, put, rad, register, solid, spring, stepS, unproj } = HL;

const PIVOT = [-62, 0, 14], REACH = 62, HEAD_R = 8.5, HEAD_HALF = 15, REST = 52, DOWN = 2.3;
const ring = circ(1, 40);

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => add([0, 0, 0], a, 1 / Math.hypot(...a));

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, 2.35);
  fit(C, [[-40, -40, -4], [40, 40, -4], [-70, 0, 70], [24, 0, 14], [-24, 20, 70], [20, 24, 30]], 200, 168);
  const P = proj(C), at = (p) => P(p[0], p[1], p[2]), front = facing(C);
  let reach = value, over = null, drawn = "", striking = 0, flash = 0;
  const lift = spring(REST, { eps: 0.02 }), yaw = spring(0, { eps: 0.02 });
  const VIEW = [0.612, 0.612, 0.5];

  const g = mk("g", {}, svg);
  const plate = solid(g), block = solid(g), handle = solid(g), pommel = solid(g), head = solid(g);
  put(plate, prism(P, front, circ(38, 72), circ(35.5, 72), -5, 0));
  put(block, prism(P, front, circ(29, 72), circ(26.5, 72), 0, 8));
  const rim = mk("path", { class: "nf hi" }, g);

  /** A disc of radius r at c, facing along axis: its points in space. */
  function disc(c, axis, r) {
    const u = unit(cross(axis, Math.abs(axis[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), w = cross(axis, u);
    return ring.map((s) => add(add(c, u, r * s.u), w, r * s.v));
  }
  /** A rod from a to b that may taper: the hull of its two ends, and the near edge of its far end. */
  function rod(el, a, b, ra, rb) {
    const axis = unit(add(b, a, -1)), end = disc(b, axis, rb);
    const near = end.filter((p) => dot(add(p, b, -1), VIEW) > 0);
    const sorted = near.map(at).sort((p, q) => p[0] - q[0]);
    put(el, { sil: poly(hull(disc(a, axis, ra).concat(end).map(at))), crease: rb > 3 ? open(sorted) : "" });
  }

  function draw() {
    const key = lift.x.toFixed(2) + yaw.x.toFixed(2) + flash.toFixed(1);
    if (key === drawn) return;
    drawn = key;
    const th = rad(lift.x), ph = rad(yaw.x);
    const dir = [Math.cos(th) * Math.cos(ph), Math.cos(th) * Math.sin(ph), Math.sin(th)];
    const tip = add(PIVOT, dir, REACH);
    const along = [-Math.sin(ph), Math.cos(ph), 0]; // the head's axis, across the handle
    rod(handle, PIVOT, tip, 2.6, 2.6);
    rod(pommel, add(PIVOT, dir, -6), add(PIVOT, dir, 3), 3.4, 3.4);
    const a = add(tip, along, -HEAD_HALF), b = add(tip, along, HEAD_HALF);
    rod(head, a, b, HEAD_R, HEAD_R);
    head.sil.classList.toggle("hi", flash > 0);
    // A bright band round the near end of the head, the one mark that says where the eye starts.
    const band = disc(add(b, along, -4), along, HEAD_R * 0.98), seen = band.map((p) => dot(add(p, tip, -1), VIEW) > 0);
    const start = seen.findIndex((s, i) => s && !seen[(i + band.length - 1) % band.length]);
    const out = [];
    for (let i = start; start >= 0 && seen[i % band.length] && out.length < band.length; i++) out.push(at(band[i % band.length]));
    rim.setAttribute("d", out.length ? open(out) : "");
    rim.classList.toggle("hi", flash <= 0);
    rim.classList.toggle("lo", flash > 0);
  }

  const B = register(stage, (dt) => {
    let moving = false;
    if (striking > 0) {
      striking -= dt;
      if (striking <= 0) { lift.k = 70; lift.c = 13; lift.t = REST; flash = 0.35; }
      moving = true;
    }
    if (flash > 0) { flash = Math.max(0, flash - dt); moving = true; }
    for (const s of [lift, yaw]) if (stepS(s, dt)) moving = true;
    draw();
    return moving;
  });
  bag.add(B.unregister);

  function retarget() {
    if (striking > 0) return;
    lift.k = 100; lift.c = 18;
    lift.t = over ? REST - clamp(over[0] / 80, -1, 1) * reach : REST;
    yaw.t = over ? clamp(over[1] / 80, -1, 1) * reach * 0.8 : 0;
    read.textContent = over ? `tilt ${Math.round(lift.t)}°` : "rest";
    B.wake();
  }

  bag.add(pointer(stage, {
    move: (p) => { over = unproj(C, p[0], p[1], 0); retarget(); },
    leave: () => { over = null; retarget(); },
  }));
  bag.add(() => svg.replaceChildren());
  draw();

  return {
    set: (v) => { reach = v; if (over) retarget(); },
    /** Bring the gavel down on the block, hold a moment, and lift it again. */
    strike: () => {
      yaw.t = 0;
      lift.k = 320; lift.c = 30; lift.t = DOWN; striking = 0.2; flash = 0.35;
      B.wake();
    },
    destroy: bag.dispose,
  };
}

hairline({
  name: "gavel",
  means: "A gavel above a sound block tilts toward the pointer and comes down when a verdict is read.",
  rules: [1, 3, 4, 5],
  range: [6, 10, 14],
  tour: [[110, 150], [260, 150], [200, 215], null],
  mount,
});
