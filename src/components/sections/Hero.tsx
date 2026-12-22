"use client";

import { ArrowDown, MessageCircle } from "lucide-react";
import { motion } from "motion/react";
import { usePrefersReducedMotion } from "@/lib/hooks";
import { Reveal } from "@/components/animations/Reveal";
import { DialogueTicker } from "@/components/sections/DialogueTicker";
import { ActionLink } from "@/components/ui/ActionLink";
import { CountUp } from "@/components/ui/CountUp";
import { SITE } from "@/lib/site";

/** Scene 1 — Arrival: the cinematic full-screen opening. */
export function Hero() {
  // SSR-safe media query: server + hydration snapshot is `false`, then it
  // settles to the visitor's real preference without a hydration mismatch.
  const reduce = usePrefersReducedMotion();
  const hoverLift = reduce ? undefined : { y: -2 };
  const tap = reduce ? undefined : { scale: 0.98 };

  return (
    <section
      id="hero"
      aria-labelledby="hero-title"
      className="hero-section relative flex min-h-[100svh] flex-col justify-center overflow-hidden"
    >
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(78% 72% at 24% 52%, color-mix(in srgb, var(--bg) 66%, transparent), transparent 80%), radial-gradient(52% 44% at 84% 10%, color-mix(in srgb, var(--accent) 7%, transparent), transparent 72%)",
        }}
      />

      <div className="shell relative z-10 flex flex-col gap-7 pb-24 pt-32 md:pb-32 md:pt-44">
        <Reveal>
          <p className="eyebrow flex items-center gap-3">
            <span aria-hidden="true" className="anim-grow h-px w-10 bg-accent" />
            {SITE.eyebrow}
          </p>
        </Reveal>

        <Reveal delay={0.12}>
          <h1 id="hero-title" className="type-hero max-w-5xl">
            Building Digital Experiences{" "}
            <span className="text-gradient">Beyond the Ordinary.</span>
          </h1>
        </Reveal>

        <Reveal delay={0.24}>
          <p className="type-lead max-w-2xl">
            I&apos;m T. M. Saiful Islam — a web developer and digital growth specialist helping
            businesses build better websites, strengthen their online presence, and measure what
            matters.
          </p>
        </Reveal>

        <Reveal delay={0.34}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <motion.div
              className="flex"
              whileHover={hoverLift}
              whileTap={tap}
              transition={{ type: "spring", stiffness: 420, damping: 28 }}
            >
              <ActionLink href="/work" className="w-full sm:w-auto">
                Explore My Work
              </ActionLink>
            </motion.div>
            <motion.div
              className="flex"
              whileHover={hoverLift}
              whileTap={tap}
              transition={{ type: "spring", stiffness: 420, damping: 28 }}
            >
              <ActionLink href="/contact" variant="ghost" className="w-full sm:w-auto">
                Let&apos;s Work Together
              </ActionLink>
            </motion.div>
            <motion.div
              className="hidden lg:flex"
              whileHover={hoverLift}
              whileTap={tap}
              transition={{ type: "spring", stiffness: 420, damping: 28 }}
            >
              <ActionLink href={SITE.whatsappUrl} variant="ghost">
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Chat on WhatsApp
              </ActionLink>
            </motion.div>
          </div>
        </Reveal>

        <Reveal delay={0.44}>
          {/* w-fit keeps the pill hugging its content — as a block it stretched
              across the whole shell and read as an empty giant capsule. */}
          <motion.p
            className="anim-bob flex w-fit max-w-full flex-wrap items-center gap-x-3 gap-y-2 rounded-full border border-line bg-[var(--veil)] px-5 py-2.5 font-tech text-[0.78rem] text-dim"
            whileHover={reduce ? undefined : { scale: 1.015 }}
            transition={{ type: "spring", stiffness: 360, damping: 24 }}
          >
            <span className="text-accent">
              <CountUp value={SITE.projectsCompleted} /> Projects Completed
            </span>
            <span
              aria-hidden="true"
              className="anim-blink h-1 w-1 rounded-full bg-line"
              style={{ animationDelay: "1.2s" }}
            />
            <span>
              <CountUp value={SITE.experience} /> of Experience
            </span>
          </motion.p>
        </Reveal>

        <Reveal delay={0.52}>
          <DialogueTicker />
        </Reveal>
      </div>

      <motion.a
        href="#about"
        className="group absolute inset-x-0 bottom-6 z-10 mx-auto flex w-fit flex-col items-center gap-2 rounded-full bg-bgdeep/55 px-5 py-2 text-dim transition-colors hover:text-accent"
        aria-label="Scroll to explore the rest of the site"
        initial={reduce ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.9, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        whileHover={reduce ? undefined : { y: -3 }}
      >
        <span className="font-tech text-[0.62rem] tracking-[0.12em] uppercase">Explore</span>
        <ArrowDown className="anim-nudge h-4 w-4" aria-hidden="true" />
      </motion.a>
    </section>
  );
}
