"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Mail, Menu, X } from "lucide-react";
import { ContactForm } from "@/components/contact/ContactForm";
import { ProjectVisual } from "@/components/ui/ProjectVisual";
import { GithubIcon } from "@/components/ui/GithubIcon";
import { SITE } from "@/lib/site";
import { setSelectedWorld } from "@/lib/world-selection";
import type { Project, SkillGroup } from "@/types";

interface NeonWorldProps {
  projects: Project[];
  skillGroups: SkillGroup[];
}

export function NeonWorld({ projects, skillGroups }: NeonWorldProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.world = "neon";
    setSelectedWorld("neon");
    return () => {
      delete document.documentElement.dataset.world;
    };
  }, []);

  return (
    <div className="neon-world">
      <div className="neon-world-grid" aria-hidden="true" />
      <div className="neon-world-haze" aria-hidden="true" />

      <header className="neon-nav">
        <Link className="neon-brand" href="/" aria-label="Neon World home">
          <span className="neon-brand-mark">SI</span>
          <span>
            <strong>T. M. SAIFUL ISLAM</strong>
            <small>Digital systems engineer</small>
          </span>
        </Link>
        <nav className="neon-nav-links" aria-label="Neon World navigation">
          <a href="#about">Profile</a>
          <a href="#skills">Systems</a>
          <a href="#projects">Projects</a>
          <a href="#contact">Contact</a>
        </nav>
        <div className="neon-nav-actions">
          <Link className="neon-world-switch" href="/worlds">Worlds</Link>
          <button
            type="button"
            className="neon-menu-button"
            aria-expanded={menuOpen}
            aria-controls="neon-mobile-nav"
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            onClick={() => setMenuOpen((value) => !value)}
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
        {menuOpen ? (
          <nav id="neon-mobile-nav" className="neon-mobile-nav" aria-label="Mobile navigation">
            <a href="#about" onClick={() => setMenuOpen(false)}>Profile</a>
            <a href="#skills" onClick={() => setMenuOpen(false)}>Systems</a>
            <a href="#projects" onClick={() => setMenuOpen(false)}>Projects</a>
            <a href="#contact" onClick={() => setMenuOpen(false)}>Contact</a>
            <Link href="/worlds" onClick={() => setMenuOpen(false)}>World selection</Link>
          </nav>
        ) : null}
      </header>

      <main>
        <section className="neon-hero" aria-labelledby="neon-hero-title">
          <div className="neon-signal" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="neon-hero-copy">
            <p className="neon-kicker"><span /> Available for selected builds</p>
            <h1 id="neon-hero-title">
              Build systems that
              <em> move at your speed.</em>
            </h1>
            <p>
              Full-stack web development, commerce systems and measurable growth infrastructure
              for ambitious digital products.
            </p>
            <div className="neon-hero-actions">
              <a href="#projects" className="neon-primary">
                View selected work <ArrowRight aria-hidden="true" />
              </a>
              <a href="#contact" className="neon-secondary">Start a project</a>
            </div>
          </div>

          <div className="neon-hero-visual" aria-label="Neon system visualization">
            <div className="neon-orb">
              <span className="neon-orb-core" />
              <span className="neon-orb-ring neon-orb-ring--one" />
              <span className="neon-orb-ring neon-orb-ring--two" />
              <span className="neon-orb-axis" />
            </div>
            <div className="neon-data-stream neon-data-stream--one" />
            <div className="neon-data-stream neon-data-stream--two" />
          </div>
        </section>

        <section id="about" className="neon-section neon-profile" aria-labelledby="neon-profile-title">
          <div className="neon-section-heading">
            <p>01 / Profile</p>
            <h2 id="neon-profile-title">From interface to infrastructure.</h2>
          </div>
          <div className="neon-profile-copy">
            <p>
              I design and build digital experiences where engineering, commerce and conversion
              measurement work as one system.
            </p>
            <p>
              The focus is practical: fast interfaces, maintainable architecture, clear handoffs
              and dependable operations after launch.
            </p>
          </div>
        </section>

        <section id="skills" className="neon-section" aria-labelledby="neon-skills-title">
          <div className="neon-section-heading">
            <p>02 / Capabilities</p>
            <h2 id="neon-skills-title">Core systems</h2>
          </div>
          <div className="neon-systems">
            {skillGroups.slice(0, 4).map((group, index) => (
              <article key={group.id} className="neon-system">
                <div className="neon-system-top">
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <span className="neon-system-status">Operational</span>
                </div>
                <h3>{group.title}</h3>
                <p>{group.blurb}</p>
                <ul>
                  {group.items.slice(0, 5).map((item) => (
                    <li key={item.name}>{item.name}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section id="projects" className="neon-section" aria-labelledby="neon-projects-title">
          <div className="neon-section-heading neon-section-heading--projects">
            <div>
              <p>03 / Selected work</p>
              <h2 id="neon-projects-title">Built to be used.</h2>
            </div>
            <Link href="/work">
              Full archive <ArrowUpRight aria-hidden="true" />
            </Link>
          </div>
          <div className="neon-project-grid">
            {projects.slice(0, 4).map((project) => (
              <article key={project.slug} className="neon-project">
                <Link href={`/work/${project.slug}`} className="neon-project-image">
                  <ProjectVisual project={project} sizes="(min-width: 900px) 48vw, 100vw" />
                  <span>Open case study</span>
                </Link>
                <div className="neon-project-meta">
                  <p>{project.categoryLabel}</p>
                  <span>{project.index}</span>
                </div>
                <h3>{project.title}</h3>
                <p>{project.summary}</p>
                <ul>
                  {project.stack.slice(0, 4).map((tech) => <li key={tech}>{tech}</li>)}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section id="contact" className="neon-section neon-contact" aria-labelledby="neon-contact-title">
          <div className="neon-section-heading">
            <p>04 / Contact</p>
            <h2 id="neon-contact-title">Start the next build.</h2>
          </div>
          <div className="neon-contact-grid">
            <aside>
              <p>
                Share the goal, the constraints and the timeline. The next step will be practical
                and direct.
              </p>
              <div className="neon-contact-links">
                <a href={`mailto:${SITE.email}`}><Mail aria-hidden="true" /> {SITE.email}</a>
                <a href={SITE.github} target="_blank" rel="noopener noreferrer">
                  <GithubIcon /> GitHub / {SITE.githubHandle}
                </a>
              </div>
            </aside>
            <ContactForm />
          </div>
        </section>
      </main>
    </div>
  );
}
