/*
 * Pet art: Bao the panda and Mochi the cat, drawn as cartoon SVG.
 *
 * Each pet is one SVG holding every pose (standing, sitting, curled up),
 * every pair of eyes, eyebrows and mouth. pets.js picks what shows by
 * setting data-pose, data-gait, data-eyes, data-brow, data-mouth, data-prop,
 * data-blush, data-sweat and data-ground on the pet, and --cyc (how long
 * one stride takes). css/terminal.css does the rest: which parts show,
 * legs that bend at the knee as they walk and gallop, the body bobbing
 * with each step, the head following a beat later, tail and ears.
 *
 * Side views face right; pets.js flips them to face left.
 */
(() => {
  "use strict";

  const SIDES = [-1, 1];

  /* --- Faces -------------------------------------------------------------- */

  // Every pair of eyes. open(x, y) and wide(x, y) draw one eye, per species.
  function eyeSet({ ex, ey, open, wide, lid }) {
    const both = (draw) => SIDES.map((s) => draw(s * ex, s)).join("");
    const line = (d) => `<path class="lid-ln" d="${d}"/>`;
    return [
      `<g class="eyes eyes--open">${both((x) => open(x, ey))}</g>`,
      `<g class="eyes eyes--blink">${both((x) => line(`M${x - 3.2} ${ey + 0.4} q3.2 1 6.4 0`))}</g>`,
      `<g class="eyes eyes--sleep">${both((x) => line(`M${x - 3.2} ${ey} q3.2 3 6.4 0`))}</g>`,
      `<g class="eyes eyes--happy">${both((x) => line(`M${x - 3.3} ${ey + 1.4} q3.3 -4.8 6.6 0`))}</g>`,
      `<g class="eyes eyes--wide">${both((x) => wide(x, ey))}</g>`,
      `<g class="eyes eyes--dizzy">${both((x) =>
        line(`M${x} ${ey} m-.6 0 a.6 .6 0 1 1 1.2 0 a1.6 1.6 0 1 1 -3.1 0 a2.6 2.6 0 1 1 5.3 0`)
      )}</g>`,
      // Narrowed: the top lid comes down at a slant, for stalking and chasing
      `<g class="eyes eyes--focus">${both(
        (x, s) =>
          open(x, ey) +
          `<path class="${lid}" d="M${x - 4.6} ${ey - 0.2 - s * 0.9} L${x + 4.6} ${ey - 0.2 + s * 0.9} V${ey - 6} H${x - 4.6}Z"/>` +
          line(`M${x - 3.8} ${ey - 0.2 - s * 0.75} L${x + 3.8} ${ey - 0.2 + s * 0.75}`)
      )}</g>`,
    ].join("");
  }

  // Eyebrows: [inner end, outer end, middle] heights from the brow line
  const BROWS = {
    normal: [0.5, 0.5, -1.7],
    raised: [-1.3, -1.3, -4.3],
    angry: [1.9, -1.8, -0.3],
    worried: [-2.5, 0.9, -1.7],
  };

  function browSet(ex, by) {
    return Object.entries(BROWS)
      .map(
        ([kind, [inner, outer, mid]]) =>
          `<g class="brow brow--${kind}">` +
          SIDES.map((s) => {
            const bx = s * ex;
            return `<path class="brow-ln" d="M${bx - s * 3.6} ${by + inner} Q${bx} ${by + mid} ${bx + s * 3.6} ${by + outer}"/>`;
          }).join("") +
          `</g>`
      )
      .join("");
  }

  function mouths(my) {
    return [
      `<g class="mouth mouth--smile"><path class="m-ln" d="M-3.4 ${my} q1.7 2.2 3.4 0 q1.7 2.2 3.4 0"/></g>`,
      `<g class="mouth mouth--open"><path class="m-in" d="M-3.4 ${my - 0.4} q3.4 7 6.8 0 q-3.4 1.3 -6.8 0z"/><ellipse class="tongue" cx="0" cy="${my + 3}" rx="1.9" ry="1.2"/></g>`,
      `<g class="mouth mouth--flat"><path class="m-ln" d="M-3.6 ${my + 0.8} q.9 -1.3 1.8 0 t1.8 0 t1.8 0 t1.8 0"/></g>`,
      `<g class="mouth mouth--tongue"><path class="m-ln" d="M-3.4 ${my} q1.7 2.2 3.4 0 q1.7 2.2 3.4 0"/><path class="tongue ln-thin" d="M-1.5 ${my + 1.1} q1.5 3.8 3 0z"/></g>`,
      `<g class="mouth mouth--smirk"><path class="m-ln" d="M-3 ${my + 0.9} q2.2 .9 3 -.3 q1.6 1.6 3.6 -.6"/></g>`,
    ].join("");
  }

  /* --- Bodies --------------------------------------------------------------- */

  // A leg that bends at the knee: the thigh turns at the hip, the shin and
  // paw turn at the knee. Shin first so the thigh covers the joint.
  const leg = (o) => `
    <g class="leg ${o.cls}" style="transform-origin:${o.hx}px ${o.hy}px">
      <g class="shin" style="transform-origin:${o.hx}px ${o.knee}px">
        <rect class="${o.fill} ln" x="${o.hx - o.sw / 2}" y="${o.knee - 3}" width="${o.sw}" height="${o.foot - 1.5 - (o.knee - 3)}" rx="${o.sw / 2}"/>
        <ellipse class="${o.paw} ln" cx="${o.hx + 1.6}" cy="${o.foot - o.pry}" rx="${o.prx}" ry="${o.pry}"/>
      </g>
      <rect class="${o.fill} ln" x="${o.hx - o.tw / 2}" y="${o.top}" width="${o.tw}" height="${o.knee + 4 - o.top}" rx="${o.tw / 2}"/>
      ${o.extra || ""}
    </g>`;

  // Fur that catches the light from the top left
  const shade = (id, a, b, c) =>
    `<radialGradient id="${id}" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="${a}"/><stop offset=".62" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`;

  /* --- Bao the panda (100 x 80, feet at y 78) ----------------------------- */

  const pandaEye = (x, y) =>
    `<g transform="translate(${x} ${y})"><circle class="eye-w" r="3.7"/><g class="pupil"><circle class="eye-k" r="2.6"/><circle class="eye-shine" cx="-.9" cy="-1" r="1"/><circle class="eye-shine" cx="1" cy="1" r=".45"/></g></g>`;

  const P_BODY = "M23 49 C21 37 34 31 48 32 C62 33 75 37 76 50 C77 61 68 67 52 67 C36 67 24 62 23 49Z";
  const P_SIT = "M50 38 C62 38 71 48 71.5 60 C72 71 62 77 50 77 C38 77 28 71 28.5 60 C29 48 38 38 50 38Z";
  const P_LOAF = "M17 66 C15 54 30 49 46 49 C62 49 77 54 76 66 C75 76 62 78 46 78 C30 78 18 76 17 66Z";
  const pandaLeg = (o) => leg({ fill: "k", paw: "k", foot: 78, prx: 6.6, pry: 2.8, ...o });
  const pandaToes = (x) =>
    `<ellipse class="pad" cx="${x}" cy="73.6" rx="3.8" ry="2.5"/><circle class="pad" cx="${x - 3.6}" cy="70" r="1.15"/><circle class="pad" cx="${x}" cy="69" r="1.15"/><circle class="pad" cx="${x + 3.6}" cy="70" r="1.15"/>`;

  const panda = {
    vw: 100,
    vh: 80,
    foot: 78,
    w: 96, // on screen, in px
    h: 77,
    svg: `
<svg class="pet__img" viewBox="0 0 100 80" overflow="visible" aria-hidden="true">
  <defs>
    ${shade("pet-panda-fw", "#ffffff", "#f4f1ea", "#d6d1c6")}
    ${shade("pet-panda-fk", "#55555f", "#2c2c33", "#17171b")}
    <clipPath id="pet-panda-body"><path d="${P_BODY}"/></clipPath>
    <clipPath id="pet-panda-sit"><path d="${P_SIT}"/></clipPath>
    <clipPath id="pet-panda-loaf"><path d="${P_LOAF}"/></clipPath>
  </defs>

  <ellipse class="ground" cx="50" cy="78.2" rx="31" ry="2.6"/>

  <g class="pose pose--stand">
    <g class="far">
      ${pandaLeg({ cls: "leg--fb", hx: 30, hy: 53, knee: 66.5, top: 52, tw: 13, sw: 9.5 })}
      ${pandaLeg({ cls: "leg--ff", hx: 57, hy: 53, knee: 66.5, top: 52, tw: 12, sw: 9.5 })}
    </g>
    <g class="bodybob" style="transform-origin:50px 67px">
      <g class="tail" style="transform-origin:24px 46px"><circle class="w ln" cx="20.5" cy="44" r="5.2"/></g>
      <path class="w ln" d="${P_BODY}"/>
      <path class="k" d="M53 28 L67 28 L74 70 L57 70Z" clip-path="url(#pet-panda-body)"/>
      <path class="ln-only" d="${P_BODY}"/>
    </g>
    ${pandaLeg({ cls: "leg--nb", hx: 37, hy: 54, knee: 67, top: 47, tw: 15, sw: 10.5 })}
    ${pandaLeg({ cls: "leg--nf", hx: 63, hy: 54, knee: 67, top: 50, tw: 13, sw: 10, prx: 6.2, pry: 2.7 })}
  </g>

  <g class="pose pose--sit">
    <g class="bodybob" style="transform-origin:50px 77px">
      <path class="w ln" d="${P_SIT}"/>
      <path class="k" d="M29 46 Q50 38 71 46 L70 53 Q50 46 30 53Z" clip-path="url(#pet-panda-sit)"/>
      <ellipse class="belly" cx="50" cy="64" rx="11" ry="9" clip-path="url(#pet-panda-sit)"/>
      <path class="ln-only" d="${P_SIT}"/>
      <path class="k ln" d="M33 44 q-7.5 11 -1 22 q5.5 2.5 7.5 -2.5 q-1 -9 0 -17z"/>
      <path class="k ln" d="M67 44 q7.5 11 1 22 q-5.5 2.5 -7.5 -2.5 q1 -9 0 -17z"/>
      <ellipse class="k ln" cx="37" cy="72.8" rx="9.6" ry="5.6"/>
      <ellipse class="k ln" cx="63" cy="72.8" rx="9.6" ry="5.6"/>
      ${pandaToes(37)}
      ${pandaToes(63)}
    </g>
  </g>

  <g class="pose pose--loaf">
    <g class="bodybob" style="transform-origin:46px 78px">
      <circle class="w ln" cx="16" cy="62" r="4.6"/>
      <path class="w ln" d="${P_LOAF}"/>
      <path class="k" d="M50 46 L65 46 L68 80 L53 80Z" clip-path="url(#pet-panda-loaf)"/>
      <path class="ln-only" d="${P_LOAF}"/>
      <ellipse class="k ln" cx="28" cy="75" rx="8.5" ry="3.8"/>
      <ellipse class="k ln" cx="72" cy="75" rx="8.5" ry="3.8"/>
    </g>
  </g>

  <g class="head"><g class="headbob">
    <g class="ear ear--l" style="transform-origin:-10px -10px">
      <circle class="k ln" cx="-14.5" cy="-15" r="7.6"/><circle class="ear-in" cx="-14.5" cy="-15" r="3.5"/>
    </g>
    <g class="ear ear--r" style="transform-origin:10px -10px">
      <circle class="k ln" cx="14.5" cy="-15" r="7.6"/><circle class="ear-in" cx="14.5" cy="-15" r="3.5"/>
    </g>
    <path class="w ln" d="M0 -18.5 C12.5 -18.5 21 -11 21.5 -1 C22.5 10 14 18.5 0 18.5 C-14 18.5 -22.5 10 -21.5 -1 C-21 -11 -12.5 -18.5 0 -18.5Z"/>
    <g class="face">
      <ellipse class="muzzle" cx="0" cy="8.4" rx="8.8" ry="6.2"/>
      <ellipse class="k" cx="-8.4" cy="-0.2" rx="6.4" ry="8" transform="rotate(32 -8.4 -0.2)"/>
      <ellipse class="k" cx="8.4" cy="-0.2" rx="6.4" ry="8" transform="rotate(-32 8.4 -0.2)"/>
      <ellipse class="blush" cx="-14.4" cy="8.6" rx="3.9" ry="2.4"/>
      <ellipse class="blush" cx="14.4" cy="8.6" rx="3.9" ry="2.4"/>
      ${eyeSet({
        ex: 8.2,
        ey: -0.4,
        open: pandaEye,
        wide: (x, y) => `<g transform="translate(${x} ${y})"><circle class="eye-w" r="4.5"/><circle class="eye-k" r="1.3"/></g>`,
        lid: "k",
      })}
      ${browSet(8.6, -11.4)}
      <path class="nose" d="M-3 5.5 q3 -1.8 6 0 q-.6 3 -3 3.4 q-2.4 -.4 -3 -3.4z"/>
      <ellipse class="nose-shine" cx="-.9" cy="5.6" rx="1.1" ry=".5"/>
      ${mouths(10.4)}
    </g>
    <path class="sweat ln-thin" d="M19.5 -14 q-3.4 4.6 0 6.6 q3.4 -2 0 -6.6z"/>
  </g></g>

  <g class="prop prop--bamboo">
    <g transform="rotate(-14 67 74)">
      <rect class="bam ln" x="64" y="30" width="6" height="44" rx="3"/>
      <path class="bam-j" d="M64.4 44 h5.2 M64.4 60 h5.2"/>
      <path class="leaf ln" d="M68 33 q9 -7 16 -4 q-7 6 -16 4z"/>
      <path class="leaf ln" d="M66 38 q-6 -8 -13 -6 q4 7 13 6z"/>
    </g>
    <ellipse class="k ln" cx="63" cy="52" rx="6.2" ry="5.2"/>
  </g>
</svg>`,
  };

  /* --- Mochi the cat (90 x 72, feet at y 70) ------------------------------ */

  const catEye = (x, y) =>
    `<g transform="translate(${x} ${y})"><ellipse class="iris ln-thin" rx="3.6" ry="4.4"/><g class="pupil"><ellipse class="eye-k" rx="1.7" ry="3.2"/><circle class="eye-shine" cx="-1.1" cy="-1.8" r="1.1"/><circle class="eye-shine" cx="1" cy="1.4" r=".5"/></g></g>`;

  const C_BODY = "M18 47 C16 39 26 35 38 36 C49 37 60 36 62 45 C64 54 55 58 42 58 C30 58 19 55 18 47Z";
  const catLeg = (o) => leg({ fill: "o", paw: "c", foot: 70, prx: 4.5, pry: 2.1, ...o });

  // Two halves, so the tip follows the base a moment later; each half drawn
  // twice (outline, then fur) with the same moves
  const catTail = () => {
    const base = "M19 43 C11 42 7.5 35 8.5 27";
    const tip = "M8.5 27 C9 19 12.5 14.5 17.5 15.5";
    const layer = (cls) =>
      `<g class="tail-base" style="transform-origin:19px 43px"><path class="${cls}" d="${base}"/>` +
      `<g class="tail-tip" style="transform-origin:8.5px 27px"><path class="${cls}" d="${tip}"/>` +
      (cls === "tail-in" ? `<path class="tail-ring" d="${tip}" pathLength="100"/>` : "") +
      `</g></g>`;
    return `<g class="tail">${layer("tail-out")}${layer("tail-in")}</g>`;
  };

  const simpleTail = (d, origin) =>
    `<g class="tail tail--simple" style="transform-origin:${origin}"><path class="tail-out" d="${d}"/><path class="tail-in" d="${d}"/><path class="tail-ring" d="${d}" pathLength="100"/></g>`;

  const cat = {
    vw: 90,
    vh: 72,
    foot: 70,
    w: 80,
    h: 64,
    svg: `
<svg class="pet__img" viewBox="0 0 90 72" overflow="visible" aria-hidden="true">
  <defs>
    ${shade("pet-cat-fo", "#ffc27a", "#f5a548", "#d9822f")}
    ${shade("pet-cat-fc", "#fffaf0", "#fdebd0", "#efd2a8")}
    <clipPath id="pet-cat-body"><path d="${C_BODY}"/></clipPath>
    <clipPath id="pet-cat-sit"><ellipse cx="45" cy="51" rx="15" ry="17"/></clipPath>
    <clipPath id="pet-cat-loaf"><ellipse cx="42" cy="60" rx="25" ry="10.5"/></clipPath>
  </defs>

  <ellipse class="ground" cx="42" cy="70.2" rx="26" ry="2.2"/>

  <g class="pose pose--stand">
    <g class="far">
      ${catLeg({ cls: "leg--fb", hx: 20.5, hy: 48, knee: 60, top: 46, tw: 10, sw: 6.4 })}
      ${catLeg({ cls: "leg--ff", hx: 48.5, hy: 48, knee: 60, top: 46, tw: 8, sw: 6.2 })}
    </g>
    <g class="bodybob" style="transform-origin:40px 58px">
      ${catTail()}
      <path class="o ln" d="${C_BODY}"/>
      <g clip-path="url(#pet-cat-body)">
        <ellipse class="c" cx="43" cy="58.5" rx="16" ry="6"/>
        <path class="s" d="M27 36.5 q2.6 5 0 10 M35 36 q2.6 5 0 10 M43 36.5 q2.4 4.6 0 9"/>
      </g>
      <path class="ln-only" d="${C_BODY}"/>
    </g>
    ${catLeg({
      cls: "leg--nb",
      hx: 25,
      hy: 49,
      knee: 60.5,
      top: 41,
      tw: 11.5,
      sw: 7,
      extra: `<path class="s" d="M21 47.5 q4 -1.2 7.5 .6 M21 52.5 q4 -1.2 7.5 .6"/>`,
    })}
    ${catLeg({ cls: "leg--nf", hx: 53, hy: 48, knee: 60.5, top: 45, tw: 8.5, sw: 6.6, prx: 4.3, pry: 2 })}
  </g>

  <g class="pose pose--sit">
    ${simpleTail("M57 67 C71 68 76 56 69 46", "57px 67px")}
    <g class="bodybob" style="transform-origin:45px 69px">
      <ellipse class="o ln" cx="45" cy="51" rx="15" ry="17"/>
      <g clip-path="url(#pet-cat-sit)">
        <ellipse class="c" cx="45" cy="52" rx="8.5" ry="12"/>
        <path class="s" d="M31.5 44 q4 1 6 0 M31 50 q4 1 6 0 M58.5 44 q-4 1 -6 0 M59 50 q-4 1 -6 0"/>
      </g>
      <ellipse class="ln-only" cx="45" cy="51" rx="15" ry="17"/>
      <rect class="o ln" x="37" y="53" width="7.5" height="16" rx="3.7"/>
      <rect class="o ln" x="45.5" y="53" width="7.5" height="16" rx="3.7"/>
      <ellipse class="c ln" cx="40.6" cy="68.6" rx="4.6" ry="2.6"/>
      <ellipse class="c ln" cx="49.4" cy="68.6" rx="4.6" ry="2.6"/>
    </g>
  </g>

  <g class="pose pose--loaf">
    ${simpleTail("M20 64 C22 75 55 75 66 67", "20px 64px")}
    <g class="bodybob" style="transform-origin:42px 70px">
      <ellipse class="o ln" cx="42" cy="60" rx="25" ry="10.5"/>
      <g clip-path="url(#pet-cat-loaf)">
        <ellipse class="c" cx="46" cy="69" rx="18" ry="5"/>
        <path class="s" d="M30 50 q2 4 0 8 M38 49.5 q2 4 0 8 M46 50 q2 4 0 7.5"/>
      </g>
      <ellipse class="ln-only" cx="42" cy="60" rx="25" ry="10.5"/>
      <ellipse class="c ln" cx="66" cy="68.6" rx="5" ry="2.6"/>
    </g>
  </g>

  <g class="head"><g class="headbob">
    <g class="ear ear--l" style="transform-origin:-9px -9px">
      <path class="o ln" d="M-15 -3.5 C-15.6 -11 -14.6 -18 -12.6 -21.4 C-9 -18.8 -5.6 -15.6 -2.6 -12.4Z"/>
      <path class="ear-in" d="M-12.5 -7.6 C-12.8 -12 -12.2 -15.6 -11.4 -17.4 C-9.3 -15.8 -7.4 -13.8 -6 -12Z"/>
    </g>
    <g class="ear ear--r" style="transform-origin:9px -9px">
      <path class="o ln" d="M15 -3.5 C15.6 -11 14.6 -18 12.6 -21.4 C9 -18.8 5.6 -15.6 2.6 -12.4Z"/>
      <path class="ear-in" d="M12.5 -7.6 C12.8 -12 12.2 -15.6 11.4 -17.4 C9.3 -15.8 7.4 -13.8 6 -12Z"/>
    </g>
    <path class="o ln" d="M-15.5 1 l-5 1.2 l3.4 1.8 l-3.9 2.5 l5.4 .4z"/>
    <path class="o ln" d="M15.5 1 l5 1.2 l-3.4 1.8 l3.9 2.5 l-5.4 .4z"/>
    <ellipse class="o ln" cx="0" cy="0" rx="17" ry="14.5"/>
    <path class="s" d="M-3.4 -13.6 v4.2 M0 -14.4 v5.2 M3.4 -13.6 v4.2"/>
    <g class="face">
      <ellipse class="c" cx="-3.6" cy="6.8" rx="5.6" ry="4.6"/>
      <ellipse class="c" cx="3.6" cy="6.8" rx="5.6" ry="4.6"/>
      <ellipse class="c" cx="0" cy="9.6" rx="4" ry="3"/>
      <ellipse class="blush" cx="-11.2" cy="5.2" rx="3.1" ry="1.9"/>
      <ellipse class="blush" cx="11.2" cy="5.2" rx="3.1" ry="1.9"/>
      ${eyeSet({
        ex: 6.6,
        ey: -1.4,
        open: catEye,
        wide: (x, y) => `<g transform="translate(${x} ${y})"><ellipse class="iris ln-thin" rx="4.3" ry="5"/><ellipse class="eye-k" rx="1" ry="1.5"/></g>`,
        lid: "o",
      })}
      ${browSet(6.8, -8.4)}
      <path class="nose ln-thin" d="M-2.2 3 h4.4 l-2.2 2.6z"/>
      ${mouths(6)}
      <path class="whisker" d="M-9 4.2 h-9.5 M-9 6.8 l-9 2.1 M9 4.2 h9.5 M9 6.8 l9 2.1"/>
    </g>
    <path class="sweat ln-thin" d="M15.5 -13 q-3.2 4.4 0 6.4 q3.2 -2 0 -6.4z"/>
  </g></g>

  <g class="prop prop--paw">
    <path class="o ln" d="M52 60 q-1 -13 -5.5 -22 q4.5 -3.5 7.6 .6 q2 9.6 1.8 21.4z"/>
    <ellipse class="c ln" cx="49" cy="36.6" rx="3.8" ry="3.1"/>
  </g>

  <g class="prop prop--fish">
    <g transform="translate(68 66)">
      <path class="fish ln" d="M-9 0 q8 -6.5 15 0 q-7 6.5 -15 0z"/>
      <path class="fish ln" d="M5.5 0 l5.5 -4.4 v8.8z"/>
      <circle class="eye-k" cx="-4.6" cy="-.8" r=".9"/>
    </g>
  </g>
</svg>`,
  };

  window.PetArt = { panda, cat };
})();
