import Link from "next/link";
import {
  ArrowUpRight,
  Briefcase,
  Compass,
  FileText,
  Layers,
  Mail,
  Sparkles,
} from "lucide-react";
import { Reveal } from "@/components/animations/Reveal";

const ROOMS = [
  {
    href: "/about",
    label: "About",
    title: "The Story",
    note: "Who I am, how I work, and what I care about.",
    Icon: Compass,
  },
  {
    href: "/skills",
    label: "Skills",
    title: "Capabilities",
    note: "Full-stack web, e-commerce, analytics and growth.",
    Icon: Sparkles,
  },
  {
    href: "/services",
    label: "Services",
    title: "Engagements",
    note: "Websites, stores, campaigns and tracking systems.",
    Icon: Layers,
  },
  {
    href: "/work",
    label: "Projects",
    title: "Field Work",
    note: "Case studies from problem to shipped result.",
    Icon: Briefcase,
  },
  {
    href: "/insights",
    label: "Field Notes",
    title: "Insights",
    note: "Practical writing on web, commerce and growth.",
    Icon: FileText,
  },
  {
    href: "/contact",
    label: "Contact",
    title: "Start a Project",
    note: "Tell me what you are building — I reply personally.",
    Icon: Mail,
  },
];

/**
 * Scene 06 — The Portfolio Sanctuary: an accessible directory of every real
 * portfolio room, framed as the destination the forest path leads to.
 */
export function SanctuaryDirectory() {
  return (
    <section
      aria-labelledby="sanctuary-rooms-title"
      className="sanctuary-rooms relative overflow-hidden pb-24 pt-8 md:pb-32"
    >
      <div className="shell relative z-10">
        <Reveal>
          <p className="eyebrow">The Portfolio Sanctuary</p>
        </Reveal>
        <Reveal delay={0.06}>
          <h2 id="sanctuary-rooms-title" className="type-section mt-4 max-w-3xl">
            Every path through the forest is open.
          </h2>
        </Reveal>
        <Reveal delay={0.12}>
          <p className="type-lead mt-4 max-w-2xl">
            You have reached the sanctuary. Step into any room — the work, the skills, the story
            or the contact page — or scroll back into the forest at any time.
          </p>
        </Reveal>

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ROOMS.map((room, index) => (
            <li key={room.href} className="flex">
              <Reveal delay={0.08 + index * 0.05} className="flex w-full">
                <Link
                  href={room.href}
                  className="sanctuary-card panel card-hover group flex h-full w-full flex-col gap-3 rounded-3xl p-5"
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className="sanctuary-card-icon" aria-hidden="true">
                      <room.Icon className="h-4 w-4" />
                    </span>
                    <span className="sanctuary-card-label">{room.label}</span>
                    <ArrowUpRight
                      className="sanctuary-card-arrow h-4 w-4"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="font-display text-lg text-ink">{room.title}</span>
                  <span className="text-sm leading-relaxed text-dim">{room.note}</span>
                </Link>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
