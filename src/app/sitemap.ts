import { unstable_rethrow } from "next/navigation";
import type { MetadataRoute } from "next";
import { fetchDistricts, fetchCategories } from "@/services/taxonomyService";
import { fetchPublishedCards } from "@/services/destinationService";
import { fetchStorySitemapEntries } from "@/services/storyService";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://keralaexplores.com";

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/destinations`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/districts`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/categories`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/stories`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/search`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];

  try {
    const [districts, categories, destinations, stories] = await Promise.all([
      fetchDistricts(),
      fetchCategories(),
      fetchPublishedCards(),
      fetchStorySitemapEntries(),
    ]);

    const districtRoutes: MetadataRoute.Sitemap = districts.map((d) => ({
      url: `${baseUrl}/districts/${d.slug}`,
      lastModified: new Date(d.updated_at || Date.now()),
      changeFrequency: "weekly",
      priority: 0.7,
    }));

    const categoryRoutes: MetadataRoute.Sitemap = categories.map((c) => ({
      url: `${baseUrl}/categories/${c.slug}`,
      lastModified: new Date(c.updated_at || Date.now()),
      changeFrequency: "weekly",
      priority: 0.7,
    }));

    const destinationRoutes: MetadataRoute.Sitemap = destinations.map((dest) => ({
      url: `${baseUrl}/destinations/${dest.slug}`,
      lastModified: new Date(dest.updated_at || Date.now()),
      changeFrequency: "weekly",
      priority: 0.8,
    }));

    const storyRoutes: MetadataRoute.Sitemap = stories.map((s) => ({
      url: `${baseUrl}/stories/${s.slug}`,
      lastModified: new Date(s.updated_at || s.created_at || Date.now()),
      changeFrequency: "monthly",
      priority: 0.6,
    }));

    return [
      ...staticRoutes,
      ...districtRoutes,
      ...categoryRoutes,
      ...destinationRoutes,
      ...storyRoutes,
    ];
  } catch (err) {
    unstable_rethrow(err);
    return staticRoutes;
  }
}
