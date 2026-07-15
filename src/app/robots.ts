import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/admin",
          "/admin/",
          "/chat",
          "/chat/",
          "/settings",
          "/subscribe",
          "/forgot-password",
          "/reset-password",
          "/en/admin",
          "/en/admin/",
          "/en/chat",
          "/en/chat/",
          "/en/settings",
          "/en/subscribe",
          "/en/forgot-password",
          "/en/reset-password",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
