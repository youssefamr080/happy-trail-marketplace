import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "E-store — إدارة قطع الغيار وشهادات الموظفين" },
      { name: "description", content: "لوحة متابعة مخزون قطع الغيار وتنبيهات النواقص وصلاحية شهادات الموظفين." },
      { property: "og:title", content: "E-store — إدارة قطع الغيار وشهادات الموظفين" },
      { property: "og:description", content: "لوحة متابعة مخزون قطع الغيار وتنبيهات النواقص وصلاحية شهادات الموظفين." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  beforeLoad: () => {
    throw redirect({ to: "/dashboard" });
  },
});
