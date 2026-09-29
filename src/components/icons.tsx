import type { SVGProps } from "react";

export type IconName =
  | "shield"
  | "pulse"
  | "stack"
  | "nodes"
  | "radar"
  | "log"
  | "vault"
  | "spark"
  | "terminal"
  | "gear";

const base: SVGProps<SVGSVGElement> = {
  width: 18,
  height: 18,
  viewBox: "0 0 20 20",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};

const paths: Record<IconName, React.ReactNode> = {
  shield: (
    <path d="M10 2.2 16.5 4.7v5.1c0 4-2.7 6.9-6.5 8-3.8-1.1-6.5-4-6.5-8V4.7Z" />
  ),
  pulse: <polyline points="2,11 6,11 8,4.5 11.5,16 13.5,11 18,11" />,
  stack: (
    <>
      <line x1="3" y1="5.5" x2="15" y2="5.5" />
      <line x1="3" y1="10" x2="17" y2="10" />
      <line x1="3" y1="14.5" x2="11" y2="14.5" />
    </>
  ),
  nodes: (
    <>
      <circle cx="4.5" cy="5" r="1.7" />
      <circle cx="15.5" cy="5" r="1.7" />
      <circle cx="10" cy="15.5" r="1.7" />
      <line x1="6" y1="5.9" x2="14" y2="5.9" />
      <line x1="5.4" y1="6.5" x2="9" y2="14" />
      <line x1="14.6" y1="6.5" x2="11" y2="14" />
    </>
  ),
  radar: (
    <>
      <circle cx="10" cy="10" r="7.3" />
      <circle cx="10" cy="10" r="4" />
      <circle cx="10" cy="10" r="0.9" fill="currentColor" stroke="none" />
      <line x1="10" y1="10" x2="15.2" y2="5.6" />
    </>
  ),
  log: (
    <>
      <rect x="3.5" y="2.8" width="13" height="14.4" rx="1.2" />
      <line x1="6.3" y1="6.5" x2="13.7" y2="6.5" />
      <line x1="6.3" y1="9.7" x2="13.7" y2="9.7" />
      <line x1="6.3" y1="12.9" x2="11" y2="12.9" />
    </>
  ),
  vault: (
    <>
      <rect x="3.5" y="8.3" width="13" height="9" rx="1.4" />
      <path d="M6.3 8.3V6a3.7 3.7 0 0 1 7.4 0v2.3" />
      <circle cx="10" cy="12.6" r="1.4" />
    </>
  ),
  spark: (
    <path d="M10 2.5c.5 3 1.9 4.5 5 5-3.1.5-4.5 2-5 5-.5-3-1.9-4.5-5-5 3.1-.5 4.5-2 5-5Z" />
  ),
  terminal: (
    <>
      <rect x="2.5" y="3.5" width="15" height="13" rx="1.3" />
      <polyline points="5.5,7.3 8.7,10 5.5,12.7" />
      <line x1="10.3" y1="12.7" x2="14.5" y2="12.7" />
    </>
  ),
  gear: (
    <>
      <circle cx="10" cy="10" r="3" />
      <line x1="10" y1="2.5" x2="10" y2="4.6" />
      <line x1="10" y1="15.4" x2="10" y2="17.5" />
      <line x1="2.5" y1="10" x2="4.6" y2="10" />
      <line x1="15.4" y1="10" x2="17.5" y2="10" />
      <line x1="5" y1="5" x2="6.5" y2="6.5" />
      <line x1="13.5" y1="13.5" x2="15" y2="15" />
      <line x1="15" y1="5" x2="13.5" y2="6.5" />
      <line x1="6.5" y1="13.5" x2="5" y2="15" />
    </>
  ),
};

export function Icon({ name, ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      {paths[name]}
    </svg>
  );
}
