import type { CSSProperties } from "react";
import type { EcosystemVariant } from "./variant";

export type { EcosystemVariant };

interface VariantTheme {
  accent: string;
  secondary: string;
  warm: string;
  mirror?: boolean;
  landmark: "stream" | "arch" | "spire" | "vent" | "hollow" | "pond" | "bridge";
}

const VARIANTS: Record<EcosystemVariant, VariantTheme> = {
  arrival: { accent: "#63f5e7", secondary: "#3f9fb8", warm: "#ffbe7a", landmark: "stream" },
  temple: { accent: "#9af2cf", secondary: "#5fae8c", warm: "#ffd08a", landmark: "arch", mirror: true },
  observatory: { accent: "#9fdcff", secondary: "#6d86d8", warm: "#ffd6a0", landmark: "spire" },
  forge: { accent: "#5cf0c2", secondary: "#c97a4c", warm: "#ffab5e", landmark: "vent" },
  vault: { accent: "#69ffd0", secondary: "#3f9b94", warm: "#ffd17c", landmark: "hollow", mirror: true },
  sanctuary: { accent: "#c4f7d2", secondary: "#79b995", warm: "#ffe2aa", landmark: "pond" },
  nexus: { accent: "#7decf7", secondary: "#7386e4", warm: "#ffb3ce", landmark: "bridge", mirror: true },
};

function makeRandom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

const range = (count: number) => Array.from({ length: count }, (_, index) => index);
const idFor = (prefix: string) => (name: string) => prefix + "-" + name;

const STARS = (() => {
  const random = makeRandom(9182);
  return range(30).map(() => ({
    x: Math.round(random() * 1600),
    y: Math.round(random() * 520),
    r: random() > 0.86 ? 1.7 : random() > 0.5 ? 1.05 : 0.65,
    o: 0.14 + random() * 0.46,
  }));
})();

const FAR_TREES = [
  { x: 92, base: 790, h: 300, w: 44, o: 0.5 },
  { x: 232, base: 812, h: 220, w: 30, o: 0.36 },
  { x: 402, base: 780, h: 360, w: 52, o: 0.5 },
  { x: 556, base: 806, h: 268, w: 34, o: 0.4 },
  { x: 716, base: 792, h: 342, w: 48, o: 0.44 },
  { x: 918, base: 800, h: 260, w: 32, o: 0.34 },
  { x: 1368, base: 798, h: 330, w: 46, o: 0.46 },
  { x: 1516, base: 786, h: 390, w: 54, o: 0.5 },
];

const CANOPY = [
  { x: 606, y: 476, s: 0.82, r: -8, tone: "var(--eco-canopy-deep)", back: true },
  { x: 760, y: 420, s: 1.04, r: -5, tone: "var(--eco-canopy-mid)", back: true },
  { x: 922, y: 356, s: 1.18, r: 2, tone: "var(--eco-canopy-mid)", back: true },
  { x: 1096, y: 320, s: 1.3, r: 4, tone: "var(--eco-canopy-deep)", back: true },
  { x: 1272, y: 368, s: 1.14, r: 7, tone: "var(--eco-canopy-mid)", back: true },
  { x: 1442, y: 428, s: 1.0, r: 11, tone: "var(--eco-canopy-deep)", back: true },
  { x: 682, y: 386, s: 0.74, r: -2, tone: "var(--eco-canopy-lit)", back: false },
  { x: 842, y: 320, s: 0.94, r: -4, tone: "var(--eco-canopy-lit)", back: false },
  { x: 1006, y: 384, s: 1.06, r: 3, tone: "var(--eco-canopy-lit)", back: false },
  { x: 1178, y: 286, s: 1.08, r: 5, tone: "var(--eco-canopy-lit)", back: false },
  { x: 1352, y: 338, s: 0.96, r: 8, tone: "var(--eco-canopy-mid)", back: false },
  { x: 1508, y: 390, s: 0.84, r: 10, tone: "var(--eco-canopy-deep)", back: false },
  { x: 1052, y: 446, s: 0.8, r: -1, tone: "var(--eco-canopy-deep)", back: false },
];

const GROUND_GLOWS = (() => {
  const random = makeRandom(4471);
  return range(40).map(() => ({
    x: 210 + random() * 1260,
    y: 796 + random() * 190,
    r: 1.2 + random() * 3.2,
    o: 0.28 + random() * 0.55,
  }));
})();

function LeafDefs({ prefix }: { prefix: string }) {
  const id = idFor(prefix);
  return (
    <>
      <g id={id("leaf-long")}>
        <path d="M2 13C18 3.5 50 -1 98 13C58 27 20 24 2 13Z" fill="currentColor" />
        <path d="M5 13C34 10 64 10 94 13" fill="none" stroke="var(--eco-leaf-vein)" strokeWidth="1.1" opacity="0.55" />
        <path d="M26 10.4C35 8.5 46 8.6 58 10.4M42 9C53 7.6 65 8.2 76 10.6" fill="none" stroke="var(--eco-leaf-vein)" strokeWidth="0.7" opacity="0.36" />
        <path d="M2 13C18 3.5 50 -1 98 13" fill="none" stroke="var(--eco-leaf-edge)" strokeWidth="0.9" opacity="0.55" />
      </g>

      <g id={id("leaf-broad")}>
        <path d="M65 104C48 84 12 66 6 38C1 18 18 4 40 8C53 10 61 18 65 28C70 16 79 8 92 8C114 5 130 20 124 40C117 68 82 84 65 104Z" fill="currentColor" />
        <path d="M65 100C60 74 52 48 40 24M65 100C70 74 78 50 91 26M64 76C48 64 32 54 20 46M67 76C82 64 98 56 110 50" fill="none" stroke="var(--eco-leaf-vein)" strokeWidth="1.5" opacity="0.42" strokeLinecap="round" />
        <path d="M65 104C48 84 12 66 6 38C1 18 18 4 40 8C53 10 61 18 65 28C70 16 79 8 92 8C114 5 130 20 124 40C117 68 82 84 65 104Z" fill="none" stroke="var(--eco-leaf-edge)" strokeWidth="1.1" opacity="0.5" />
      </g>

      <g id={id("leaf-oval")}>
        <path d="M0 2C-32 -24 -27 -72 0 -98C27 -72 32 -24 0 2Z" fill="currentColor" />
        <path d="M0 -2L0 -90M0 -30C-11 -39 -19 -51 -24 -64M0 -30C11 -39 19 -51 24 -64M0 -58C-7 -64 -12 -72 -15 -82M0 -58C7 -64 12 -72 15 -82" fill="none" stroke="var(--eco-leaf-vein)" strokeWidth="1.2" opacity="0.45" strokeLinecap="round" />
        <path d="M0 2C-32 -24 -27 -72 0 -98C27 -72 32 -24 0 2Z" fill="none" stroke="var(--eco-leaf-edge)" strokeWidth="0.9" opacity="0.42" />
      </g>

      <g id={id("leaf-oval-dark")}>
        <path d="M0 2C-32 -24 -27 -72 0 -98C27 -72 32 -24 0 2Z" fill="currentColor" />
        <path d="M0 -2L0 -90M0 -34C-10 -42 -17 -52 -22 -64M0 -34C10 -42 17 -52 22 -64" fill="none" stroke="var(--eco-leaf-vein)" strokeWidth="1" opacity="0.28" strokeLinecap="round" />
      </g>

      <g id={id("fern")}>
        <path d="M2 24C34 19 72 18 138 10" fill="none" stroke="var(--eco-leaf-stem)" strokeWidth="2.2" strokeLinecap="round" />
        {range(11).map((index) => {
          const t = index / 10;
          const x = 10 + t * 118;
          const y = 22 - t * 11;
          const len = 5 + (1 - Math.abs(t - 0.4)) * 17;
          return (
            <g key={index} opacity={0.9 - t * 0.28}>
              <path
                d={"M" + x + " " + y + "C" + (x + 5) + " " + (y - len * 0.58) + " " + (x + 13) + " " + (y - len * 0.7) + " " + (x + 18) + " " + (y - len) + "M" + x + " " + y + "C" + (x + 7) + " " + (y + len * 0.5) + " " + (x + 15) + " " + (y + len * 0.48) + " " + (x + 20) + " " + (y + len * 0.74)}
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2 - t * 0.8}
                strokeLinecap="round"
              />
            </g>
          );
        })}
      </g>

      <g id={id("flower-cup")}>
        <ellipse cx="48" cy="52" rx="34" ry="18" fill={"url(#" + id("petal-glow") + ")"} opacity="0.5" />
        {range(6).map((index) => {
          const angle = -158 + index * 26;
          return (
            <path
              key={index}
              d="M48 66C37 52 28 38 32 24C36 12 48 12 51 25C54 36 52 51 48 66Z"
              transform={"rotate(" + angle + " 48 66)"}
              fill={"url(#" + id("petal") + ")"}
              stroke="var(--eco-petal-edge)"
              strokeWidth="0.8"
            />
          );
        })}
        <circle cx="48" cy="57" r="7.5" fill="var(--eco-petal-core)" />
        <circle cx="48" cy="57" r="12" fill={"url(#" + id("flower-glow") + ")"} />
        {range(5).map((index) => (
          <circle key={index} cx={43 + (index % 3) * 4.6} cy={54 + Math.floor(index / 3) * 5} r="1.5" fill="var(--eco-spark)" opacity="0.9" />
        ))}
      </g>

      <g id={id("flower-star")}>
        <ellipse cx="40" cy="44" rx="34" ry="20" fill={"url(#" + id("petal-glow") + ")"} opacity="0.42" />
        {range(5).map((index) => (
          <path
            key={index}
            d="M40 54C27 48 16 34 18 19C19 10 27 6 33 13C40 22 43 40 40 54Z"
            transform={"rotate(" + (index * 72 - 18) + " 40 52)"}
            fill={"url(#" + id("petal") + ")"}
            opacity={0.7}
            stroke="var(--eco-petal-edge)"
            strokeWidth="0.7"
          />
        ))}
        {range(5).map((index) => (
          <path
            key={"stamen" + index}
            d={"M40 52C" + (40 + (index % 2 === 0 ? 18 : -18)) + " 46 " + (40 + (index % 2 === 0 ? 26 : -26)) + " 38 " + (40 + (index % 2 === 0 ? 31 : -31)) + " 28"}
            stroke="var(--eco-petal-core)"
            strokeWidth="0.9"
            fill="none"
            opacity="0.6"
          />
        ))}
        <circle cx="40" cy="52" r="7" fill="var(--eco-violet)" opacity="0.85" />
        <circle cx="40" cy="52" r="3.4" fill="var(--eco-petal-core)" />
        <circle cx="40" cy="52" r="18" fill={"url(#" + id("flower-glow") + ")"} />
        {range(7).map((index) => {
          const a = (index / 7) * Math.PI * 2;
          return <circle key={"spark" + index} cx={40 + Math.cos(a) * 12} cy={52 + Math.sin(a) * 12} r="1.2" fill="var(--eco-spark)" opacity="0.85" />;
        })}
      </g>

      <g id={id("mushroom")}>
        <path d="M31 38C28 48 28 58 29 70C30 74 34 74 35 70C36 58 36 48 33 38Z" fill="var(--eco-bark-light)" opacity="0.85" />
        <path d="M4 36C6 20 19 8 33 8C48 8 60 20 62 36C49 43 17 43 4 36Z" fill={"url(#" + id("cap") + ")"} stroke="var(--eco-cap-edge)" strokeWidth="0.9" />
        <path d="M12 33C22 37 42 38 53 32M20 23C28 28 41 28 48 23" fill="none" stroke="var(--eco-cap-ridge)" strokeWidth="0.8" opacity="0.5" />
        {range(7).map((index) => (
          <circle key={index} cx={12 + index * 7.2} cy={25 + (index % 3) * 4.6} r={1 + (index % 2) * 0.8} fill="var(--eco-cap-glow)" opacity={0.5 + (index % 3) * 0.16} />
        ))}
        <ellipse cx="33" cy="38" rx="17" ry="5" fill={"url(#" + id("mushroom-glow") + ")"} opacity="0.55" />
      </g>
    </>
  );
}

