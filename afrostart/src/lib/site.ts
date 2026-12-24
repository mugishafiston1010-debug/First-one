export const SITE_NAME = "AfroStart Russia";
/** Public address. On Vercel it is found automatically when NEXT_PUBLIC_SITE_URL is not set. Server code only. */
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(/\/$/, "");
export const SITE_DESCRIPTION =
  "Guides, city information, trusted services and opportunities for African students studying and living in Russia.";
