import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kasubi Smart Coop",
    short_name: "Kasubi",
    description: "Monitoring kandang Smart Coop Kasubi.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f5f6f2",
    theme_color: "#1e6b3c",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }]
  };
}
