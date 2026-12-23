import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Reveal } from "@/components/animations/Reveal";
import { ArticleCard } from "@/components/insights/ArticleCard";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { AboutPreview } from "@/components/sections/AboutPreview";
import { FinalCta } from "@/components/sections/FinalCta";
import { Hero } from "@/components/sections/Hero";
import { GuardianCue } from "@/components/jungle/GuardianCue";
import { SanctuaryDirectory } from "@/components/jungle/SanctuaryDirectory";
import { ProcessTrail } from "@/components/sections/ProcessTrail";
import { ServiceCard } from "@/components/services/ServiceCard";
import { SkillsEcosystem } from "@/components/skills/SkillsEcosystem";
import { ActionLink } from "@/components/ui/ActionLink";
import { SectionHeading } from "@/components/ui/Section";
import { ArrivalLocation } from "@/components/world/locations/ArrivalLocation";
import {
  getCachedArticles,
  getCachedProcessSteps,
  getCachedServices,
  getCachedSkillGroups,
} from "@/server/content-cache";
import { getCachedProjects } from "@/server/projects-cache";

/**
 * Home = The Forgotten Jungle.
 *
 * The server-rendered content is the complete portfolio — it ships in the HTML
 * for SEO, no-JS and no-WebGL visitors, and it is the whole page for Quick
 * mode. For the Living Forest journey (quick home) the page is arranged as
 * seven chapters, each a camera station on one continuous 3D trail:
 *
 *   01 The Forgotten Entrance  — Hero
 *   02 The Explorer's Clearing — AboutPreview
 *   03 The Ancient Archive     — SkillsEcosystem (+ guardian)
 *   04 The Hidden Workshop     — Services
 *   05 The Waterfall Crossing  — Selected work
 *   06 The Explorer's Journal  — Process + Insights
 *   07 The Portfolio Sanctuary — FinalCta + Sanctuary directory
 *
 * Every chapter's copy sits in a `.jj-panel` above the fixed WebGL canvas, so
 * adjacent chapters can never bleed into the active scene. All portfolio
 * content, links and section ids are unchanged.
 */