function FlowerDefs({ prefix }: { prefix: string }) {
  const id = idFor(prefix);
  return (
    <>
      <linearGradient id={id("petal")} x1="0" y1="1" x2="0.3" y2="0">
        <stop offset="0%" stopColor="var(--eco-petal)" />
        <stop offset="42%" stopColor="var(--eco-petal-tip)" />
        <stop offset="100%" stopColor="var(--eco-petal-core)" />
      </linearGradient>
      <radialGradient id={id("petal-glow")} cx="50%" cy="62%" r="55%">
        <stop offset="0%" stopColor="var(--eco-accent)" stopOpacity="0.34" />
        <stop offset="100%" stopColor="var(--eco-accent)" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id("flower-glow")} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="var(--eco-glow-bright)" stopOpacity="0.95" />
        <stop offset="34%" stopColor="var(--eco-accent)" stopOpacity="0.5" />
        <stop offset="100%" stopColor="var(--eco-accent)" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={id("cap")} x1="0" y1="1" x2="0.4" y2="0">
        <stop offset="0%" stopColor="var(--eco-cap-low)" />
        <stop offset="58%" stopColor="var(--eco-cap)" />
        <stop offset="100%" stopColor="var(--eco-cap-high)" />
      </linearGradient>
      <radialGradient id={id("mushroom-glow")} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="var(--eco-cap-glow)" stopOpacity="0.55" />
        <stop offset="100%" stopColor="var(--eco-cap-glow)" stopOpacity="0" />
      </radialGradient>
    </>
  );
}

function AtmosphereDefs({ prefix }: { prefix: string }) {
  const id = idFor(prefix);
  return (
    <>
      <radialGradient id={id("glow")} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="var(--eco-accent)" stopOpacity="0.5" />
        <stop offset="42%" stopColor="var(--eco-accent)" stopOpacity="0.16" />
        <stop offset="100%" stopColor="var(--eco-accent)" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id("glow-warm")} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="var(--eco-warm)" stopOpacity="0.34" />
        <stop offset="100%" stopColor="var(--eco-warm)" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={id("vignette")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#020a08" stopOpacity="0.55" />
        <stop offset="22%" stopColor="#020a08" stopOpacity="0" />
        <stop offset="72%" stopColor="#020a08" stopOpacity="0" />
        <stop offset="100%" stopColor="#020a08" stopOpacity="0.62" />
      </linearGradient>
    </>
  );
}

function Sky({ prefix }: { prefix: string }) {
  const u = (name: string) => "url(#" + prefix + "-" + name + ")";
  return (
    <g className="eco-sky">
      <rect width="1600" height="1000" fill={u("sky")} />
      <ellipse cx="1110" cy="236" rx="560" ry="300" fill={u("aurora")} opacity="0.72" />
      <ellipse cx="452" cy="128" rx="440" ry="230" fill={u("aurora-cool")} opacity="0.46" />
      <ellipse cx="1010" cy="366" rx="420" ry="200" fill={u("aurora")} opacity="0.28" />
      <ellipse cx="930" cy="706" rx="780" ry="350" fill={u("valley")} opacity="0.66" />
      <g fill="var(--eco-star)">
        {STARS.map((star, index) => (
          <circle key={index} cx={star.x} cy={star.y} r={star.r} opacity={star.o} />
        ))}
      </g>
      <path d="M-40 0C120 54 210 24 326 64C420 96 430 42 540 34C650 26 690 88 800 70C930 50 960 8 1080 24C1200 40 1260 92 1380 70C1490 50 1560 12 1640 40L1640 -40L-40 -40Z" fill="var(--eco-canopy-deep)" opacity="0.24" />
    </g>
  );
}

function FarTree({ tree }: { tree: (typeof FAR_TREES)[number] }) {
  const sx = tree.w / 44;
  const sy = tree.h / 300;
  return (
    <g opacity={tree.o} transform={"translate(" + tree.x + " " + tree.base + ") scale(" + sx + " " + sy + ")"}>
      <path d="M-15 0C-12 -100 -20 -190 -6 -270C0 -296 10 -296 14 -270C24 -196 18 -100 20 0Z" fill="var(--eco-far-tree)" />
      <path d="M-140 -258C-118 -300 -62 -318 -8 -296C30 -324 100 -312 138 -268C154 -248 146 -230 120 -226C74 -248 28 -244 -10 -226C-64 -244 -112 -242 -140 -258Z" fill="var(--eco-far-tree)" />
      {range(3).map((index) => (
        <path key={index} d={"M" + (-74 + index * 32) + " -232C" + (-70 + index * 32) + " -190 " + (-64 + index * 32) + " -150 " + (-58 + index * 32) + " -112"} stroke="var(--eco-far-tree)" strokeWidth="1.4" fill="none" opacity="0.7" />
      ))}
    </g>
  );
}

function FarLayer({ prefix }: { prefix: string }) {
  const u = (name: string) => "url(#" + prefix + "-" + name + ")";
  return (
    <g className="eco-far">
      <path d="M0 720L0 494L64 470L104 528L156 500L214 574L286 552L336 620L410 590L468 664L560 640L640 706L742 676L826 722L922 690L1024 730L1142 700L1240 736L1350 704L1450 742L1540 716L1600 744L1600 800L0 800Z" fill={u("ridge")} />
      <path d="M0 800L0 610L86 582L132 634L196 606L268 668L344 642L418 700L512 678L596 724L700 700L790 742L900 714L1010 754L1120 726L1240 760L1370 730L1478 766L1600 738L1600 820L0 820Z" fill="var(--eco-far-2)" opacity="0.72" />
      <g opacity="0.78">
        {FAR_TREES.map((tree) => (
          <FarTree key={tree.x} tree={tree} />
        ))}
      </g>
      <path d="M0 480C36 520 58 610 46 760C70 840 72 920 58 1000L0 1000Z" fill="var(--eco-cliff)" opacity="0.9" />
      <path d="M1600 440C1560 500 1568 592 1592 688C1572 780 1582 900 1600 1000L1640 1000L1640 440Z" fill="var(--eco-cliff)" opacity="0.9" />
      <path d="M40 640C44 560 74 508 122 486L140 500C96 540 72 596 66 664Z" fill="var(--eco-cliff-lit)" opacity="0.4" />
      <path d="M702 720L710 732L716 720L712 650L706 630Z" fill={u("waterfall")} opacity="0.5" />
      <rect x="0" y="620" width="1600" height="240" fill={u("far-mist")} opacity="0.62" />
    </g>
  );
}

function Rocks({ prefix }: { prefix: string }) {
  const u = (name: string) => "url(#" + prefix + "-" + name + ")";
  const rock = (x: number, y: number, s: number, flip = false) => (
    <g key={x} transform={"translate(" + x + " " + y + ") scale(" + (flip ? -s : s) + " " + s + ")"}>
      <path d="M-86 14C-78 -20 -48 -42 -10 -38C24 -46 64 -30 82 -4C92 12 80 30 54 34C18 40 -52 38 -86 14Z" fill={u("rock")} />
      <path d="M-62 -8C-34 -30 20 -34 56 -14C34 -8 4 -6 -20 -8C-38 -8 -52 -12 -62 -8Z" fill="var(--eco-rock-lit)" opacity="0.32" />
      <path d="M-74 8C-40 22 8 24 42 18M-46 -20C-24 -12 2 -10 26 -16" stroke="var(--eco-rock-line)" strokeWidth="1.1" fill="none" opacity="0.36" />
      {range(5).map((index) => (
        <path key={index} d={"M" + (-58 + index * 24) + " " + (-2 + (index % 2) * 9) + "C" + (-54 + index * 24) + " " + (-10 + (index % 2) * 9) + " " + (-44 + index * 24) + " " + (-12 + (index % 2) * 9) + " " + (-38 + index * 24) + " " + (-4 + (index % 2) * 9)} stroke="var(--eco-moss-lit)" strokeWidth="2.4" strokeLinecap="round" fill="none" opacity={0.24 + (index % 3) * 0.12} />
      ))}
    </g>
  );
  return (
    <g className="eco-rocks">
      {rock(182, 902, 1.15)}
      {rock(520, 948, 0.92, true)}
      {rock(1012, 946, 1.05)}
      {rock(1372, 922, 1.24, true)}
      {rock(742, 978, 0.72)}
    </g>
  );
}

function LotusLeaf({ x, y, s, r = 0 }: { x: number; y: number; s: number; r?: number }) {
  return (
    <g transform={"translate(" + x + " " + y + ") rotate(" + r + ") scale(" + s + ")"} className="eco-lotus">
      <ellipse cx="0" cy="14" rx="138" ry="58" fill="url(#eco-s-glow)" opacity="0.4" />
      <ellipse cx="0" cy="0" rx="108" ry="74" fill="url(#eco-s-lotus)" stroke="var(--eco-rim)" strokeWidth="1.6" opacity="0.92" />
      {range(16).map((index) => {
        const angle = (index / 16) * Math.PI * 2;
        return (
          <path
            key={index}
            d={"M0 0L" + (Math.cos(angle) * 100).toFixed(1) + " " + (Math.sin(angle) * 68).toFixed(1)}
            stroke="var(--eco-lotus-vein)"
            strokeWidth="1.1"
            opacity={0.4 + (index % 3) * 0.12}
          />
        );
      })}
      <ellipse cx="0" cy="0" rx="42" ry="28" fill="none" stroke="var(--eco-water-shine)" strokeWidth="1" opacity="0.35" />
      <path d="M0 0L-14 -70L14 -70Z" fill="var(--eco-water-low)" opacity="0.9" />
      <ellipse cx="0" cy="0" rx="108" ry="74" fill="none" stroke="var(--eco-lotus-rim)" strokeWidth="2.2" opacity="0.8" />
      <circle cx="-32" cy="-18" r="3.4" fill="var(--eco-spark)" opacity="0.8" />
    </g>
  );
}

