"use client";

import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { motion } from "motion/react";
import { usePrefersReducedMotion } from "@/lib/hooks";
import { Reveal } from "@/components/animations/Reveal";
import { Fireflies } from "@/components/ui/Fireflies";
import { ProjectVisual } from "@/components/ui/ProjectVisual";
import { PROJECT_KIND_LABELS } from "@/data/projects";
import type { Project } from "@/types";

interface ProjectCardProps {
  project: Project;
  featured?: boolean;
  index?: number;
}

/** Large cinematic project tile used across home and work routes. */
export function ProjectCard({ project, featured = false, index = 0 }: ProjectCardProps) {
  // SSR-safe: matches server output during hydration, then settles.
  const reduce = usePrefersReducedMotion();
  return (
    <Reveal delay={index * 0.08} className={featured ? "md:col-span-2" : undefined}>
      <motion.article
        className="panel card-hover sheen group flex h-full flex-col overflow-hidden rounded-3xl"
        whileHover={reduce ? undefined : { y: -4 }}
        whileTap={reduce ? undefined : { scale: 0.995 }}
        transition={{ type: "spring", stiffness: 360, damping: 28 }}
      >
        <Fireflies count={3} />
        <div
          className={`relative overflow-hidden border-b border-line ${
            featured ? "aspect-[16/9] sm:aspect-[21/9]" : "aspect-[16/10]"
          }`}
        >
          <ProjectVisual
            project={project}
            className="transition-transform duration-700 ease-out group-hover:scale-[1.03]"
            sizes={featured ? "(min-width: 768px) 60vw, 100vw" : "(min-width: 768px) 50vw, 100vw"}
          />
          <span className="absolute left-4 top-4 rounded-full border border-linestrong bg-[var(--veil)] px-3 py-1 font-mono text-[0.65rem] tracking-[0.16em] text-accent">
            {PROJECT_KIND_LABELS[project.kind ?? "concept"]}
          </span>
          {project.liveUrl ? (
            <a
              href={project.liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Visit ${project.title} live site`}
              className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-linestrong bg-[var(--veil)] px-3 py-1 font-mono text-[0.62rem] tracking-[0.16em] text-accent uppercase transition hover:bg-accentsoft"
            >
              Live site
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </a>
          ) : null}
        </div>

        <div className="flex flex-1 flex-col gap-4 p-6 sm:p-7">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-xs tracking-[0.2em] text-faint">{project.index}</span>
            <span className="rounded-full border border-line px-3 py-1 text-[0.7rem] tracking-wide text-accent">
              {project.categoryLabel}
            </span>
          </div>

          <h3 className="type-card">{project.title}</h3>
          <p className="text-sm leading-relaxed text-dim">{project.summary}</p>

          <ul className="mt-auto flex flex-wrap gap-2 pt-2">
            {project.stack.slice(0, 4).map((tech) => (
              <li
                key={tech}
                className="rounded-full bg-accentsoft px-2.5 py-1 text-[0.7rem] text-dim"
              >
                {tech}
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2">
            <Link
              href={`/work/${project.slug}`}
              className="inline-flex items-center gap-2 rounded-full font-display text-sm text-ink transition group-hover:text-accent"
              aria-label={`View case study: ${project.title}`}
            >
              View case study
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
            {project.liveUrl ? (
              <a
                href={project.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full font-display text-sm text-dim transition hover:text-accent"
              >
                Visit live site
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </div>
      </motion.article>
    </Reveal>
  );
}
