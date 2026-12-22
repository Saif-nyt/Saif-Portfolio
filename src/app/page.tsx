import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Reveal } from "@/components/animations/Reveal";
import { ArticleCard } from "@/components/insights/ArticleCard";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { AboutPreview } from "@/components/sections/AboutPreview";
import { FinalCta } from "@/components/sections/FinalCta";
import { Hero } from "@/components/sections/Hero";
import { JourneyWaypoint } from "@/components/jungle/JourneyWaypoint";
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
 * The server-rendered `fallback` is the real portfolio: it is what ships in
 * the HTML (SEO / no-JS / no-WebGL) and what "Quick portfolio" mode shows.
 * Explore mode swaps it for the 3D valley on the client.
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
          <div id="journey-entrance" data-journey-zone="entrance">
            <Hero />
          </div>

          <div id="journey-explorer" data-journey-zone="explorer">
            <JourneyWaypoint number="02" title="The Canopy Settlement" note="Roots & Story" />
            <AboutPreview />
          </div>

          <div id="journey-skills" data-journey-zone="skills">
            <JourneyWaypoint
              number="03"
              title="The Forgotten Sanctuary"
              note="Capabilities & Services"
            />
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

          <div id="journey-forest" data-journey-zone="forest">
            <JourneyWaypoint
              number="04"
              title="The Waterfall Crossing"
              note="Work, Process & Field Notes"
            />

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

          <div id="journey-final" data-journey-zone="final">
            <JourneyWaypoint
              number="05"
              title="The Forest Observatory"
              note="Let's Build Together"
            />
            <FinalCta />
          </div>
        </div>
      }
    />
  );
}
