import { Reveal } from "@/components/animations/Reveal";
import { SectionHeading } from "@/components/ui/Section";
import type { ProcessStep } from "@/types";

/** Scene 5 — The Trail: work process revealed as an illuminated path. */
export function ProcessTrail({ steps }: { steps: ProcessStep[] }) {
  return (
    <section
      id="process"
      aria-labelledby="process-title"
      className="process-section section-surface section-deep relative overflow-hidden py-24 md:py-32"
    >
      <div className="shell relative z-10">
        <SectionHeading
          id="process-title"
          eyebrow="Work process"
          title="From Idea to Launch."
          lead="A clear trail through five stages — visible from the start, whether or not anything is animating."
        />

        <div className="relative mt-14">
          <div
            aria-hidden="true"
            className="absolute bottom-4 left-7 top-4 w-px bg-line md:left-1/2"
          />
          <div
            aria-hidden="true"
            className="process-progress-fill absolute bottom-4 left-7 top-4 w-px origin-top md:left-1/2"
          />

          <ol className="flex flex-col gap-10">
            {steps.map((step, index) => (
              <li key={step.number} className="relative">
                <Reveal delay={index * 0.04}>
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-0 grid h-14 w-14 place-items-center rounded-full border border-linestrong bg-panelsolid font-display text-sm text-accent shadow-[0_0_28px_-8px_rgba(99,245,231,0.9)]"
                  >
                    {step.number}
                  </span>
                  <div className="flex flex-col gap-2 pl-20 sm:pl-24">
                    <h3 className="type-card">{step.title}</h3>
                    <p className="max-w-xl text-sm leading-relaxed text-dim sm:text-base">
                      {step.body}
                    </p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