function Stream({ prefix }: { prefix: string }) {
  const u = (name: string) => "url(#" + prefix + "-" + name + ")";
  return (
    <g className="eco-stream">
      <path d="M560 1014C610 972 622 936 692 900C756 866 852 858 922 820L1004 828C932 878 846 888 796 926C752 960 796 988 764 1014Z" fill="var(--eco-ground-deep)" opacity="0.85" />
      <path d="M604 1012C646 970 650 936 718 900C780 868 868 858 934 824L986 832C918 876 838 886 794 922C756 956 800 982 776 1012Z" fill={u("water")} />
      <path d="M812 848C842 876 862 904 896 922C928 940 966 944 1004 932L1004 1014L752 1014C780 968 792 916 812 848Z" fill="var(--eco-ground-deep)" opacity="0.96" />
      <path d="M812 848C846 878 872 906 904 924C930 938 962 942 990 936" stroke="var(--eco-moss)" strokeWidth="3" fill="none" opacity="0.45" />
      <path d="M632 1002C668 964 672 934 736 900C792 872 868 862 928 834" stroke="var(--eco-water-lit)" strokeWidth="4.2" fill="none" opacity="0.8" />
      <path d="M664 1008C696 972 700 946 760 918C804 898 858 886 900 864" stroke="var(--eco-water-shine)" strokeWidth="1.5" fill="none" opacity="0.62" />
      <path d="M704 988C734 962 742 944 786 926M746 958C776 940 808 930 842 916M820 886C850 872 882 864 910 850" stroke="var(--eco-water-shine)" strokeWidth="1" fill="none" opacity="0.42" />
      {range(11).map((index) => (
        <ellipse key={index} cx={640 + index * 32} cy={986 - index * 14} rx={16 + (index % 4) * 7} ry={1.4 + (index % 3) * 0.6} fill="var(--eco-water-lit)" opacity={0.2 + (index % 3) * 0.12} />
      ))}
      <ellipse cx="714" cy="916" rx="252" ry="118" fill={u("water")} opacity="0.46" />
      <ellipse cx="714" cy="916" rx="252" ry="118" fill="none" stroke="var(--eco-water-lit)" strokeWidth="1.4" opacity="0.3" />
      <ellipse cx="714" cy="916" rx="200" ry="92" fill={u("glow")} opacity="0.24" />
      {range(4).map((index) => (
        <ellipse key={"ripple" + index} cx="714" cy="916" rx={76 + index * 48} ry={32 + index * 21} fill="none" stroke="var(--eco-water-shine)" strokeWidth="0.9" opacity={0.32 - index * 0.06} />
      ))}
      <LotusLeaf x={690} y={874} s={0.76} r={-8} />
      <LotusLeaf x={808} y={898} s={0.62} r={14} />
      <LotusLeaf x={600} y={926} s={0.5} r={-22} />
      <g opacity="0.85">
        <circle cx="702" cy="948" r="2.2" fill="var(--eco-spark)" />
        <circle cx="748" cy="928" r="1.5" fill="var(--eco-spark)" />
        <circle cx="826" cy="892" r="1.8" fill="var(--eco-spark)" />
        <circle cx="884" cy="872" r="1.4" fill="var(--eco-spark)" />
      </g>
    </g>
  );
}

function Root({ d, highlight }: { d: string; highlight: string }) {
  return (
    <g>
      <path d={d} fill="url(#eco-s-bark)" />
      <path d={d} fill="url(#eco-s-bark-grain)" opacity="0.4" />
      <path d={highlight} stroke="var(--eco-bark-high)" strokeWidth="2" fill="none" opacity="0.42" strokeLinecap="round" />
    </g>
  );
}

function HeroTrunk() {
  return (
    <g className="eco-hero-trunk">
      <path d="M1042 1014C1024 918 1010 824 1008 736C1006 658 990 582 956 520C938 488 950 456 982 450C1018 442 1056 464 1068 498C1098 562 1114 646 1122 736C1132 830 1158 926 1194 1014Z" fill="url(#eco-s-bark)" />
      <path d="M1042 1014C1024 918 1010 824 1008 736C1006 658 990 582 956 520C938 488 950 456 982 450C1018 442 1056 464 1068 498C1098 562 1114 646 1122 736C1132 830 1158 926 1194 1014Z" fill="url(#eco-s-bark-grain)" opacity="0.5" />
      <path d="M976 462C966 536 978 626 992 712C1006 812 1026 918 1044 1010" stroke="var(--eco-bark-light)" strokeWidth="2.2" fill="none" opacity="0.35" />
      <path d="M1042 1014C1024 918 1010 824 1008 736C1006 658 990 582 956 520C938 488 950 456 982 450" stroke="var(--eco-bark-light)" strokeWidth="3.4" fill="none" opacity="0.6" />
      <path d="M958 520C948 474 966 446 992 446" stroke="var(--eco-rim)" strokeWidth="1.4" fill="none" opacity="0.4" />
      <path d="M1194 1014C1170 916 1144 824 1132 744C1122 680 1110 620 1088 566" stroke="var(--eco-bark-high)" strokeWidth="2.6" fill="none" opacity="0.3" />
      <path d="M926 1014C940 964 966 930 1010 908C984 946 972 980 968 1014Z" fill="url(#eco-s-bark)" />
      <path d="M926 1014C946 968 970 938 1006 916" stroke="var(--eco-bark-light)" strokeWidth="2" fill="none" opacity="0.32" />
      <path d="M1228 1014C1206 970 1176 940 1136 918C1162 954 1178 984 1184 1014Z" fill="url(#eco-s-bark)" />
      <path d="M1038 482C1048 574 1060 668 1072 760C1086 858 1104 946 1122 1014" stroke="var(--eco-bark-groove)" strokeWidth="5" fill="none" opacity="0.45" />
      <path d="M1092 496C1102 584 1112 680 1122 770" stroke="var(--eco-bark-high)" strokeWidth="2" fill="none" opacity="0.3" />
      {range(11).map((index) => {
        const t = index / 10;
        return (
          <path key={index} d={"M" + (972 + t * 168) + " " + (500 + (index % 3) * 16) + "C" + (966 + t * 160) + " " + (622 + (index % 4) * 18) + " " + (990 + t * 150) + " " + (760 + (index % 5) * 12) + " " + (1004 + t * 142) + " " + (924 + (index % 3) * 18)} stroke="var(--eco-bark-groove)" strokeWidth={1.1 + (index % 3) * 0.8} fill="none" opacity={0.2 + (index % 3) * 0.1} />
        );
      })}
      <g className="eco-bark-knots">
        <ellipse cx="1032" cy="690" rx="19" ry="34" fill="var(--eco-bark-deep)" opacity="0.75" />
        <path d="M1016 690C1020 668 1044 668 1048 690C1044 714 1020 714 1016 690Z" fill="var(--eco-hollow)" />
        <path d="M1016 690C1022 714 1042 714 1048 690" stroke="var(--eco-bark-high)" strokeWidth="1.5" fill="none" opacity="0.5" />
        <ellipse cx="1088" cy="814" rx="12" ry="22" fill="var(--eco-bark-deep)" opacity="0.7" />
      </g>
      <Root d="M1050 900C986 916 922 946 852 1008L960 1014C1004 984 1044 966 1088 958Z" highlight="M1040 912C986 930 934 958 888 996" />
      <Root d="M1124 906C1190 924 1262 952 1342 1010L1232 1014C1180 986 1138 968 1108 958Z" highlight="M1134 918C1190 938 1250 968 1300 998" />
      <Root d="M1018 948C966 966 916 988 868 1014L944 1014C984 994 1018 982 1054 976Z" highlight="M1012 958C970 974 934 992 900 1010" />
      <Root d="M1148 948C1206 966 1260 988 1312 1014L1238 1014C1194 992 1158 980 1118 974Z" highlight="M1156 958C1204 976 1246 996 1282 1010" />
      <path d="M988 954C998 1002 1010 1040 1024 1064M1114 964C1106 1010 1098 1044 1088 1068" stroke="var(--eco-bark)" strokeWidth="18" fill="none" strokeLinecap="round" opacity="0.85" />
      <g className="eco-moss" opacity="0.85">
        <path d="M966 590C956 642 962 700 982 742C1010 732 1034 708 1042 670C1026 624 1004 598 966 590Z" fill="var(--eco-moss)" opacity="0.5" />
        <path d="M1016 536C1006 568 1010 604 1028 634C1054 624 1072 602 1074 572C1060 544 1042 530 1016 536Z" fill="var(--eco-moss-lit)" opacity="0.3" />
        <path d="M1052 810C1040 846 1044 878 1058 902C1082 894 1098 872 1102 846C1092 820 1076 808 1052 810Z" fill="var(--eco-moss-lit)" opacity="0.22" />
      </g>
      <g opacity="0.8">
        <use href="#eco-s-fern" transform="translate(984 628) rotate(24) scale(0.56)" style={{ color: "var(--eco-leaf-dark)" }} />
        <use href="#eco-s-fern" transform="translate(1044 776) rotate(146) scale(0.48)" style={{ color: "var(--eco-leaf-mid)" }} />
        <use href="#eco-s-fern" transform="translate(1114 890) rotate(196) scale(0.42)" style={{ color: "var(--eco-leaf-dark)" }} />
      </g>
      <g className="eco-trunk-vines">
        <path d="M1004 520C992 604 1014 680 1002 760C992 832 1008 902 998 986" stroke="var(--eco-vine)" strokeWidth="1.6" fill="none" opacity="0.55" />
        <path d="M1112 560C1122 638 1104 704 1116 780C1126 844 1112 908 1120 972" stroke="var(--eco-vine)" strokeWidth="1.3" fill="none" opacity="0.45" />
        {range(6).map((index) => (
          <use key={index} href="#eco-s-leaf-oval" transform={"translate(" + (1000 + (index % 2) * 118) + " " + (566 + index * 66) + ") rotate(" + (index % 2 === 0 ? 72 : -68) + ") scale(0.22)"} style={{ color: "var(--eco-leaf-dark)" }} opacity="0.7" />
        ))}
      </g>
      <g className="eco-trunk-glow">
        <ellipse cx="1080" cy="986" rx="120" ry="42" fill="url(#eco-s-glow)" opacity="0.3" />
        <g transform="translate(1002 950) scale(0.8)">
          <use href="#eco-s-mushroom" />
        </g>
        <g transform="translate(1146 968) scale(0.56)">
          <use href="#eco-s-mushroom" />
        </g>
        <g transform="translate(1064 934) scale(0.42)">
          <use href="#eco-s-flower-star" />
        </g>
      </g>
    </g>
  );
}

