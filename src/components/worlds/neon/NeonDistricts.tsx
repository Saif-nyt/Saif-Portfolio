import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Code2,
  ExternalLink,
  Mail,
  Radio,
  Signal,
} from "lucide-react";
import { ProjectVisual } from "@/components/ui/ProjectVisual";
import { GithubIcon } from "@/components/ui/GithubIcon";
import { NeonContactForm } from "./NeonContactForm";
import { SITE } from "@/lib/site";
import type { Project, SkillGroup } from "@/types";

interface NeonDistrictsProps {
  projects: Project[];
  skillGroups: SkillGroup[];
  aboutCapabilities: string[];
  avatar: string | null;
}

const skillCategories: Array<{
  code: string;
  title: string;
  items: string[];
}> = [
  {
    code: "FE",
    title: "Frontend Development",
    items: ["Next.js", "React", "TypeScript", "JavaScript", "HTML and CSS", "Tailwind CSS"],
  },
  {
    code: "BE",
    title: "Backend Development",
    items: [
      "Full-stack web development",
      "Backend and API integration",
      "Server-side tracking",
      "Facebook Conversion API",
      "Meta Pixel",
      "Event mapping and deduplication",
    ],
  },
  {
    code: "DB",
    title: "Databases & Data Flow",
    items: ["Firebase", "GA4", "Event mapping and deduplication", "Conversion tracking and debugging"],
  },
  {
    code: "CR",
    title: "Creative Development",
    items: [
      "Elementor",
      "Conversion-focused landing pages",
      "Creative testing and campaign measurement",
      "Shopify",
      "WordPress",
    ],
  },
  {
    code: "TL",
    title: "Tools & Platforms",
    items: ["Vercel", "Vite", "Base44", "Shopify", "WordPress", "Meta Ads"],
  },
];

function StopSection({
  id,
  district,
  index,
  kicker,
  title,
  lead,
  side,
  wide = false,
  headingLevel = 2,
  children,
}: {
  id: string;
  district: string;
  index: string;
  kicker: string;
  title: string;
  lead: string;
  side: "left" | "right";
  wide?: boolean;
  headingLevel?: 1 | 2;
  children: ReactNode;
}) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return (
    <section
      id={id}
      className="neon-stop"
      data-neon-district={district}
      aria-labelledby={`${id}-title`}
    >
      <div className="neon-stop-sticky">
        <div className={`neon-terminal neon-terminal--${side}${wide ? " neon-terminal--wide" : ""}`}>
          <div className="neon-terminal-chrome" aria-hidden="true">
            <span className="neon-terminal-index">LOC {index} / 05</span>
            <span className="neon-terminal-rule" />
            <span className="neon-terminal-status">
              <span className="neon-terminal-dot" />
              LIVE FEED
            </span>
          </div>
          <p className="neon-terminal-kicker">{kicker}</p>
          <Heading id={`${id}-title`} className="neon-terminal-title">
            {title}
          </Heading>
          <p className="neon-terminal-lead">{lead}</p>
          {children}
        </div>
      </div>
    </section>
  );
}

