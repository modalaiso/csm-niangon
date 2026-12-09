import { ArrowUpRight, Clock, Mail, MapPin, Phone, Quote } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { getAboutContent } from "@/app/actions/about";
import { AboutIcon } from "@/components/about/about-icon";
import { Avatar } from "@/components/ui/avatar";
import { renderPostContent } from "@/lib/render-post-content";

export const metadata = {
  title: "À propos de nous | CSM Niangon",
  description:
    "Découvrez le CSM Niangon : notre histoire, nos valeurs et notre équipe.",
};

export const revalidate = 300;

function SectionHeading(
  props: Readonly<{
    eyebrow?: string;
    title: string;
    light?: boolean;
    center?: boolean;
  }>,
) {
  return (
    <div className={props.center ? "text-center" : undefined}>
      {props.eyebrow && (
        <p
          className={`text-xs font-bold uppercase tracking-[0.18em] ${
            props.light ? "text-white/80" : "text-primary"
          }`}
        >
          {props.eyebrow}
        </p>
      )}
      <span
        className={`mt-3 block h-1 w-12 bg-secondary ${props.center ? "mx-auto" : ""}`}
      />
      <h2
        className={`mt-4 text-3xl font-bold tracking-tight sm:text-4xl ${
          props.light ? "text-white" : "text-foreground"
        }`}
      >
        {props.title}
      </h2>
    </div>
  );
}