function UnderstoryPlant({ x, y, s, rot, kind, seed }: { x: number; y: number; s: number; rot: number; kind: "fern" | "broad" | "pitcher"; seed: number }) {
  const random = makeRandom(seed);
  if (kind === "fern") {
    return (
      <g transform={"translate(" + x + " " + y + ") rotate(" + rot + ") scale(" + s + ")"} className="eco-plant">
        {range(7).map((index) => {
          const angle = -66 + index * 22 + (random() - 0.5) * 8;
          return (
            <use key={index} href="#eco-s-fern" transform={"rotate(" + angle + ") scale(" + (0.78 + random() * 0.44) + ")"} style={{ color: index % 3 === 0 ? "var(--eco-leaf-mid)" : "var(--eco-leaf-dark)" }} opacity={0.72 + random() * 0.24} />
          );
        })}
      </g>
    );
  }
  if (kind === "broad") {
    return (
      <g transform={"translate(" + x + " " + y + ") rotate(" + rot + ") scale(" + s + ")"} className="eco-plant">
        {range(5).map((index) => {
          const angle = -36 + index * 18 + (random() - 0.5) * 10;
          const length = 0.64 + random() * 0.44;
          return (
            <g key={index} transform={"rotate(" + angle + ") scale(" + length + ")"}>
              <path d="M0 0C6 -26 10 -52 6 -76" stroke="var(--eco-leaf-stem)" strokeWidth="2.4" fill="none" />
              <use href="#eco-s-leaf-broad" transform="translate(4 -64) rotate(-8) scale(0.5)" style={{ color: index % 2 === 0 ? "var(--eco-leaf-mid)" : "var(--eco-leaf)" }} />
            </g>
          );
        })}
      </g>
    );
  }
  return (
    <g transform={"translate(" + x + " " + y + ") rotate(" + rot + ") scale(" + s + ")"} className="eco-plant">
      {range(3).map((index) => {
        const px = -26 + index * 26;
        const py = -index * 12;
        return (
          <g key={index} transform={"translate(" + px + " " + py + ") scale(" + (0.7 + random() * 0.35) + ")"}>
            <path d="M0 0C-10 -26 -8 -50 0 -64C8 -50 10 -26 0 0Z" fill="url(#eco-s-pitcher)" stroke="var(--eco-pitcher-edge)" strokeWidth="1" />
            <ellipse cx="0" cy="-62" rx="9" ry="4" fill="var(--eco-pitcher-rim)" opacity="0.72" />
            <path d="M9 -64C14 -54 14 -44 8 -38" fill="none" stroke="var(--eco-pitcher-edge)" strokeWidth="1.1" opacity="0.6" />
            <path d="M-3 -52C-5 -38 -4 -24 0 -12" stroke="var(--eco-pitcher-vein)" strokeWidth="0.8" fill="none" opacity="0.6" />
            <ellipse cx="0" cy="-62" rx="8" ry="3" fill="url(#eco-s-glow)" opacity="0.58" />
          </g>
        );
      })}
    </g>
  );
}

function StaticFlora() {
  return (
    <g className="eco-flora">
      <UnderstoryPlant x={286} y={932} s={1.12} rot={-3} kind="fern" seed={1201} />
      <UnderstoryPlant x={604} y={988} s={0.92} rot={2} kind="fern" seed={8821} />
      <UnderstoryPlant x={1418} y={982} s={1.08} rot={4} kind="fern" seed={7712} />
      <UnderstoryPlant x={930} y={1018} s={0.8} rot={-6} kind="fern" seed={3104} />
      <UnderstoryPlant x={1258} y={1016} s={0.72} rot={7} kind="fern" seed={4471} />
      <UnderstoryPlant x={188} y={880} s={1.04} rot={-6} kind="broad" seed={5510} />
      <UnderstoryPlant x={1508} y={876} s={0.98} rot={8} kind="broad" seed={2190} />
      <UnderstoryPlant x={520} y={952} s={0.86} rot={-4} kind="pitcher" seed={6601} />
      <UnderstoryPlant x={1378} y={926} s={0.84} rot={5} kind="pitcher" seed={9902} />
      <UnderstoryPlant x={980} y={994} s={0.7} rot={-2} kind="pitcher" seed={7781} />

      <GlowBloom x={1262} y={934} s={1.6} tilt={-3} />
      <GlowBloom x={788} y={972} s={1.25} tilt={4} />
      <GlowBloom x={1424} y={892} s={0.94} tilt={6} />
      <GlowBloom x={706} y={1002} s={0.86} tilt={-6} />
      <GlowBloom x={1314} y={992} s={1.0} warm tilt={3} />
      <GlowBloom x={802} y={1018} s={0.66} warm tilt={-4} />

      <g transform="translate(1004 966) scale(0.7)" className="eco-flower-group eco-glow-b">
        <use href="#eco-s-flower-star" />
      </g>
      <g transform="translate(1462 950) scale(0.62)" className="eco-flower-group eco-glow-a">
        <use href="#eco-s-flower-star" />
      </g>
      <g transform="translate(668 1012) scale(0.54)" className="eco-flower-group eco-glow-c">
        <use href="#eco-s-flower-star" />
      </g>

      <g className="eco-mushrooms">
        <g transform="translate(632 972) scale(0.8)">
          <use href="#eco-s-mushroom" />
        </g>
        <g transform="translate(670 986) scale(0.5)">
          <use href="#eco-s-mushroom" />
        </g>
        <g transform="translate(1248 978) scale(0.66)">
          <use href="#eco-s-mushroom" />
        </g>
        <g transform="translate(1286 992) scale(0.44)">
          <use href="#eco-s-mushroom" />
        </g>
      </g>
      {GROUND_GLOWS.map((glow, index) => (
        <circle key={index} cx={glow.x} cy={glow.y} r={glow.r} fill="var(--eco-accent)" opacity={glow.o} />
      ))}
      <g opacity="0.6">
        <ellipse cx="520" cy="942" rx="58" ry="18" fill="url(#eco-s-glow)" />
        <ellipse cx="1298" cy="900" rx="52" ry="16" fill="url(#eco-s-glow)" />
        <ellipse cx="856" cy="980" rx="46" ry="14" fill="url(#eco-s-glow)" />
      </g>
    </g>
  );
}

function GroundCover() {
  const random = makeRandom(20260913);
  const left = range(16).map((index) => {
    const x = 30 + index * 34 + random() * 26;
    const y = 884 + random() * 132;
    const scale = 0.42 + random() * 0.72;
    const rot = -34 + random() * 66;
    return (
      <g key={"l" + index} transform={"translate(" + x + " " + y + ") rotate(" + rot + ") scale(" + scale + ")"}>
        <use href="#eco-s-fern" style={{ color: index % 3 === 0 ? "var(--eco-leaf-mid)" : "var(--eco-leaf-dark)" }} />
      </g>
    );
  });
  const right = range(13).map((index) => {
    const x = 1240 + index * 28 + random() * 22;
    const y = 872 + random() * 140;
    const scale = 0.5 + random() * 0.8;
    const rot = -30 + random() * 52;
    return (
      <g key={"r" + index} transform={"translate(" + x + " " + y + ") rotate(" + rot + ") scale(" + scale + ")"}>
        <use href="#eco-s-fern" style={{ color: index % 2 === 0 ? "var(--eco-leaf-dark)" : "var(--eco-leaf-mid)" }} />
      </g>
    );
  });
  const broad = [
    [92, 966, 0.62, -52],
    [212, 1010, 0.48, -30],
    [392, 996, 0.52, -18],
    [1428, 986, 0.66, 32],
    [1532, 928, 0.5, 48],
    [1160, 1012, 0.42, -10],
  ].map(([x, y, scale, rot], index) => (
    <g key={"b" + index} transform={"translate(" + x + " " + y + ") rotate(" + rot + ") scale(" + scale + ")"}>
      <use href="#eco-s-leaf-oval-dark" style={{ color: "var(--eco-leaf-deep)" }} />
    </g>
  ));
  return (
    <g className="eco-ground-cover" opacity="0.92">
      {left}
      {right}
      {broad}
    </g>
  );
}

function LeftGrove() {
  return (
    <g className="eco-left-grove" opacity="0.9">
      <path d="M356 1014C348 886 340 770 324 676C316 626 292 580 262 546C244 526 252 502 278 498C304 494 326 510 338 536C362 588 372 654 378 724C386 830 400 928 418 1014Z" fill="var(--eco-bark-deep)" />
      <path d="M330 672C280 690 236 724 196 768M352 742C306 770 268 810 234 856" stroke="var(--eco-bark-deep)" strokeWidth="12" fill="none" opacity="0.9" />
      <path d="M320 650C292 600 254 566 208 548" stroke="var(--eco-bark-deep)" strokeWidth="9" fill="none" opacity="0.85" />
      <g opacity="0.7">
        <use href="#eco-s-fern" transform="translate(110 986) rotate(-28) scale(1.42)" style={{ color: "var(--eco-leaf-deep)" }} />
        <use href="#eco-s-fern" transform="translate(236 1004) rotate(-12) scale(1.18)" style={{ color: "var(--eco-leaf-dark)" }} />
        <use href="#eco-s-fern" transform="translate(454 1012) rotate(14) scale(1.24)" style={{ color: "var(--eco-leaf-dark)" }} />
      </g>
      <g transform="translate(146 892) scale(0.82)">
        <use href="#eco-s-leaf-broad" style={{ color: "var(--eco-leaf-deep)" }} />
      </g>
      <g transform="translate(248 914) scale(0.62) rotate(-18)">
        <use href="#eco-s-leaf-broad" style={{ color: "var(--eco-leaf-dark)" }} />
      </g>
      <ellipse cx="300" cy="960" rx="230" ry="66" fill="url(#eco-s-glow)" opacity="0.12" />
    </g>
  );
}

