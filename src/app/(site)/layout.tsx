import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { getSettings } from "@/lib/settings";
import { isBlogEnabled } from "@/lib/blog";

export default async function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const showBlog = isBlogEnabled(await getSettings());

  return (
    <>
      <Header showBlog={showBlog} />
      <main className="min-h-screen">{children}</main>
      <Footer showBlog={showBlog} />
    </>
  );
}
