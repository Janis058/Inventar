import {
  Wrench,
  Drill,
  Hammer,
  Ruler,
  PencilRuler,
  Paintbrush,
  Plug,
  Axe,
  PaintRoller,
  Scissors,
  Cable,
  Nut,
  createLucideIcon,
  Gauge,
  Flashlight,
  type LucideIcon,
} from "lucide-react";
import type { Tool } from "@workspace/api-client-react";

const colors = [
  "#218577",
  "#e18131",
  "#5079a5",
  "#c35442",
  "#75874c",
  "#59636e",
  "#987653",
  "#736294",
];
export function Case({ id }: { id: number }) {
  const color = colors[(id - 1) % colors.length] || colors[0];
  return (
    <svg
      viewBox="0 0 128 108"
      className="case"
      aria-hidden="true"
      style={{ color }}
    >
      <path d="M6 76 47 52 123 70 83 101Z" fill="#10221e" opacity=".09" />
      <path d="M13 37 83 54 118 31 116 71 81 95 15 78Z" fill="currentColor" />
      <path d="M83 54 118 31 116 71 81 95Z" fill="#091711" opacity=".27" />
      <path d="M17 45 79 60 78 89 19 74Z" fill="#0b1115" opacity=".12" />
      <path d="M20 48 77 62 76 88 21 74Z" fill="currentColor" />
      <path
        d="M12 39 82 56 117 33"
        stroke="#142925"
        strokeOpacity=".6"
        strokeWidth="5"
        fill="none"
      />
      <path d="M9 25 46 5 120 21 120 33 83 56 10 38Z" fill="currentColor" />
      <path d="M9 25 46 5 120 21 83 43Z" fill="#fff" opacity=".28" />
      <path d="M83 43 120 21V33L83 56Z" fill="#09241f" opacity=".28" />
      <path
        d="M10 25 83 43 119 21M10 36 83 54"
        stroke="#fff"
        opacity=".4"
        fill="none"
        strokeWidth="1.3"
      />
      <path d="M21 23 48 9 108 22 82 38Z" fill="#0f2523" opacity=".19" />
      <path d="M26 24 48 12 103 24 81 37Z" fill="currentColor" />
      <path d="M26 24 48 12 103 24 81 37Z" fill="#fff" opacity=".13" />
      <g fill="none" strokeLinejoin="round">
        <path
          d="M47 26 47 17 54 13 80 19V29L75 32"
          stroke="#16272a"
          strokeWidth="5"
        />
        <path
          d="M45 25V15L53 11 80 17 75 20 45 14"
          stroke="#384244"
          strokeWidth="3.8"
        />
        <path d="M46 14 74 20" stroke="#818987" strokeWidth="1.2" />
      </g>
      {[22, 65].map((x) => (
        <g
          key={x}
          transform={"translate(" + x + " " + (x * 0.24 + 27) + ") skewY(14)"}
        >
          <rect width="11" height="17" rx="1.2" fill="#172927" />
          <path d="M1 1h9v11H1z" fill="#384645" />
          <path d="M2 2h7M2 10h7" stroke="#788381" strokeWidth="1.7" />
        </g>
      ))}
      <path d="M36 56 61 62V76L36 70Z" fill="#182723" opacity=".18" />
      <path d="M37 57 60 62.6V74L37 68.5Z" fill="#f8f5e8" />
      <path d="M41 61 56 64.5M41 64 50 66" stroke="#76817e" strokeWidth="1.4" />
      <path d="M87 60 113 43 112 67 86 85Z" fill="#051d1a" opacity=".14" />
      <path
        d="M93 62 107 53"
        stroke="#243331"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M87 83 112 66M16 78 81 94"
        stroke="#fff"
        strokeOpacity=".26"
        strokeWidth="1.4"
      />
    </svg>
  );
}
const Pliers = createLucideIcon("Pliers", [
  [
    "path",
    {
      d: "M10 2 7 7l2 4 5 3q3 2 3 8M14 2l3 5-2 4-5 3q-3 2-3 8M12 3v4",
      key: "p",
    },
  ],
  ["circle", { cx: "12", cy: "11", r: "2", key: "c" }],
]);
const Screwdriver = createLucideIcon("Screwdriver", [
  [
    "path",
    { d: "m3 21 2-4 1 1 6-6m-2-1 3 3 7-6a3.2 3.2 0 0 0-4.5-4.5Z", key: "s" },
  ],
]);
const shapes: [RegExp, LucideIcon][] = [
  [/bohr|akkuschraub|schlagschraub/, Drill],
  [/hammer|fäustel/, Hammer],
  [/zange|seitenschneider/, Pliers],
  [/schere/, Scissors],
  [/schraubendreh|schraubenzieh|bits/, Screwdriver],
  [/messschieber|winkel$|schieblehre/, PencilRuler],
  [/meter|maß|zoll|wasserwaage/, Ruler],
  [/kabel/, Cable],
  [/stecker|strom|adapter/, Plug],
  [/lampe/, Flashlight],
  [/pinsel/, Paintbrush],
  [/rolle/, PaintRoller],
  [/axt|beil/, Axe],
  [/mutter|nuss/, Nut],
  [/druck/, Gauge],
];
export function Photo({
  tool,
}: {
  tool: Pick<Tool, "name" | "imageUrl" | "boxId">;
}) {
  const Icon =
    shapes.find(([pattern]) =>
      pattern.test(tool.name.toLocaleLowerCase("de")),
    )?.[1] ?? Wrench;
  return (
    <span
      className="tool-photo"
      style={{ color: colors[(tool.boxId - 1) % colors.length] }}
    >
      {tool.imageUrl ? (
        <img loading="lazy" alt="" src={tool.imageUrl} />
      ) : (
        <Icon aria-hidden="true" />
      )}
    </span>
  );
}