function MobileGrove() {
  return (
    <g className="eco-mobile-grove">
      <path d="M826 1012C900 904 896 804 898 716C900 644 894 570 868 510C856 486 866 464 888 460C914 454 940 472 950 500C968 556 964 628 962 708C960 814 974 916 992 1012Z" fill="url(#eco-s-bark)" />
      <path d="M826 1012C820 904 816 804 818 716C900 644 894 570 868 510C856 486 866 464 888 460C914 454 940 472 950 500C968 556 964 628 962 708C960 814 974 916 992 1012Z" fill="url(#eco-s-bark-grain)" opacity="0.5" />
      <path d="M800 486C794 556 800 634 810 708C900 800 912 900 922 1008" stroke="var(--eco-bark-high)" strokeWidth="2" fill="none" opacity="0.4" />
      {range(5).map((index) => (
        <path key={index} d={"M" + (886 + index * 13) + " " + (548 + index * 8) + "C" + (880 + index * 14) + " " + (650 + index * 20) + " " + (892 + index * 15) + " " + (790 + index * 16) + " " + (900 + index * 17) + " " + (920 + index * 9)} stroke="var(--eco-bark-groove)" strokeWidth={1.1 + (index % 3) * 0.6} fill="none" opacity={0.2 + (index % 3) * 0.1} />
      ))}
      <path d="M808 928C742 942 690 966 638 1012L712 1012C752 990 782 978 816 970Z" fill="url(#eco-s-bark)" />
      <path d="M870 932C926 948 976 974 1020 1012L950 1012C910 990 878 978 846 970Z" fill="url(#eco-s-bark)" />
      <g transform="translate(864 760) scale(0.42)">
        <use href="#eco-s-fern" style={{ color: "var(--eco-leaf-mid)" }} />
      </g>
      <g transform="translate(550 936) scale(0.88)">
        <use href="#eco-s-fern" style={{ color: "var(--eco-leaf-dark)" }} />
      </g>
      <g transform="translate(932 970) scale(0.72)">
        <use href="#eco-s-fern" style={{ color: "var(--eco-leaf-mid)" }} />
      </g>
      <g transform="translate(582 900) scale(0.8)" className="eco-flower-group eco-glow-a">
        <use href="#eco-s-flower-cup" />
      </g>
      <g transform="translate(906 918) scale(0.66)" className="eco-flower-group eco-glow-b">
        <use href="#eco-s-flower-star" />
      </g>
      <ellipse cx="662" cy="790" rx="190" ry="92" fill="url(#eco-s-glow)" opacity="0.2" />
    </g>
  );
}

function GlowBloom({ x, y, s, warm = false, tilt = 0 }: { x: number; y: number; s: number; warm?: boolean; tilt?: number }) {
  return (
    <g transform={"translate(" + x + " " + y + ") rotate(" + tilt + ") scale(" + s + ")"} className={"eco-bloom" + (warm ? " eco-bloom-warm" : "")}>
      <ellipse cx="0" cy="-46" rx="82" ry="54" fill={warm ? "url(#eco-s-glow-warm)" : "url(#eco-s-glow)"} opacity="0.34" />
      <path d="M0 48C-8 18 -5 -4 0 -25" stroke="var(--eco-leaf-stem)" strokeWidth="3.4" fill="none" strokeLinecap="round" />
      <path d="M-1 22C-16 12 -26 2 -32 -10M1 8C14 0 22 -10 28 -22" stroke="var(--eco-leaf-stem)" strokeWidth="2" fill="none" opacity="0.7" />
      {range(2).map((index) => (
        <use key={index} href="#eco-s-leaf-oval" transform={"translate(" + (index === 0 ? -18 : 18) + " " + (16 + index * 8) + ") rotate(" + (index === 0 ? -54 : 54) + ") scale(0.2)"} style={{ color: "var(--eco-leaf-mid)" }} opacity="0.7" />
      ))}
      <g transform="translate(0 -30)">
        {warm ? (
          <g>
            {range(6).map((index) => (
              <path
                key={index}
                d="M0 0C-15 -18 -18 -38 -8 -50C0 -58 9 -50 10 -38C11 -24 6 -10 0 0Z"
                transform={"rotate(" + (-60 + index * 24) + ")"}
                fill="var(--eco-warm)"
                opacity={0.55 + (index % 3) * 0.12}
                stroke="var(--eco-petal-tip)"
                strokeWidth="0.7"
              />
            ))}
            <circle cx="0" cy="0" r="7" fill="var(--eco-glow-bright)" />
            <circle cx="0" cy="0" r="18" fill="url(#eco-s-glow-warm)" opacity="0.8" />
          </g>
        ) : (
          <use href="#eco-s-flower-star" transform="translate(-40 -44) scale(1.4)" />
        )}
      </g>
    </g>
  );
}

export function StaticArt({ variant }: { variant: EcosystemVariant }) {
  const prefix = "eco-s";
  const u = (name: string) => "url(#" + prefix + "-" + name + ")";
  return (
    <svg className={"eco-svg eco-svg-static eco-svg-" + variant} viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="eco-s-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--eco-sky-top)" />
          <stop offset="46%" stopColor="var(--eco-sky-mid)" />
          <stop offset="78%" stopColor="var(--eco-sky-low)" />
          <stop offset="100%" stopColor="var(--eco-sky-haze)" />
        </linearGradient>
        <radialGradient id="eco-s-aurora" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--eco-aurora-a)" stopOpacity="0.4" />
          <stop offset="58%" stopColor="var(--eco-aurora-b)" stopOpacity="0.14" />
          <stop offset="100%" stopColor="var(--eco-aurora-b)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="eco-s-aurora-cool" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--eco-aurora-b)" stopOpacity="0.26" />
          <stop offset="100%" stopColor="var(--eco-aurora-b)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="eco-s-valley" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--eco-horizon)" stopOpacity="0.36" />
          <stop offset="52%" stopColor="var(--eco-horizon)" stopOpacity="0.1" />
          <stop offset="100%" stopColor="var(--eco-horizon)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="eco-s-ridge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--eco-far-1)" />
          <stop offset="100%" stopColor="var(--eco-far-2)" />
        </linearGradient>
        <linearGradient id="eco-s-far-mist" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--eco-mist)" stopOpacity="0" />
          <stop offset="52%" stopColor="var(--eco-mist)" stopOpacity="0.34" />
          <stop offset="100%" stopColor="var(--eco-mist)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="eco-s-ray" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--eco-aurora-a)" stopOpacity="0.2" />
          <stop offset="46%" stopColor="var(--eco-aurora-a)" stopOpacity="0.07" />
          <stop offset="100%" stopColor="var(--eco-aurora-a)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="eco-s-waterfall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--eco-water-lit)" stopOpacity="0" />
          <stop offset="38%" stopColor="var(--eco-water-lit)" stopOpacity="0.7" />
          <stop offset="100%" stopColor="var(--eco-water-lit)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="eco-s-bark" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--eco-bark-deep)" />
          <stop offset="42%" stopColor="var(--eco-bark)" />
          <stop offset="76%" stopColor="var(--eco-bark-high)" />
          <stop offset="100%" stopColor="var(--eco-bark-deep)" />
        </linearGradient>
        <linearGradient id="eco-s-rock" x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stopColor="var(--eco-rock-high)" />
          <stop offset="48%" stopColor="var(--eco-rock)" />
          <stop offset="100%" stopColor="var(--eco-rock-low)" />
        </linearGradient>
        <radialGradient id="eco-s-lotus" cx="46%" cy="42%" r="62%">
          <stop offset="0%" stopColor="var(--eco-lotus-core)" stopOpacity="0.9" />
          <stop offset="42%" stopColor="var(--eco-lotus-mid)" stopOpacity="0.88" />
          <stop offset="82%" stopColor="var(--eco-lotus-edge)" stopOpacity="0.94" />
          <stop offset="100%" stopColor="var(--eco-ground-deep)" stopOpacity="0.98" />
        </radialGradient>
        <linearGradient id="eco-s-water" x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0%" stopColor="var(--eco-water-low)" />
          <stop offset="52%" stopColor="var(--eco-water)" />
          <stop offset="100%" stopColor="var(--eco-water-high)" />
        </linearGradient>
        <linearGradient id="eco-s-pitcher" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="var(--eco-pitcher-low)" />
          <stop offset="60%" stopColor="var(--eco-pitcher)" />
          <stop offset="100%" stopColor="var(--eco-pitcher-high)" />
        </linearGradient>
        <pattern id="eco-s-bark-grain" width="26" height="64" patternUnits="userSpaceOnUse">
          <path d="M6 0C2 16 12 28 7 44C3 56 9 62 6 64M17 0C13 12 22 26 18 38C14 50 20 58 17 64M23 0C20 18 27 30 23 46" stroke="var(--eco-bark-groove)" strokeWidth="1.1" fill="none" opacity="0.45" />
          {range(4).map((index) => (
            <circle key={index} cx={4 + index * 6} cy={10 + index * 14} r="1.3" fill="var(--eco-bark-high)" opacity="0.3" />
          ))}
        </pattern>
        <pattern id="eco-s-moss" width="18" height="18" patternUnits="userSpaceOnUse">
          {range(7).map((index) => (
            <circle key={index} cx={3 + ((index * 7) % 16)} cy={4 + ((index * 11) % 15)} r={1 + (index % 3) * 0.6} fill={index % 2 === 0 ? "var(--eco-moss)" : "var(--eco-moss-lit)"} opacity="0.7" />
          ))}
        </pattern>
        <LeafDefs prefix={prefix} />
        <FlowerDefs prefix={prefix} />
        <AtmosphereDefs prefix={prefix} />
      </defs>
      <Sky prefix={prefix} />
      <FarLayer prefix={prefix} />
      <g className="eco-midground">
        <path d="M0 846C92 820 194 838 282 866C392 900 474 886 568 860C674 830 762 842 848 872C934 902 1032 900 1122 870C1218 838 1310 838 1400 866C1478 890 1540 888 1600 872L1600 1000L0 1000Z" fill="var(--eco-ground)" />
        <path d="M0 916C116 892 236 910 340 930C454 952 560 942 672 918C790 892 900 902 1010 932C1130 964 1260 956 1370 928C1454 906 1530 910 1600 926L1600 1000L0 1000Z" fill="var(--eco-ground-deep)" />
        <g className="eco-light-shafts" opacity="0.7">
          <path d="M900 -40L1010 -40L1130 800L980 840Z" fill={u("ray")} />
          <path d="M1080 -40L1160 -40L1280 760L1180 800Z" fill={u("ray")} opacity="0.7" />
          <path d="M700 -40L760 -40L820 740L760 760Z" fill={u("ray")} opacity="0.45" />
        </g>
        <Rocks prefix={prefix} />
        <g transform="translate(240 -74)">
          <Stream prefix={prefix} />
        </g>
        <g className="eco-shaft" opacity="0.16">
          <path d="M1050 -40L1230 -40L1018 812L872 812Z" fill={u("ray")} />
          <path d="M1148 -40L1236 -40L1102 742L1018 742Z" fill={u("ray")} opacity="0.7" />
        </g>
        <ellipse cx="1330" cy="690" rx="330" ry="420" fill={u("glow")} opacity="0.2" />
        <LeftGrove />
        <g transform="translate(230 -74)">
          <HeroTrunk />
        </g>
        <MobileGrove />
        <g className="eco-warm-ambient">
          <ellipse cx="1220" cy="930" rx="250" ry="104" fill="url(#eco-s-glow-warm)" opacity="0.3" />
          <ellipse cx="786" cy="902" rx="190" ry="80" fill="url(#eco-s-glow-warm)" opacity="0.14" />
          <ellipse cx="1392" cy="860" rx="120" ry="52" fill="url(#eco-s-glow-warm)" opacity="0.16" />
        </g>
        <StaticFlora />
        <GroundCover />
        <g opacity="0.5">
          <path d="M0 874C120 852 214 864 306 890C402 916 486 914 570 892" stroke="var(--eco-moss-lit)" strokeWidth="2.6" fill="none" opacity="0.24" />
          <path d="M1034 902C1140 878 1254 876 1362 898C1452 916 1528 910 1600 892" stroke="var(--eco-moss-lit)" strokeWidth="2.4" fill="none" opacity="0.2" />
        </g>
        <g className="eco-mist">
          <ellipse cx="690" cy="820" rx="520" ry="86" fill="var(--eco-mist)" opacity="0.1" />
          <ellipse cx="1160" cy="870" rx="480" ry="70" fill="var(--eco-mist)" opacity="0.08" />
        </g>
      </g>
      <rect width="1600" height="1000" fill={u("vignette")} opacity="0.72" />
      {VARIANTS[variant].landmark === "arch" && <StoneArch />}
      {VARIANTS[variant].landmark === "spire" && <Spire />}
      {VARIANTS[variant].landmark === "vent" && <Vent />}
      {VARIANTS[variant].landmark === "hollow" && <Hollow />}
      {VARIANTS[variant].landmark === "pond" && <Pond />}
      {VARIANTS[variant].landmark === "bridge" && <RootBridge />}
    </svg>
  );
}

