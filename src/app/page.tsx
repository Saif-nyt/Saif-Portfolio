import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Reveal } from "@/components/animations/Reveal";
import { ArticleCard } from "@/components/insights/ArticleCard";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { AboutPreview } from "@/components/sections/AboutPreview";
import { FinalCta } from "@/components/sections/FinalCta";
import { Hero } from "@/components/sections/Hero";
import { JourneyWaypoint } from "@/components/jungle/JourneyWaypoint";
import { SanctuaryDirectory } from "@/components/jungle/SanctuaryDirectory";
import { GuardianCue } from "@/components/jungle/GuardianCue";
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
 * Home = Arrival Valley.
 *
 * The server-rendered `fallback` is the real portfolio: it ships in the HTML
 * (SEO / no-JS / no-WebGL) and is what Quick mode shows. For the Living Forest
 * journey its content is grouped into six chapters — Entering the Forest,
 * The Forgotten Temple, The Guardian's Territory, The Waterfall Discovery,
 * The Enchanted Clearing and The Portfolio Sanctuary. Every section, link and
 * piece of copy is unchanged; only the environmental framing around them is.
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
          {/* 01 — Entering the Forest */}
          <div id="journey-entrance" data-journey-zone="entrance">
            <Hero />
          </div>

          {/* 02 — The Forgotten Temple */}
          <div id="journey-temple" data-journey-zone="temple">
            <JourneyWaypoint number="02" title="The Forgotten Temple" note="Roots & Story" />
            <div className="jj-encounter jj-encounter--short" aria-hidden="true" />
            <AboutPreview />
          </div>

          {/* 03 — The Guardian's Territory */}
          <div id="journey-guardian" data-journey-zone="guardian">
            <JourneyWaypoint
              number="03"
              title="The Guardian's Territory"
              note="Capabilities & Services"
            />
            <div className="jj-encounter jj-encounter--guardian">
              <div className="jj-encounter-inner">
                <p className="jj-encounter-note">
                  A guardian keeps watch beneath the old roots. Move gently — it may come closer.
                </p>
                <GuardianCue />
              </div>
            </div>
            {skillGroups.length > 0 ? <SkillsEcosystem groups={skillGroups} /> : null}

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

          {/* 04 — The Waterfall Discovery */}
          <div id="journey-waterfall" data-journey-zone="waterfall">
            <JourneyWaypoint
              number="04"
              title="The Waterfall Discovery"
              note="Selected Work"
            />
            <div className="jj-encounter jj-encounter--waterfall">
              <div className="jj-encounter-inner">
                <p className="jj-encounter-note">
                  The water remembers every traveller. Stay a moment — something rare may rise
                  through the mist.
                </p>
              </div>
            </div>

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
              </div>
            </section>
          </div>

          {/* 05 — The Enchanted Clearing */}
          <div id="journey-clearing" data-journey-zone="clearing">
            <JourneyWaypoint
              number="05"
              title="The Enchanted Clearing"
              note="Process & Field Notes"
            />
            <div className="jj-encounter jj-encounter--short" aria-hidden="true" />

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

          {/* 06 — The Portfolio Sanctuary */}
          <div id="journey-sanctuary" data-journey-zone="sanctuary">
            <JourneyWaypoint
              number="06"
              title="The Portfolio Sanctuary"
              note="Let's Build Together"
            />
            <FinalCta />
            <SanctuaryDirectory />
          </div>
        </div>
      }
    />
  );
}
