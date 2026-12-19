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