function StoneArch() {
  return (
    <g opacity="0.82" transform="translate(436 720)">
      <path d="M-150 190C-144 58 -96 -28 -14 -38C72 -50 132 22 154 190L108 190C92 66 54 18 -4 26C-64 34 -96 92 -106 190Z" fill="url(#eco-s-rock)" />
      <path d="M-116 188C-108 80 -74 10 -10 0C48 -8 94 44 116 188" fill="none" stroke="var(--eco-moss-lit)" strokeWidth="7" opacity="0.18" strokeDasharray="4 9" />
      <path d="M-150 190C-108 172 -62 176 -20 190M60 190C94 174 128 176 154 190" stroke="var(--eco-moss)" strokeWidth="9" opacity="0.35" fill="none" />
      {range(4).map((index) => (
        <g key={index} transform={"translate(" + (-86 + index * 56) + " " + (-2 + (index % 2) * 12) + ") rotate(" + (index * 4 - 8) + ") scale(0.34)"}>
          <use href="#eco-s-fern" style={{ color: "var(--eco-leaf-mid)" }} />
        </g>
      ))}
    </g>
  );
}

function Spire() {
  return (
    <g opacity="0.78" transform="translate(520 780)">
      <path d="M-58 180C-46 92 -34 10 -6 -84C4 -118 18 -140 34 -154C40 -104 42 -26 30 60C22 122 16 156 12 180Z" fill="url(#eco-s-rock)" />
      <path d="M-6 -84C4 -32 6 52 -2 170M22 -138C28 -62 24 64 14 176" stroke="var(--eco-rock-line)" strokeWidth="1.6" fill="none" opacity="0.35" />
      <path d="M20 -140C38 -126 52 -114 66 -100M10 -112C24 -98 36 -90 52 -80" stroke="var(--eco-accent)" strokeWidth="1.4" opacity="0.38" fill="none" />
      <ellipse cx="10" cy="-22" rx="88" ry="120" fill="url(#eco-s-glow)" opacity="0.14" />
      <g transform="translate(-12 -10) scale(0.46)">
        <use href="#eco-s-fern" style={{ color: "var(--eco-leaf-mid)" }} />
      </g>
    </g>
  );
}

function Vent() {
  return (
    <g transform="translate(1150 900)" opacity="0.9">
      <ellipse cx="0" cy="0" rx="120" ry="36" fill="var(--eco-ground-deep)" />
      <ellipse cx="0" cy="-4" rx="76" ry="18" fill="var(--eco-warm)" opacity="0.18" />
      <path d="M-54 0C-34 -24 34 -24 54 0C28 -10 -28 -10 -54 0Z" fill="var(--eco-warm)" opacity="0.28" />
      <g stroke="var(--eco-warm)" strokeWidth="2" fill="none" opacity="0.22" strokeLinecap="round">
        <path d="M-22 -8C-36 -50 -12 -74 -20 -118" />
        <path d="M10 -8C20 -52 0 -78 14 -124" />
        <path d="M-2 -8C-8 -38 14 -58 4 -96" />
      </g>
      <g transform="translate(-86 8) scale(0.5)">
        <use href="#eco-s-mushroom" />
      </g>
    </g>
  );
}

function Hollow() {
  return (
    <g transform="translate(1000 814)" opacity="0.92">
      <path d="M-206 148C-212 44 -152 -32 -54 -42C36 -50 150 12 190 116L152 148C118 76 36 24 -34 34C-108 42 -154 92 -166 148Z" fill="url(#eco-s-bark)" />
      <path d="M-120 146C-118 82 -70 44 -6 44C58 44 108 88 128 146Z" fill="var(--eco-hollow)" />
      <ellipse cx="-6" cy="118" rx="82" ry="54" fill="url(#eco-s-glow)" opacity="0.4" />
      <path d="M-124 144C-112 82 -74 48 -16 48C48 48 92 88 118 144" stroke="var(--eco-accent)" strokeWidth="2" fill="none" opacity="0.2" />
      {range(4).map((index) => (
        <g key={index} transform={"translate(" + (-112 + index * 58) + " " + (96 + (index % 2) * 10) + ") scale(" + (0.34 + (index % 2) * 0.08) + ")"}>
          <use href="#eco-s-flower-cup" />
        </g>
      ))}
    </g>
  );
}

function Pond() {
  return (
    <g transform="translate(1250 930)" opacity="0.9">
      <ellipse cx="0" cy="0" rx="300" ry="66" fill="var(--eco-water-low)" opacity="0.7" />
      <ellipse cx="0" cy="-4" rx="244" ry="46" fill="url(#eco-s-glow)" opacity="0.42" />
      {range(3).map((index) => (
        <g key={index} transform={"translate(" + (-138 + index * 126) + " " + (-20 + (index % 2) * 16) + ") rotate(" + (index * 9 - 8) + ") scale(" + (0.9 - index * 0.14) + ")"}>
          <use href="#eco-s-leaf-broad" style={{ color: "var(--eco-leaf-deep)" }} />
          <use href="#eco-s-leaf-broad" transform="scale(0.92)" style={{ color: "var(--eco-leaf-dark)" }} opacity="0.8" />
          <path d="M-34 62C-32 40 -12 24 8 22" stroke="var(--eco-leaf-stem)" strokeWidth="2" fill="none" />
        </g>
      ))}
      {range(5).map((index) => (
        <g key={index} transform={"translate(" + (-130 + index * 64) + " " + (-46 - (index % 3) * 10) + ") scale(" + (0.26 + (index % 2) * 0.08) + ")"}>
          <use href="#eco-s-flower-star" />
        </g>
      ))}
      <path d="M-240 6C-150 18 -40 22 60 12C150 4 218 2 272 10" stroke="var(--eco-water-shine)" strokeWidth="1.4" fill="none" opacity="0.3" />
    </g>
  );
}

function RootBridge() {
  return (
    <g transform="translate(760 600)" opacity="0.72">
      <path d="M-250 246C-214 150 -120 62 20 46C148 32 230 118 266 238" stroke="var(--eco-bark)" strokeWidth="30" fill="none" strokeLinecap="round" />
      <path d="M-250 246C-214 150 -120 62 20 46C148 32 230 118 266 238" stroke="var(--eco-bark-high)" strokeWidth="4" fill="none" opacity="0.3" />
      {range(7).map((index) => (
        <path key={index} d={"M" + (-216 + index * 70) + " " + (168 - index * 18) + "C" + (-200 + index * 70) + " " + (210 - index * 14) + " " + (-180 + index * 70) + " " + (246 - index * 10) + " " + (-166 + index * 70) + " " + (280 - index * 8)} stroke="var(--eco-bark-deep)" strokeWidth={4 - index * 0.3} fill="none" opacity="0.6" />
      ))}
      <g transform="translate(0 26) scale(0.6)">
        <use href="#eco-s-fern" style={{ color: "var(--eco-leaf-mid)" }} />
      </g>
    </g>
  );
}