export default async function HomePage() {
  const [projects, articles, services, skillGroups, processSteps] = await Promise.all([
    getCachedProjects(),
    getCachedArticles(),
    getCachedServices(),
    getCachedSkillGroups(),
    getCachedProcessSteps(),
  ]);
  const featuredProjects = projects.slice(0, 3);
  const latestArticles = [...articles]
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, 3);

  return (
    <ArrivalLocation
      fallback={
        <div className="journey-root" data-journey-root>
          {/* 01 — The Forgotten Entrance */}
          <article
            id="journey-entrance"
            className="jj-chapter"
            data-jj-chapter="entrance"
            data-jj-side="left"
            data-journey-zone="entrance"
            aria-label="The Forgotten Entrance"
          >
            <div className="jj-scene-band" aria-hidden="true" />
            <div className="jj-panel jj-panel--hero">
              <Hero />
            </div>
          </article>

          {/* 02 — The Explorer's Clearing */}
          <article
            id="journey-clearing"
            className="jj-chapter"
            data-jj-chapter="clearing"
            data-jj-side="right"
            data-journey-zone="clearing"
            aria-label="The Explorer's Clearing"
          >
            <div className="jj-scene-band" aria-hidden="true" />
            <div className="jj-panel">
              <AboutPreview />
            </div>
          </article>

          {/* 03 — The Ancient Archive */}
          <article
            id="journey-archive"
            className="jj-chapter"
            data-jj-chapter="archive"
            data-jj-side="left"
            data-journey-zone="archive"
            aria-label="The Ancient Archive"
          >
            <div className="jj-scene-band" aria-hidden="true" />
            <div className="jj-panel">
              {skillGroups.length > 0 ? <SkillsEcosystem groups={skillGroups} /> : null}

              <div className="jj-note jj-note--guardian">
                <p className="jj-note-text">
                  A guardian keeps watch beneath the old roots. Move gently — it may come closer.
                  Tap the guardian in the glade, or acknowledge it here.
                </p>
                <GuardianCue />
              </div>
            </div>
          </article>

          {/* 04 — The Hidden Workshop */}
          <article
            id="journey-workshop"
            className="jj-chapter"
            data-jj-chapter="workshop"
            data-jj-side="right"
            data-journey-zone="workshop"
            aria-label="The Hidden Workshop"
          >
            <div className="jj-scene-band" aria-hidden="true" />
            <div className="jj-panel">
              <section
                id="services"
                aria-labelledby="services-title"
                className="section-surface section-warm relative overflow-hidden py-24 md:py-32"
              >
                <div className="shell relative z-10 flex flex-col gap-12">
                  <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                    <SectionHeading
                      id="services-title"
                      eyebrow="Services"
                      title="What I Build."
                      lead="Illuminated structures in one ecosystem — each service is a discipline, and they compose into larger engagements."
                    />
                    <Reveal delay={0.1} className="shrink-0">
                      <Link
                        href="/services"
                        className="inline-flex items-center gap-2 whitespace-nowrap rounded-full font-display text-sm text-accent underline-offset-4 hover:underline"
                      >
                        View all services
                        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Reveal>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {services.length > 0 ? (
                      services.map((service, index) => (
                        <ServiceCard key={service.slug} service={service} index={index} />
                      ))
                    ) : (
                      <p
                        role="status"
                        className="panel rounded-3xl p-8 text-center text-dim sm:col-span-2 lg:col-span-3"
                      >
                        Services are being catalogued right now — check back shortly.
                      </p>
                    )}
                  </div>
                </div>
              </section>
            </div>
          </article>

          {/* 05 — The Waterfall Crossing */}
          <article
            id="journey-waterfall"
            className="jj-chapter"
            data-jj-chapter="waterfall"
            data-jj-side="left"
            data-journey-zone="waterfall"
            aria-label="The Waterfall Crossing"
          >
            <div className="jj-scene-band" aria-hidden="true" />
            <div className="jj-panel">
              <section
                id="work"
                aria-labelledby="work-title"
                className="section-surface section-cool relative overflow-hidden py-24 md:py-32"
              >
                <div className="shell relative z-10 flex flex-col gap-12">
                  <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                    <SectionHeading
                      id="work-title"
                      eyebrow="Selected work"
                      title="Projects From the Field."
                      lead="Commerce builds, dashboards, measurement systems and creative work — each documented from the problem it solved to how it was shipped."
                    />
                    <Reveal delay={0.1} className="shrink-0">
                      <ActionLink href="/work" variant="ghost">
                        Explore all projects
                      </ActionLink>
                    </Reveal>
                  </div>

                  <div className="grid gap-5 md:grid-cols-2">
                    {featuredProjects.length > 0 ? (
                      featuredProjects.map((project, index) => (
                        <ProjectCard
                          key={project.slug}
                          project={project}
                          index={index}
                          featured={index === 0}
                        />
                      ))
                    ) : (
                      <p
                        role="status"
                        className="panel rounded-3xl p-8 text-center text-dim md:col-span-2"
                      >
                        Case studies are being prepared — the vault opens soon.
                      </p>
                    )}
                  </div>

                  <p className="jj-note jj-note--waterfall">
                    The water remembers every traveller. Stay a moment — something rare may rise
                    through the mist.
                  </p>
                </div>
              </section>
            </div>
          </article>

          {/* 06 — The Explorer's Journal */}
          <article
            id="journey-journal"
            className="jj-chapter"
            data-jj-chapter="journal"
            data-jj-side="right"
            data-journey-zone="journal"
            aria-label="The Explorer's Journal"
          >
            <div className="jj-scene-band" aria-hidden="true" />
            <div className="jj-panel">
              <ProcessTrail steps={processSteps} />

              <section
                id="insights"
                aria-labelledby="insights-title"
                className="section-surface section-warm relative overflow-hidden py-24 md:py-32"
              >
                <div className="shell relative z-10 flex flex-col gap-12">
                  <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                    <SectionHeading
                      id="insights-title"
                      eyebrow="Field notes"
                      title="Insights From the Explorer."
                      lead="Practical writing on web development, e-commerce platforms, Meta Ads and conversion tracking."
                    />
                    <Reveal delay={0.1}>
                      <Link
                        href="/insights"
                        className="inline-flex items-center gap-2 rounded-full font-display text-sm text-accent underline-offset-4 hover:underline"
                      >
                        Read all insights
                        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Reveal>
                  </div>

                  <div className="grid gap-5 md:grid-cols-3">
                    {latestArticles.length > 0 ? (
                      latestArticles.map((article, index) => (
                        <ArticleCard
                          key={article.slug}
                          article={article}
                          index={index}
                          titleAs="h3"
                        />
                      ))
                    ) : (
                      <p
                        role="status"
                        className="panel rounded-3xl p-8 text-center text-dim md:col-span-3"
                      >
                        Field notes are being written — new insights land here soon.
                      </p>
                    )}
                  </div>
                </div>
              </section>
            </div>
          </article>

          {/* 07 — The Portfolio Sanctuary */}
          <article
            id="journey-sanctuary"
            className="jj-chapter jj-chapter--sanctuary"
            data-jj-chapter="sanctuary"
            data-jj-side="center"
            data-journey-zone="sanctuary"
            aria-label="The Portfolio Sanctuary"
          >
            <div className="jj-arch-band" aria-hidden="true" />
            <div className="jj-scene-band" aria-hidden="true" />
            <div className="jj-panel">
              <FinalCta />
              <SanctuaryDirectory />
            </div>
          </article>
        </div>
      }
    />
  );
}
