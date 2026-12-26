import type { Metadata } from "next";
import { NeonWorld } from "@/components/worlds/neon/NeonWorld";
import { getCachedProjects } from "@/server/projects-cache";
import { getCachedSettings, getCachedSkillGroups } from "@/server/content-cache";

export const metadata: Metadata = {
  title: "Neon World",
  description:
    "Walk through a neon-lit futuristic megacity — exploring the full-stack work, skills and contact channels of T. M. Saiful Islam in Neon World.",
  alternates: { canonical: "/neon" },
};

export default async function NeonWorldPage() {
  const [projects, skillGroups, settings] = await Promise.all([
    getCachedProjects(),
    getCachedSkillGroups(),
    getCachedSettings(),
  ]);

  return (
    <NeonWorld
      projects={projects}
      skillGroups={skillGroups}
      aboutCapabilities={settings.aboutCapabilities}
      avatar={settings.avatar}
    />
  );
}
