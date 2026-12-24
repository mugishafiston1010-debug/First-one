import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { CaptureSource } from "@/components/help/Source";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <CaptureSource />
      <Header />
      <main id="main">{children}</main>
      <Footer />
    </>
  );
}
