/**
 * Route → ecosystem variant map.
 *
 * Kept in its own tiny module so importing the mapping never drags the
 * (unused) SVG art data from `EcosystemArt.tsx` into the client bundle.
 */
export type EcosystemVariant =
  | "arrival"
  | "temple"
  | "observatory"
  | "forge"
  | "vault"
  | "sanctuary"
  | "nexus";

export function variantFromPath(pathname: string): EcosystemVariant {
  if (pathname.startsWith("/about")) return "temple";
  if (pathname.startsWith("/skills")) return "observatory";
  if (pathname.startsWith("/services")) return "forge";
  if (pathname.startsWith("/work")) return "vault";
  if (pathname.startsWith("/insights")) return "sanctuary";
  if (pathname.startsWith("/contact")) return "nexus";
  return "arrival";
}