export default async function AboutPage() {
  await connection();

  const about = await getAboutContent();
  const { hero, presentation, director, contact } = about;
  const hasDirector = director.name.trim() || director.message.trim();

  return (
    <main className="min-h-screen bg-background">
      <section className="relative isolate overflow-hidden bg-[#10291b] text-white">
        <div
          aria-hidden="true"
          className="absolute -right-32 -top-40 -z-10 h-120 w-120 rounded-full border border-white/10"
        />
        <div
          aria-hidden="true"
          className="absolute -right-16 -top-24 -z-10 h-88 w-88 rounded-full border border-secondary/30"
        />
        <div className="container grid min-h-[34rem] items-center gap-10 px-4 py-14 md:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <div className="max-w-2xl">
            {hero.eyebrow && (
              <p className="flex items-center gap-3 text-xs font-bold uppercase tracking-[0.2em] text-secondary">
                <span className="h-px w-8 bg-secondary" aria-hidden="true" />
                {hero.eyebrow}
              </p>
            )}
            <h1 className="mt-6 text-4xl font-extrabold leading-[1.06] tracking-tight sm:text-5xl lg:text-6xl">
              {hero.title}
            </h1>
            {hero.subtitle && (
              <p className="mt-6 max-w-xl text-base leading-relaxed text-white/75 sm:text-lg">
                {hero.subtitle}
              </p>
            )}
            {hero.ctaLabel && hero.ctaHref && (
              <Link
                href={hero.ctaHref}
                className="mt-8 inline-flex min-h-12 items-center gap-3 bg-secondary px-6 py-3 text-sm font-bold text-secondary-foreground transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                {hero.ctaLabel}
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>
          <div className="relative">
            <div className="absolute -bottom-3 -left-3 h-24 w-24 border-b-4 border-l-4 border-secondary sm:-bottom-4 sm:-left-4 sm:h-32 sm:w-32" />
            <div className="relative aspect-[4/3] overflow-hidden border border-white/15 bg-white/5">
              <img
                src={hero.image || "/bg.png"}
                alt=""
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-linear-to-t from-[#10291b]/65 via-transparent to-transparent" />
              <p className="absolute bottom-5 left-5 text-xs font-bold uppercase tracking-[0.2em] text-white/90">
                CSM Niangon <span className="mx-2 text-secondary">/</span>{" "}
                Abidjan
              </p>
            </div>
          </div>
        </div>
      </section>

      {about.stats.length > 0 && (
        <section className="bg-[#10291b] py-12 text-white md:py-14">
          <div className="container px-4">
            <div className="mb-8 flex items-end justify-between gap-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-secondary">
                  L’établissement
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                  Le CSM en quelques chiffres
                </h2>
              </div>
              <span
                aria-hidden="true"
                className="hidden h-px flex-1 bg-white/20 sm:block"
              />
            </div>
            <div className="grid grid-cols-2 gap-y-7 md:grid-cols-4">
              {about.stats.map((stat, i) => (
                <div
                  key={`${stat.label}-${i}`}
                  className={`px-4 ${
                    i % 2 === 1 ? "border-l border-white/20" : ""
                  } ${i > 0 ? "md:border-l md:border-white/20" : ""}`}
                >
                  <p className="text-3xl font-extrabold tracking-tight text-secondary sm:text-4xl">
                    {stat.value}
                  </p>
                  <p className="mt-2 text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-white/75 sm:text-xs">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="container grid items-center gap-10 px-4 py-16 md:py-24 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div className="max-w-xl">
          <SectionHeading
            eyebrow={presentation.eyebrow}
            title={presentation.title}
          />
          <div className="mt-7">{renderPostContent(presentation.body)}</div>
        </div>
        {presentation.image && (
          <div className="relative pl-3 pt-3 sm:pl-5 sm:pt-5">
            <div className="absolute inset-0 border border-primary/25" />
            <img
              src={presentation.image}
              alt={presentation.title}
              className="relative aspect-[5/4] w-full object-cover"
            />
          </div>
        )}
      </section>

      {about.values.length > 0 && (
        <section className="border-y border-border bg-muted/40 py-16 md:py-20">
          <div className="container px-4">
            <SectionHeading
              eyebrow="Nos valeurs"
              title="Apprendre, grandir, réussir"
            />
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {about.values.map((value, i) => (
                <article
                  key={`${value.title}-${i}`}
                  className="flex min-h-52 flex-col border border-border border-t-2 border-t-primary bg-background p-6 sm:p-7"
                >
                  <div className="flex items-start justify-between gap-4">
                    <h3 className="text-xl font-bold tracking-tight text-foreground">
                      {value.title}
                    </h3>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-primary/10 text-primary">
                      <AboutIcon name={value.icon} className="h-5 w-5" />
                    </span>
                  </div>
                  <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted-foreground">
                    {value.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {hasDirector && (
        <section className="container px-4 py-16 md:py-24">
          <div className="grid overflow-hidden bg-[#10291b] text-white md:grid-cols-[0.8fr_1.2fr]">
            <div className="relative min-h-64 bg-white/5">
              {director.photo ? (
                <img
                  src={director.photo}
                  alt={director.name}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full min-h-64 items-center justify-center">
                  <Avatar
                    nom={director.name}
                    prenom=""
                    username={director.name || "D"}
                    avatar={null}
                    className="h-28 w-28"
                    textClassName="text-4xl"
                  />
                </div>
              )}
            </div>
            <div className="flex flex-col justify-center p-7 sm:p-10 lg:p-14">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-secondary">
                Le mot du directeur
              </p>
              <Quote
                className="mt-6 h-8 w-8 text-secondary"
                aria-hidden="true"
              />
              <div className="mt-3 [&_p]:text-base [&_p]:leading-relaxed [&_p]:text-white/85 [&_strong]:text-white">
                {renderPostContent(director.message)}
              </div>
              <p className="mt-7 font-bold text-white">{director.name}</p>
              <p className="mt-1 text-sm text-white/60">{director.role}</p>
            </div>
          </div>
        </section>
      )}

      {about.team.length > 0 && (
        <section className="border-y border-border py-16 md:py-20">
          <div className="container px-4">
            <SectionHeading
              eyebrow="Notre équipe"
              title="Les visages de l’établissement"
              center
            />
            <ul className="mt-12 grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-6">
              {about.team.map((member, i) => (
                <li key={`${member.name}-${i}`} className="text-center">
                  <div className="mx-auto h-24 w-24 overflow-hidden rounded-full border-2 border-secondary p-1">
                    {member.photo ? (
                      <img
                        src={member.photo}
                        alt={member.name}
                        className="h-full w-full rounded-full object-cover"
                      />
                    ) : (
                      <Avatar
                        nom={member.name}
                        prenom=""
                        username={member.name || "?"}
                        avatar={null}
                        className="h-full w-full rounded-full"
                        textClassName="text-2xl"
                      />
                    )}
                  </div>
                  <p className="mt-4 text-sm font-bold text-foreground">
                    {member.name}
                  </p>
                  <p className="text-xs text-muted-foreground">{member.role}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {about.partners.length > 0 && (
        <section className="container px-4 py-16 md:py-20">
          <SectionHeading eyebrow="Nos partenaires" title="À nos côtés" />
          <ul className="mt-10 grid grid-cols-2 gap-0 border-l border-t border-border sm:grid-cols-3 lg:grid-cols-4">
            {about.partners.map((partner, i) => {
              const inner = partner.logo ? (
                <img
                  src={partner.logo}
                  alt={partner.name}
                  className="max-h-14 w-auto object-contain"
                />
              ) : (
                <span className="text-sm font-semibold text-foreground">
                  {partner.name}
                </span>
              );
              return (
                <li key={`${partner.name}-${i}`}>
                  {partner.url ? (
                    <a
                      href={partner.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-28 items-center justify-center border-b border-r border-border p-4 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      {inner}
                    </a>
                  ) : (
                    <div className="flex h-28 items-center justify-center border-b border-r border-border p-4">
                      {inner}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section id="contact" className="bg-[#10291b] py-16 text-white md:py-20">
        <div className="container grid gap-12 px-4 md:grid-cols-2 md:gap-16">
          <div>
            <SectionHeading
              eyebrow="Le CSM Niangon"
              title="Rencontrons-nous"
              light
            />
            <ul className="mt-8 space-y-5 text-sm">
              {contact.address && (
                <li className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-secondary" />
                  <span className="text-white/85">{contact.address}</span>
                </li>
              )}
              {contact.phone && (
                <li className="flex items-center gap-3">
                  <Phone className="h-5 w-5 shrink-0 text-secondary" />
                  <a
                    href={`tel:${contact.phone.replace(/\s/g, "")}`}
                    className="text-white/85 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-secondary"
                  >
                    {contact.phone}
                  </a>
                </li>
              )}
              {contact.email && (
                <li className="flex items-center gap-3">
                  <Mail className="h-5 w-5 shrink-0 text-secondary" />
                  <a
                    href={`mailto:${contact.email}`}
                    className="text-white/85 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-secondary"
                  >
                    {contact.email}
                  </a>
                </li>
              )}
            </ul>
            {contact.mapUrl && (
              <a
                href={contact.mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-8 inline-flex min-h-11 items-center gap-2 bg-secondary px-5 py-2.5 text-sm font-bold text-secondary-foreground transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                Ouvrir dans Maps
                <ArrowUpRight className="h-4 w-4" />
              </a>
            )}
          </div>

          {about.hours.length > 0 && (
            <div>
              <SectionHeading
                eyebrow="Informations pratiques"
                title="Horaires d’ouverture"
                light
              />
              <ul className="mt-8 divide-y divide-white/15 text-sm">
                {about.hours.map((row, i) => (
                  <li
                    key={`${row.label}-${i}`}
                    className="flex items-center justify-between gap-4 py-3"
                  >
                    <span className="flex items-center gap-3 text-white/70">
                      <Clock className="h-4 w-4 text-secondary" />
                      {row.label}
                    </span>
                    <span className="text-right font-semibold text-white">
                      {row.value}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
