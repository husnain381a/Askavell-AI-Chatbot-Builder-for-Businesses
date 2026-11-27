import type { MetadataRoute } from "next";
import { publicPages } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  return Object.values(publicPages).map(({ url }) => ({ url }));
}