function CanopyCluster({ cluster, prefix }: { cluster: (typeof CANOPY)[number]; prefix: string }) {
  const oval = "#" + prefix + "-leaf-oval";
  const ovalDark = "#" + prefix + "-leaf-oval-dark";
  const longLeaf = "#" + prefix + "-leaf-long";
  const fern = "#" + prefix + "-fern";
  const star = "#" + prefix + "-flower-star";
  const random = makeRandom(Math.round(cluster.x * 17 + cluster.y * 31 + cluster.r * 13) + 97);
  const lit = "var(--eco-canopy-lit)";
  const mid = "var(--eco-canopy-mid)";
  const dark = "var(--eco-canopy-deep)";

  const back = range(9).map((index) => {
    const angle = -108 + (index / 8) * 216 + (random() - 0.5) * 14;
    const bx = (random() - 0.5) * 76;
    const by = 26 + random() * 44;
    const scale = 0.5 + random() * 0.38;
    return (
      <use key={index} href={ovalDark} transform={"translate(" + bx + " " + by + ") rotate(" + angle + ") scale(" + scale + ")"} style={{ color: index % 3 === 0 ? mid : dark }} opacity={0.82} />
    );
  });

  const middle = range(15).map((index) => {
    const angle = -94 + (index / 14) * 188 + (random() - 0.5) * 22;
    const bx = (random() - 0.5) * 104;
    const by = 8 + random() * 62;
    const scale = 0.3 + random() * 0.34;
    return (
      <use key={index} href={oval} transform={"translate(" + bx + " " + by + ") rotate(" + angle + ") scale(" + scale + ")"} style={{ color: index % 5 === 0 ? lit : index % 3 === 0 ? mid : cluster.tone }} opacity={0.72 + random() * 0.2} />
    );
  });

  const spill = range(6).map((index) => {
    const angle = -34 + index * 14 + (random() - 0.5) * 8;
    const scale = 0.44 + random() * 0.3;
    return (
      <use key={index} href={longLeaf} transform={"translate(" + (-2 + (random() - 0.5) * 40) + " " + (44 + random() * 44) + ") rotate(" + angle + ") scale(" + scale + ") translate(-2 -13)"} style={{ color: index % 2 === 0 ? "var(--eco-leaf-mid)" : "var(--eco-leaf-dark)" }} opacity={0.82} />
    );
  });

  const droop = range(7).map((index) => {
    const angle = 150 + (index / 6) * 60 + (random() - 0.5) * 18;
    const scale = 0.32 + random() * 0.26;
    return (
      <use key={index} href={ovalDark} transform={"translate(" + ((random() - 0.5) * 120) + " " + (58 + random() * 34) + ") rotate(" + angle + ") scale(" + scale + ")"} style={{ color: dark }} opacity={0.9} />
    );
  });

  return (
    <g transform={"translate(" + cluster.x + " " + cluster.y + ") rotate(" + cluster.r + ") scale(" + cluster.s + ")"}>
      <path d="M-176 20C-150 -26 -96 -54 -30 -40C12 -68 82 -68 136 -40C172 -22 184 8 156 22C102 0 44 4 2 22C-58 6 -124 4 -176 20Z" fill={dark} opacity="0.72" />
      <g opacity="0.65">
        <path d="M-166 8C-96 -18 -18 -22 62 -8C108 -2 142 6 168 16" stroke="var(--eco-bark)" strokeWidth="8" fill="none" strokeLinecap="round" />
        <path d="M-166 8C-96 -18 -18 -22 62 -8C108 -2 142 6 168 16" stroke="var(--eco-bark-high)" strokeWidth="2" fill="none" opacity="0.5" />
        <path d="M-96 -2C-72 18 -42 30 -6 34M22 -8C34 12 52 22 78 28M112 -2C118 12 128 20 144 24" stroke="var(--eco-bark)" strokeWidth="4" fill="none" opacity="0.7" />
      </g>
      {range(12).map((index) => (
        <use key={"fringe" + index} href={ovalDark} transform={"translate(" + (-152 + index * 27) + " " + (16 + (index % 3) * 10) + ") rotate(" + (168 + (index % 4) * 12) + ") scale(" + (0.2 + (index % 3) * 0.06) + ")"} style={{ color: dark }} opacity="0.9" />
      ))}
      {back}
      {middle}
      <g>
        <use href={fern} transform="translate(-128 14) rotate(-46) scale(0.62)" style={{ color: "var(--eco-leaf-dark)" }} opacity="0.78" />
        <use href={fern} transform="translate(128 8) rotate(28) scale(0.56)" style={{ color: "var(--eco-leaf-mid)" }} opacity="0.7" />
        <use href={fern} transform="translate(-22 66) rotate(112) scale(0.42)" style={{ color: "var(--eco-leaf-dark)" }} opacity="0.6" />
      </g>
      {spill}
      {droop}
      {range(3).map((index) => (
        <g key={index} transform={"translate(" + (-104 + index * 104) + " " + (52 + (index % 2) * 18) + ")"}>
          <path d={"M0 0C-6 28 6 48 -2 " + (76 + index * 12)} stroke="var(--eco-vine)" strokeWidth="1.2" fill="none" opacity="0.55" />
          <use href={oval} transform={"translate(0 58) rotate(" + (index % 2 === 0 ? -30 : 26) + ") scale(0.24)"} style={{ color: "var(--eco-leaf-dark)" }} opacity="0.8" />
        </g>
      ))}
      <ellipse cx="-36" cy="-8" rx="92" ry="62" fill={"url(#" + prefix + "-glow)"} opacity="0.16" />
      <g>
        <use href={star} transform="translate(-62 34) scale(0.24)" opacity="0.9" />
        <use href={star} transform="translate(74 28) scale(0.18)" opacity="0.7" />
        <use href={star} transform="translate(8 64) scale(0.15)" opacity="0.55" />
      </g>
      <path d="M-148 6C-98 -16 -40 -20 2 -4C46 -20 100 -18 146 2" stroke="var(--eco-rim)" strokeWidth="2" fill="none" opacity="0.16" />
    </g>
  );
}

export function CanopyArt({ variant }: { variant: EcosystemVariant }) {
  const prefix = "eco-c";
  const u = (name: string) => "url(#" + prefix + "-" + name + ")";
  return (
    <svg className={"eco-svg eco-svg-canopy eco-svg-" + variant} viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <LeafDefs prefix={prefix} />
        <FlowerDefs prefix={prefix} />
        <AtmosphereDefs prefix={prefix} />
        <linearGradient id="eco-c-bark" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--eco-bark-deep)" />
          <stop offset="52%" stopColor="var(--eco-bark)" />
          <stop offset="100%" stopColor="var(--eco-bark-deep)" />
        </linearGradient>
      </defs>
      <ellipse cx="1120" cy="360" rx="560" ry="300" fill={u("glow")} opacity="0.16" />
      <g className="eco-canopy-back">
        {CANOPY.filter((cluster) => cluster.back).map((cluster) => (
          <CanopyCluster key={cluster.x} cluster={cluster} prefix={prefix} />
        ))}
      </g>
      <g className="eco-branches">
        <path d="M1092 512C1032 486 944 462 850 464L842 486C932 492 1012 518 1078 552Z" fill={u("bark")} />
        <path d="M1114 470C1094 414 1048 364 992 330L982 356C1034 392 1074 438 1094 486Z" fill={u("bark")} />
        <path d="M1122 456C1162 404 1218 366 1284 346L1290 370C1232 392 1180 428 1144 474Z" fill={u("bark")} />
        <path d="M1108 462C1112 414 1134 368 1172 326L1188 340C1156 380 1138 422 1132 468Z" fill={u("bark")} />
        <path d="M1136 494C1216 470 1306 462 1398 476L1402 496C1310 486 1224 496 1148 518Z" fill={u("bark")} />
        <path d="M1096 500C1054 484 1002 476 948 478" stroke="var(--eco-bark-high)" strokeWidth="1.6" fill="none" opacity="0.3" />
        <path d="M1124 468C1148 424 1184 386 1230 360" stroke="var(--eco-bark-high)" strokeWidth="1.4" fill="none" opacity="0.26" />
      </g>
      <g className="eco-canopy-front">
        {CANOPY.filter((cluster) => !cluster.back).map((cluster) => (
          <CanopyCluster key={cluster.x} cluster={cluster} prefix={prefix} />
        ))}
      </g>
      <g className="eco-mid-crowns" opacity="0.82">
        <g transform="translate(332 526) scale(0.92)">
          <CanopyCluster cluster={{ x: 0, y: 0, s: 0.9, r: -3, tone: "var(--eco-canopy-mid)", back: true }} prefix={prefix} />
        </g>
        <g transform="translate(178 452) scale(0.68)">
          <CanopyCluster cluster={{ x: 0, y: 0, s: 0.8, r: 4, tone: "var(--eco-canopy-deep)", back: true }} prefix={prefix} />
        </g>
      </g>
      <g className="eco-mobile-grove">
        <CanopyCluster cluster={{ x: 810, y: 350, s: 1.08, r: -2, tone: "var(--eco-canopy-mid)", back: true }} prefix={prefix} />
        <CanopyCluster cluster={{ x: 930, y: 404, s: 0.82, r: 7, tone: "var(--eco-canopy-deep)", back: true }} prefix={prefix} />
        <CanopyCluster cluster={{ x: 686, y: 418, s: 0.9, r: -8, tone: "var(--eco-canopy-lit)", back: true }} prefix={prefix} />
        <path d="M790 512C812 480 844 452 884 438L892 458C856 474 828 500 808 530Z" fill="var(--eco-bark)" />
        <path d="M830 508C812 472 788 444 756 426L748 446C776 462 796 488 810 522Z" fill="var(--eco-bark)" />
      </g>
      <g className="eco-hanging-moss" opacity="0.5">
        {range(9).map((index) => (
          <path key={index} d={"M" + (780 + index * 92) + " " + (462 + (index % 3) * 18) + "C" + (774 + index * 92) + " " + (506 + (index % 4) * 22) + " " + (790 + index * 92) + " " + (540 + (index % 5) * 18) + " " + (782 + index * 92) + " " + (590 + (index % 6) * 22)} stroke="var(--eco-moss)" strokeWidth={1 + (index % 3) * 0.6} fill="none" opacity={0.22 + (index % 4) * 0.08} />
        ))}
      </g>
      <g className="eco-canopy-crown" opacity="0.9">
        <path d="M560 52C620 110 704 142 792 138C872 134 924 88 1002 94C1088 100 1140 160 1222 152C1310 144 1388 78 1476 96C1542 110 1580 146 1600 138L1600 -30L560 -30Z" fill="var(--eco-canopy-deep)" opacity="0.82" />
        {range(26).map((index) => {
          const x = 540 + index * 41 + ((index * 17) % 18);
          const y = 38 + ((index * 37) % 74);
          const rot = 152 + (index % 5) * 13;
          const scale = 0.62 + ((index * 29) % 11) / 14;
          return (
            <use key={index} href={"#" + prefix + "-leaf-oval-dark"} transform={"translate(" + x + " " + y + ") rotate(" + rot + ") scale(" + scale + ")"} style={{ color: index % 4 === 0 ? "var(--eco-canopy-mid)" : "var(--eco-canopy-deep)" }} opacity="0.95" />
          );
        })}
        {range(7).map((index) => (
          <use key={"drape" + index} href={"#" + prefix + "-fern"} transform={"translate(" + (626 + index * 122) + " " + (96 + (index % 3) * 24) + ") rotate(" + (104 + (index % 3) * 12) + ") scale(" + (0.58 + (index % 4) * 0.1) + ")"} style={{ color: "var(--eco-canopy-deep)" }} opacity="0.76" />
        ))}
      </g>
      <g className="eco-hanging-blooms">
        {[880, 1024, 1190, 1338, 1462].map((x, index) => (
          <g key={x} transform={"translate(" + x + " " + (428 + (index % 3) * 26) + ")"} className={"eco-hanging-bloom eco-glow-" + String.fromCharCode(97 + (index % 3))}>
            <path d={"M0 0C-6 " + (34 + index * 6) + " 8 " + (66 + index * 5) + " -2 " + (108 + index * 8)} stroke="var(--eco-vine)" strokeWidth="1.2" fill="none" opacity="0.6" />
            <use href={"#" + prefix + "-flower-star"} transform={"translate(-40 " + (98 + index * 8) + ") scale(0.32)"} />
            <use href={"#" + prefix + "-leaf-oval"} transform={"translate(2 46) rotate(78) scale(0.2)"} style={{ color: "var(--eco-leaf-mid)" }} opacity="0.7" />
          </g>
        ))}
      </g>
      <rect width="1600" height="1000" fill={u("vignette")} opacity="0.34" />
    </svg>
  );
}

