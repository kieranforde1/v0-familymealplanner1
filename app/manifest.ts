import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Family Meal Planner",
    short_name: "Meal Planner",
    description: "Plan your family meals and generate shopping lists",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#F97316",
    icons: [
      { src: "/manifest-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/manifest-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  }
}
