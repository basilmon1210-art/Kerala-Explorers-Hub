import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://keralaexplores.com";

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin/",
        "/moderator/",
        "/auth/",
        "/api/",
        "/stories/write",
        "/stories/my-stories",
      ],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