function ForegroundLeaf({ x, y, s, r, mirror, color }: { x: number; y: number; s: number; r: number; mirror?: boolean; color: string }) {
  return (
    <g transform={"translate(" + x + " " + y + ") rotate(" + r + ") scale(" + (mirror ? -s : s) + " " + s + ")"}>
      <use href="#eco-f-leaf-broad" style={{ color }} />
      <path d="M65 104C48 84 12 66 6 38C1 18 18 4 40 8C53 10 61 18 65 28C70 16 79 8 92 8C114 5 130 20 124 40C117 68 82 84 65 104Z" fill="var(--eco-accent)" opacity="0.045" />
      <path d="M65 100C58 76 48 50 34 26M66 82C52 72 38 62 26 54M66 62C54 54 44 46 36 38M66 76C80 66 94 58 106 52M66 58C78 50 88 44 96 38" stroke="var(--eco-leaf-vein)" strokeWidth="1.4" fill="none" opacity="0.34" />
      <path d="M65 104C48 84 12 66 6 38C1 18 18 4 40 8C53 10 61 18 65 28C70 16 79 8 92 8C114 5 130 20 124 40C117 68 82 84 65 104Z" fill="none" stroke="var(--eco-rim)" strokeWidth="1.6" opacity="0.5" />
    </g>
  );
}

export function ForegroundArt({ variant }: { variant: EcosystemVariant }) {
  return (
    <svg className={"eco-svg eco-svg-foreground eco-svg-" + variant} viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <LeafDefs prefix="eco-f" />
        <FlowerDefs prefix="eco-f" />
        <AtmosphereDefs prefix="eco-f" />
      </defs>
      <g className="eco-fg-left">
        <ForegroundLeaf x={-66} y={1004} s={3.9} r={-18} color="var(--eco-foreground-soft)" />
        <ForegroundLeaf x={112} y={1044} s={3.2} r={-46} mirror color="var(--eco-foreground)" />
        <ForegroundLeaf x={-96} y={742} s={2.3} r={30} color="var(--eco-foreground-soft)" />
        <path d="M0 520C36 456 64 372 58 292" stroke="var(--eco-bark-deep)" strokeWidth="8" fill="none" opacity="0.8" />
        <g transform="translate(34 280) rotate(18) scale(1.18)">
          <use href="#eco-f-leaf-long" style={{ color: "var(--eco-foreground)" }} />
        </g>
        <g transform="translate(58 316) rotate(52) scale(1.05)">
          <use href="#eco-f-leaf-long" style={{ color: "var(--eco-foreground)" }} />
        </g>
        <g transform="translate(52 358) rotate(96) scale(0.92)">
          <use href="#eco-f-leaf-long" style={{ color: "var(--eco-foreground-soft)" }} />
        </g>
      </g>
      <g className="eco-fg-right">
        <ForegroundLeaf x={1904} y={1084} s={2.7} r={198} mirror color="var(--eco-foreground-soft)" />
        <ForegroundLeaf x={1782} y={760} s={1.7} r={158} mirror color="var(--eco-foreground-soft)" />
        <use href="#eco-f-fern" transform="translate(1512 980) rotate(4) scale(1.7)" style={{ color: "var(--eco-foreground-soft)" }} />
        <path d="M1600 560C1568 506 1544 444 1548 374" stroke="var(--eco-bark-deep)" strokeWidth="7" fill="none" opacity="0.78" />
        <g transform="translate(1618 344) rotate(-14) scale(1.1)">
          <use href="#eco-f-leaf-broad" style={{ color: "var(--eco-foreground)" }} />
        </g>
      </g>
      <g className="eco-fg-top" opacity="0.94">
        <path d="M-20 -10C120 62 236 96 362 84C478 74 566 42 640 -10Z" fill="var(--eco-foreground)" />
        <g transform="translate(112 66) rotate(72) scale(1.3)">
          <use href="#eco-f-leaf-long" style={{ color: "var(--eco-foreground-soft)" }} />
        </g>
        <g transform="translate(196 86) rotate(102) scale(1.08)">
          <use href="#eco-f-leaf-long" style={{ color: "var(--eco-foreground)" }} />
        </g>
        <g transform="translate(286 92) rotate(128) scale(0.94)">
          <use href="#eco-f-leaf-long" style={{ color: "var(--eco-foreground-soft)" }} />
        </g>
      </g>
      <g className="eco-fg-roots">
        <path d="M0 966C118 944 214 950 320 980C406 1004 470 1008 540 996" stroke="var(--eco-bark-deep)" strokeWidth="16" fill="none" opacity="0.86" />
        <path d="M1600 938C1442 954 1320 978 1210 1012" stroke="var(--eco-bark-deep)" strokeWidth="20" fill="none" opacity="0.8" />
        <path d="M0 954C110 934 196 940 292 964" stroke="var(--eco-bark-high)" strokeWidth="2" fill="none" opacity="0.22" />
        <path d="M1600 924C1460 940 1352 962 1256 992" stroke="var(--eco-bark-high)" strokeWidth="2" fill="none" opacity="0.18" />
      </g>
      <g className="eco-mobile-grove">
        <ForegroundLeaf x={568} y={1064} s={1.9} r={-42} color="var(--eco-foreground)" />
        <ForegroundLeaf x={1038} y={1060} s={2.1} r={204} mirror color="var(--eco-foreground)" />
        <ForegroundLeaf x={-40} y={1030} s={2.9} r={-28} color="var(--eco-foreground)" />
        <ForegroundLeaf x={420} y={1044} s={2.6} r={-52} mirror color="var(--eco-foreground-soft)" />
        <ForegroundLeaf x={1104} y={1024} s={3.1} r={208} color="var(--eco-foreground)" />
        <ForegroundLeaf x={1190} y={1010} s={2.4} r={172} mirror color="var(--eco-foreground-soft)" />
        <path d="M0 864C140 840 250 858 350 902" stroke="var(--eco-bark-deep)" strokeWidth="12" fill="none" opacity="0.9" />
        <path d="M1100 1006C980 978 880 972 790 996" stroke="var(--eco-bark-deep)" strokeWidth="14" fill="none" opacity="0.9" />
      </g>
      <g className="eco-fg-ferns" opacity="0.92">
        <use href="#eco-f-fern" transform="translate(1034 1018) rotate(-8) scale(1.55)" style={{ color: "var(--eco-foreground-soft)" }} />
        <use href="#eco-f-fern" transform="translate(1318 1024) rotate(12) scale(1.35)" style={{ color: "var(--eco-foreground-soft)" }} />
        <use href="#eco-f-fern" transform="translate(38 1010) rotate(-22) scale(2.1)" style={{ color: "var(--eco-foreground)" }} />
        <use href="#eco-f-fern" transform="translate(-20 336) rotate(52) scale(1.35)" style={{ color: "var(--eco-foreground)" }} />
        <use href="#eco-f-fern" transform="translate(1600 300) rotate(128) scale(1.2)" style={{ color: "var(--eco-foreground)" }} />
      </g>
      <g className="eco-fg-flowers">
        <g transform="translate(248 900) scale(1.08)" className="eco-flower-group eco-glow-c">
          <use href="#eco-f-flower-cup" />
        </g>
        <g transform="translate(318 954) scale(0.7)" className="eco-flower-group eco-glow-a">
          <use href="#eco-f-flower-star" />
        </g>
        <g transform="translate(1398 934) scale(0.92)" className="eco-flower-group eco-glow-b">
          <use href="#eco-f-flower-cup" />
        </g>
      </g>
      <g opacity="0.6">
        <ellipse cx="270" cy="906" rx="86" ry="38" fill="url(#eco-f-glow)" />
        <ellipse cx="1420" cy="924" rx="72" ry="30" fill="url(#eco-f-glow)" />
      </g>
      <rect width="1600" height="1000" fill="url(#eco-f-vignette)" opacity="0.5" />
    </svg>
  );
}

export function VineSprite({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={"eco-vine-sprite" + (className ? " " + className : "")} viewBox="0 0 120 420" preserveAspectRatio="xMidYMin meet" style={style} aria-hidden="true" focusable="false">
      <path d="M62 -4C56 48 76 92 62 140C48 190 72 238 58 286C46 326 64 366 54 420" stroke="var(--eco-vine)" strokeWidth="3.2" fill="none" />
      <path d="M62 -4C56 48 76 92 62 140C48 190 72 238 58 286C46 326 64 366 54 420" stroke="var(--eco-vine-lit)" strokeWidth="0.9" fill="none" opacity="0.45" />
      <path d="M64 116C78 136 84 160 80 184M56 244C42 262 38 282 44 304" stroke="var(--eco-vine)" strokeWidth="1.4" fill="none" opacity="0.55" />
      {[
        [66, 54, -34, 0.5],
        [56, 88, 30, 0.42],
        [70, 132, -40, 0.56],
        [54, 174, 36, 0.46],
        [66, 218, -32, 0.58],
        [52, 262, 40, 0.44],
        [60, 306, -28, 0.52],
        [50, 352, 34, 0.4],
        [78, 166, 72, 0.36],
        [42, 288, -66, 0.34],
      ].map(([x, y, angle, scale], index) => (
        <g key={index} transform={"translate(" + x + " " + y + ") rotate(" + angle + ") scale(" + scale + ")"}>
          <use href="#eco-v-leaf" style={{ color: index % 3 === 0 ? "var(--eco-leaf-mid)" : "var(--eco-leaf-dark)" }} />
          <path d="M4 13C30 9 60 9 90 13" stroke="var(--eco-leaf-vein)" strokeWidth="1.4" fill="none" opacity="0.4" />
        </g>
      ))}
      <g transform="translate(54 404)">
        <circle cx="0" cy="0" r="17" fill="url(#eco-v-glow)" opacity="0.65" />
        <circle cx="0" cy="0" r="3.6" fill="var(--eco-spark)" />
      </g>
      <defs>
        <g id="eco-v-leaf">
          <path d="M2 13C18 3.5 50 -1 98 13C58 27 20 24 2 13Z" fill="currentColor" />
          <path d="M4 13C34 10 64 10 94 13" stroke="var(--eco-leaf-vein)" strokeWidth="1" fill="none" opacity="0.5" />
        </g>
        <radialGradient id="eco-v-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--eco-accent)" stopOpacity="0.8" />
          <stop offset="100%" stopColor="var(--eco-accent)" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}

export function LeafSprite({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={"eco-leaf-sprite" + (className ? " " + className : "")} viewBox="0 0 130 108" style={style} aria-hidden="true" focusable="false">
      <use href="#eco-l-leaf" />
      <defs>
        <g id="eco-l-leaf">
          <path d="M65 104C48 84 12 66 6 38C1 18 18 4 40 8C53 10 61 18 65 28C70 16 79 8 92 8C114 5 130 20 124 40C117 68 82 84 65 104Z" fill="var(--eco-foreground-soft)" />
          <path d="M65 100C60 74 52 48 40 24M65 100C70 74 78 50 91 26" stroke="var(--eco-leaf-vein)" strokeWidth="1.4" fill="none" opacity="0.42" />
          <path d="M65 104C48 84 12 66 6 38C1 18 18 4 40 8C53 10 61 18 65 28C70 16 79 8 92 8C114 5 130 20 124 40C117 68 82 84 65 104Z" fill="none" stroke="var(--eco-rim)" strokeWidth="1" opacity="0.32" />
        </g>
      </defs>
    </svg>
  );
}