export function NeonDistricts({
  projects,
  skillGroups,
  aboutCapabilities,
  avatar,
}: NeonDistrictsProps) {
  const featuredProjects = projects.slice(0, 6);
  const intro =
    "I'm T. M. Saiful Islam, a web developer and digital growth specialist working across web development, e-commerce, performance marketing, and conversion tracking.";
  const focus =
    "I enjoy understanding how technology, customer experience, and marketing work together. My focus is building digital experiences that look distinctive, function reliably, and help businesses make better decisions.";

  return (
    <div className="neon-route" data-neon-route>
      {/* --------------------------------------------- 01 Entrance */}
      <StopSection
        id="neon-entrance"
        district="entrance"
        index="01"
        kicker="Neon City Entrance"
        title="SAIFUL ISLAM"
        lead="Full-Stack Developer · Digital Product Builder"
        side="left"
        headingLevel={1}
      >
        <div className="neon-hero-copy">
          <p>
            I build full-stack web applications, commerce systems and measurable growth
            infrastructure — designed to look distinctive, run reliably and move at the speed of
            your ambition.
          </p>
          <div className="neon-hero-actions">
            <a href="#neon-innovation" className="neon-btn neon-btn--primary">
              Explore Projects
              <ArrowRight aria-hidden="true" />
            </a>
            <a href="#neon-digital" className="neon-btn neon-btn--ghost">
              About Me
            </a>
          </div>
          <div className="neon-coordinate-row">
            <span>
              <Signal aria-hidden="true" /> DHAKA · BD
            </span>
            <span>23.8103° N / 90.4125° E</span>
            <span>SECTOR 01 / NIGHT</span>
          </div>
        </div>
      </StopSection>

      {/* --------------------------------------------- 02 Digital District */}
      <StopSection
        id="neon-digital"
        district="digital"
        index="02"
        kicker="Digital District · Profile"
        title="Built where code, commerce and measurement meet."
        lead="A practical engineer's view of products — from the first interface to the data behind it."
        side="right"
      >
        <div className="neon-profile-grid">
          <div className="neon-profile-copy">
            <p>{intro}</p>
            <p>{focus}</p>
            <div className="neon-stat-row">
              <div className="neon-stat">
                <strong>{SITE.experience}</strong>
                <span>of experience</span>
              </div>
              <div className="neon-stat">
                <strong>{SITE.projectsCompleted}</strong>
                <span>projects completed</span>
              </div>
              <div className="neon-stat">
                <strong>{skillGroups.length}</strong>
                <span>capability clusters</span>
              </div>
            </div>
          </div>
          <div className="neon-profile-side">
            <div className="neon-portrait-frame">
              {avatar ? (
                <Image
                  src={avatar}
                  alt="Portrait of T. M. Saiful Islam"
                  width={164}
                  height={196}
                  sizes="164px"
                  className="neon-portrait-image"
                />
              ) : (
                <span className="neon-portrait-fallback" aria-hidden="true">
                  SI
                </span>
              )}
              <span className="neon-portrait-scan" aria-hidden="true" />
            </div>
            <p className="neon-profile-label">IDENTITY VERIFIED</p>
            <ul className="neon-capability-list">
              {aboutCapabilities.map((capability) => (
                <li key={capability}>{capability}</li>
              ))}
            </ul>
            <div className="neon-inline-links">
              <Link href="/about">
                Full profile <ArrowUpRight aria-hidden="true" />
              </Link>
              <Link href="/work">
                Selected work <ArrowUpRight aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </StopSection>

      {/* --------------------------------------------- 03 Technology Core */}
      <StopSection
        id="neon-technology"
        district="technology"
        index="03"
        kicker="Technology Core · Systems"
        title="The stack behind the interface."
        lead="Capabilities drawn from the live portfolio data — organised as operational systems."
        side="left"
      >
        <div className="neon-skill-grid">
          {skillCategories.map((category) => (
            <article key={category.code} className="neon-skill-card">
              <div className="neon-skill-head">
                <span className="neon-skill-code">{category.code}</span>
                <span className="neon-skill-state">ONLINE</span>
              </div>
              <h3>{category.title}</h3>
              <ul>
                {category.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <div className="neon-source-strip">
          <span>Source clusters</span>
          {skillGroups.map((group) => (
            <span key={group.id} className="neon-source-chip">
              {group.title}
            </span>
          ))}
        </div>
      </StopSection>

      {/* --------------------------------------------- 04 Innovation District */}
      <StopSection
        id="neon-innovation"
        district="innovation"
        index="04"
        kicker="Innovation District · Selected work"
        title="Project displays along the district."
        lead="Real builds, live links and screenshots pulled from the portfolio archive."
        side="right"
      >
        <div className="neon-project-list">
          {featuredProjects.map((project) => (
            <article key={project.slug} className="neon-project-row">
              <Link
                href={`/work/${project.slug}`}
                className="neon-project-thumb"
                aria-label={`Open ${project.title} case study`}
              >
                <ProjectVisual project={project} sizes="132px" />
              </Link>
              <div className="neon-project-info">
                <div className="neon-project-topline">
                  <span className="neon-project-index">{project.index}</span>
                  <span className="neon-project-category">{project.categoryLabel}</span>
                </div>
                <h3>{project.title}</h3>
                <p>{project.summary}</p>
                <div className="neon-project-meta">
                  <span className="neon-project-stack">
                    {project.stack.slice(0, 4).join(" / ")}
                  </span>
                  <span className="neon-project-links">
                    {project.liveUrl ? (
                      <a
                        href={project.liveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${project.title} live demo (opens in a new tab)`}
                      >
                        Live demo <ExternalLink aria-hidden="true" />
                      </a>
                    ) : null}
                    {project.githubUrl ? (
                      <a
                        href={project.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${project.title} GitHub repository (opens in a new tab)`}
                      >
                        <GithubIcon /> GitHub
                      </a>
                    ) : null}
                    <Link href={`/work/${project.slug}`}>
                      Case study <ArrowUpRight aria-hidden="true" />
                    </Link>
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
        <div className="neon-section-footer">
          <Link href="/work" className="neon-text-link">
            Full project archive <ArrowRight aria-hidden="true" />
          </Link>
          <span>{featuredProjects.length} displays online</span>
        </div>
      </StopSection>

      {/* --------------------------------------------- 05 Communication Station */}
      <StopSection
        id="neon-communication"
        district="communication"
        index="05"
        kicker="Communication Station · Contact"
        title="Send a signal across the city."
        lead="Messages route into the existing portfolio admin inbox. Clear scope and honest next steps come back in the reply."
        side="left"
        wide
      >
        <div className="neon-contact-layout">
          <NeonContactForm />
          <aside className="neon-contact-aside" aria-label="Direct channels">
            <p className="neon-contact-aside-title">Direct channels</p>
            <a href={`mailto:${SITE.email}`} className="neon-channel-link">
              <Mail aria-hidden="true" />
              <span>
                <strong>Email</strong>
                {SITE.email}
              </span>
            </a>
            <a
              href={SITE.github}
              target="_blank"
              rel="noopener noreferrer"
              className="neon-channel-link"
            >
              <GithubIcon />
              <span>
                <strong>GitHub</strong>
                {SITE.githubHandle}
              </span>
            </a>
            <a href={SITE.whatsappUrl} target="_blank" rel="noopener noreferrer" className="neon-channel-link">
              <Radio aria-hidden="true" />
              <span>
                <strong>WhatsApp</strong>
                Direct message
              </span>
            </a>
            <div className="neon-signal-meter" aria-hidden="true">
              <Code2 />
              <span>UPLINK</span>
              <span className="neon-signal-bars">
                <i />
                <i />
                <i />
                <i />
              </span>
            </div>
            <p className="neon-contact-note">
              Prefer email? {SITE.email} reaches the same inbox directly.
            </p>
          </aside>
        </div>
      </StopSection>
    </div>
  );
}
