import { DevoirsCalendar } from "@/components/devoirs/devoirs-calendar";

export const metadata = {
  title: "Calendrier des devoirs | CSM Niangon",
  description: "Consultez les devoirs à rendre et les examens à venir.",
};

export default function DevoirsPage() {
  return (
    <main className="min-h-screen bg-background">
      <div className="container max-w-7xl px-4 py-8 sm:py-12">
        <DevoirsCalendar />
      </div>
    </main>
  );
}
