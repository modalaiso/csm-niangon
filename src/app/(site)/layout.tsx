import { getActiveAnnouncements } from "@/app/actions/announcements";
import { AnnouncementPopup } from "@/components/announcements/announcement-popup";

export default async function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const announcements = await getActiveAnnouncements();

  return (
    <>
      {children}
      <AnnouncementPopup announcements={announcements} />
    </>
  );
}
