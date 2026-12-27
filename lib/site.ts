import { brand } from "@/lib/brand.mjs";

export const site = {
  name: brand.name,
  shortName: brand.name,
  tagline: "Nebraska's I-80 corridor, covered daily",
  description:
    "Daily news from the I-80 corridor in Nebraska: crashes, closures, weather, construction and the towns from Omaha to Kimball.",
  url: (process.env.NEXT_PUBLIC_SITE_URL || "https://www.i80things.com").replace(
    /\/$/,
    "",
  ),
  locale: "en_US",
  language: "en-US",
  timeZone: "America/Chicago",
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hello@i80things.com",
  instagram: "i80.things",
  instagramUrl: "https://www.instagram.com/i80.things/",
  adsenseClient: process.env.NEXT_PUBLIC_ADSENSE_CLIENT || "",
  adsensePubId: process.env.ADSENSE_PUB_ID || "",
  founded: 2026,
  corridor: "I-80 in Nebraska · Mile 454 (Omaha) to Mile 22 (Kimball)",
} as const;

export const nav = [
  { href: "/news", label: "Latest" },
  {
    href: "/conditions",
    label: "Conditions",
    children: [
      { href: "/is-i-80-closed", label: "Is I-80 closed?" },
      { href: "/conditions", label: "Statewide conditions" },
      { href: "/conditions/omaha", label: "Omaha conditions" },
      { href: "/conditions/lincoln", label: "Lincoln conditions" },
      { href: "/conditions/kearney", label: "Kearney conditions" },
      { href: "/conditions/north-platte", label: "North Platte conditions" },
      { href: "/conditions#towns", label: "All towns" },
      { href: "/cameras", label: "Live cameras" },
      { href: "/construction", label: "Construction tracker" },
    ],
  },
  {
    href: "/driving-across-nebraska",
    label: "Plan a trip",
    children: [
      { href: "/driving-across-nebraska", label: "Driving across Nebraska" },
      { href: "/things-to-do", label: "Things to do" },
      { href: "/gas", label: "Gas stations" },
      { href: "/truck-stops", label: "Truck stops" },
      { href: "/hotels", label: "Hotels" },
      { href: "/restaurants", label: "Restaurants" },
      { href: "/rest-areas", label: "Rest areas" },
    ],
  },
  {
    href: "/exits",
    label: "Exits & data",
    children: [
      { href: "/exits", label: "Exit guide" },
      { href: "/truck-parking", label: "Truck parking" },
      { href: "/demographics", label: "Town demographics" },
      { href: "/distances", label: "Distances & times" },
    ],
  },
  { href: "/cities", label: "Towns" },
  { href: "/topics", label: "Topics" },
  { href: "/about", label: "About" },
] as const;
