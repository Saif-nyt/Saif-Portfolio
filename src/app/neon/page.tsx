import type { Metadata } from "next";
import { NeonWorld } from "@/components/worlds/neon/NeonWorld";
import { getCachedProjects } from "@/server/projects-cache";
import { getCachedSkillGroups } from "@/server/content-cache";

export const metadata: Metadata = {
  title: "Neon World",
  description: "Explore T. M. Saiful Islam's portfolio in Neon World.",
  alternates: { canonical: "/neon" },
};

export default async function NeonWorldPage() {
  const [projects, skillGroups] = await Promise.all([
    getCachedProjects(),
    getCachedSkillGroups(),
  ]);

  return <NeonWorld projects={projects} skillGroups={skillGroups} />;
}
