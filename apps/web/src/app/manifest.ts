import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BOMI",
    short_name: "BOMI",
    description: "Business Operations and Management Infrastructure",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f1ea",
    theme_color: "#0e1a24",
    lang: "en",
  };
}
