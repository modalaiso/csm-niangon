"use client";

import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Filter,
  LayoutGrid,
  List,
  MoreHorizontal,
} from "lucide-react";
import { useMemo, useState } from "react";

type Assignment = {
  id: number;
  date: Date;
  subject: string;
  title: string;
  level: string;
  color: string;
  bg: string;
};

const LEVELS = [
  "Tous les niveaux",
  "6ème",
  "5ème",
  "4ème",
  "3ème",
  "Seconde",
  "Première",
  "Terminale",
];

const MONTH_FORMATTER = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric",
});

function sameDay(first: Date, second: Date) {
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

function getCalendarDateClass(isToday: boolean, isInMonth: boolean) {
  if (isToday) return "bg-primary font-bold text-white";
  if (isInMonth) return "text-foreground";
  return "text-muted-foreground/50";
}

function dateAtDay(month: Date, day: number) {
  return new Date(month.getFullYear(), month.getMonth(), day, 12);
}

export function DevoirsCalendar() {
  const today = useMemo(() => new Date(), []);
  const [month, setMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1, 12),
  );
  const [level, setLevel] = useState("Tous les niveaux");
  const [view, setView] = useState<"calendar" | "list">("calendar");

  const assignments = useMemo<Assignment[]>(() => {
    const year = month.getFullYear();
    const currentMonth = month.getMonth();
    const count = new Date(year, currentMonth + 1, 0).getDate();
    const days = [
      Math.min(3, count),
      Math.min(7, count),
      Math.min(11, count),
      Math.min(15, count),
      Math.min(18, count),
      Math.min(22, count),
      Math.min(26, count),
      count,
    ];

    return [
      {
        id: 1,
        date: dateAtDay(month, days[0]),
        subject: "Mathématiques",
        title: "Devoir sur les fonctions",
        level: "Première",
        color: "#2563eb",
        bg: "#eff6ff",
      },
      {
        id: 2,
        date: dateAtDay(month, days[1]),
        subject: "Français",
        title: "Commentaire composé",
        level: "Seconde",
        color: "#db2777",
        bg: "#fdf2f8",
      },
      {
        id: 3,
        date: dateAtDay(month, days[2]),
        subject: "Physique-Chimie",
        title: "Devoir sur les circuits",
        level: "Terminale",
        color: "#9333ea",
        bg: "#faf5ff",
      },
      {
        id: 4,
        date: dateAtDay(month, days[3]),
        subject: "Anglais",
        title: "Essay : My future city",
        level: "Terminale",
        color: "#ea580c",
        bg: "#fff7ed",
      },
      {
        id: 5,
        date: dateAtDay(month, days[4]),
        subject: "Mathématiques",
        title: "Devoir sur les suites",
        level: "Première",
        color: "#2563eb",
        bg: "#eff6ff",
      },
      {
        id: 6,
        date: dateAtDay(month, days[5]),
        subject: "Français",
        title: "Lecture cursive",
        level: "4ème",
        color: "#db2777",
        bg: "#fdf2f8",
      },
      {
        id: 7,
        date: dateAtDay(month, days[6]),
        subject: "Physique-Chimie",
        title: "Compte rendu de TP",
        level: "Seconde",
        color: "#9333ea",
        bg: "#faf5ff",
      },
      {
        id: 8,
        date: dateAtDay(month, days[7]),
        subject: "Anglais",
        title: "Vocabulaire - Unit 5",
        level: "6ème",
        color: "#ea580c",
        bg: "#fff7ed",
      },
    ];
  }, [month]);

  const filtered =
    level === "Tous les niveaux"
      ? assignments
      : assignments.filter((item) => item.level === level);

  const calendarDays = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1, 12);
    const mondayOffset = (first.getDay() + 6) % 7;
    const gridStart = new Date(first);
    gridStart.setDate(first.getDate() - mondayOffset);

    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + index);
      return date;
    });
  }, [month]);

  const upcoming = [...filtered]
    .sort((first, second) => first.date.getTime() - second.date.getTime())
    .slice(0, 5);

  function changeMonth(offset: number) {
    setMonth(
      (current) =>
        new Date(current.getFullYear(), current.getMonth() + offset, 1, 12),
    );
  }

  return (
    <div>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1 text-sm font-semibold text-primary">
            Espace scolaire
          </p>
          <h1 className="text-2xl font-bold text-foreground sm:text-3xl">
            Calendrier des devoirs
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Retrouvez les devoirs à venir selon votre niveau.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:flex-none">
            <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <select
              value={level}
              onChange={(event) => setLevel(event.target.value)}
              aria-label="Filtrer par niveau"
              className="h-10 w-full appearance-none rounded-full border border-border bg-background pl-9 pr-8 text-sm outline-none ring-offset-background focus:ring-2 focus:ring-ring sm:w-48"
            >
              {LEVELS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div className="flex shrink-0 rounded-full border border-border bg-background p-1">
            <button
              type="button"
              onClick={() => setView("calendar")}
              aria-label="Vue calendrier"
              aria-pressed={view === "calendar"}
              className={`flex h-8 w-8 items-center justify-center rounded-full ${
                view === "calendar"
                  ? "bg-primary text-white"
                  : "text-muted-foreground"
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              aria-label="Vue liste"
              aria-pressed={view === "list"}
              className={`flex h-8 w-8 items-center justify-center rounded-full ${
                view === "list"
                  ? "bg-primary text-white"
                  : "text-muted-foreground"
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section className="overflow-hidden rounded-2xl border border-border bg-card">
          <header className="flex h-16 items-center justify-between border-b border-border px-4 sm:px-5">
            <h2 className="text-base font-bold capitalize text-foreground sm:text-lg">
              {MONTH_FORMATTER.format(month)}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setMonth(
                    new Date(today.getFullYear(), today.getMonth(), 1, 12),
                  )
                }
                className="mr-1 hidden h-8 rounded-full px-3 text-xs font-semibold text-muted-foreground hover:bg-muted sm:block"
              >
                Aujourd&apos;hui
              </button>
              <button
                type="button"
                onClick={() => changeMonth(-1)}
                aria-label="Mois précédent"
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => changeMonth(1)}
                aria-label="Mois suivant"
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </header>

          {view === "calendar" ? (
            <div>
              <div className="grid grid-cols-7 border-b border-border">
                {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map(
                  (day) => (
                    <div
                      key={day}
                      className="py-2 text-center text-[11px] font-semibold uppercase text-muted-foreground"
                    >
                      {day}
                    </div>
                  ),
                )}
              </div>
              <div className="grid grid-cols-7">
                {calendarDays.map((date) => {
                  const inMonth = date.getMonth() === month.getMonth();
                  const dayAssignments = filtered.filter((item) =>
                    sameDay(item.date, date),
                  );
                  return (
                    <div
                      key={date.toISOString()}
                      className={`min-h-24 border-b border-r border-border p-1.5 sm:min-h-28 sm:p-2 ${
                        inMonth ? "bg-card" : "bg-muted/40"
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${getCalendarDateClass(
                          sameDay(date, today),
                          inMonth,
                        )}`}
                      >
                        {date.getDate()}
                      </span>
                      <div className="mt-1 space-y-1">
                        {dayAssignments.slice(0, 2).map((item) => (
                          <div
                            key={item.id}
                            title={`${item.subject} - ${item.title}`}
                            className="truncate rounded-md border-l-2 px-1.5 py-1 text-[10px] font-semibold sm:text-xs"
                            style={{
                              borderLeftColor: item.color,
                              backgroundColor: item.bg,
                              color: item.color,
                            }}
                          >
                            <span className="hidden sm:inline">
                              {item.subject}
                            </span>
                            <span className="sm:hidden">
                              {item.subject.slice(0, 3)}
                            </span>
                          </div>
                        ))}
                        {dayAssignments.length > 2 && (
                          <div className="text-[10px] text-muted-foreground">
                            +{dayAssignments.length - 2}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {filtered.length === 0 ? (
                <div className="py-16 text-center text-sm text-muted-foreground">
                  Aucun devoir pour ce niveau.
                </div>
              ) : (
                [...filtered]
                  .sort(
                    (first, second) =>
                      first.date.getTime() - second.date.getTime(),
                  )
                  .map((item) => (
                    <article
                      key={item.id}
                      className="flex items-center gap-3 px-4 py-4 sm:px-5"
                    >
                      <span
                        className="h-10 w-1 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {item.subject} · {item.level}
                        </p>
                      </div>
                      <time className="shrink-0 text-right text-xs font-medium text-muted-foreground">
                        {item.date.toLocaleDateString("fr-FR", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </time>
                    </article>
                  ))
              )}
            </div>
          )}
        </section>

        <aside className="h-fit rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground">À venir</h2>
            <CalendarDays className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-3 space-y-1">
            {upcoming.map((item) => (
              <article
                key={item.id}
                className="flex gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-muted/60"
              >
                <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-muted">
                  <span className="text-sm font-bold text-foreground">
                    {item.date.getDate()}
                  </span>
                  <span className="text-[9px] font-semibold uppercase text-muted-foreground">
                    {item.date.toLocaleDateString("fr-FR", { month: "short" })}
                  </span>
                </div>
                <div className="min-w-0 pt-0.5">
                  <p className="truncate text-xs font-semibold text-foreground">
                    {item.title}
                  </p>
                  <p
                    className="mt-1 text-[11px] font-medium"
                    style={{ color: item.color }}
                  >
                    {item.subject} · {item.level}
                  </p>
                </div>
                <MoreHorizontal className="ml-auto h-4 w-4 shrink-0 text-muted-foreground" />
              </article>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
