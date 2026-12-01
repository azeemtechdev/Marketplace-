import type { MetadataRoute } from "next";

// Search engines may list the public market, not people's private pages.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/account", "/admin", "/checkout", "/messages", "/orders", "/sell", "/report", "/auth"],
    },
  };
}
