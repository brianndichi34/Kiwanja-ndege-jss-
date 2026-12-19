import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";

const FALLBACK_URL = "/kiwanja-ndege-report-logo-v2.png";

export const Route = createFileRoute("/api/link-logo")({
  server: {
    handlers: {
      GET: async () => {
        const sql = await getSql();
        const rows = await sql<{ link_logo_data: string }>`select link_logo_data from school_profile where id = 1`;
        const value = rows[0]?.link_logo_data || "";
        const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(value);
        if (!match) return new Response(null, { status: 302, headers: { location: FALLBACK_URL, "cache-control": "no-cache, max-age=0, must-revalidate" } });
        return new Response(Buffer.from(match[2].replace(/\s/g, ""), "base64"), {
          headers: {
            "content-type": match[1],
            "cache-control": "no-cache, max-age=0, must-revalidate",
            "x-content-type-options": "nosniff",
          },
        });
      },
    },
  },
});
