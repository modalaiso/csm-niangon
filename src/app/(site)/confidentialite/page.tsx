import Link from "next/link";
import { LegalPageLayout } from "@/components/legal/legal-page-layout";
import { openCookiePreferences } from "@/lib/cookie-consent";

export const metadata = {
  title: "Politique de confidentialité | CSM Niangon",
};

export default function ConfidentialitePage() {
  return (
    <LegalPageLayout
      title="Politique de confidentialité"
      lastUpdated="27 octobre 2026"
    >
      <section>
        <h2 className="mb-2 text-lg font-bold text-foreground">
          1. Responsable du traitement
        </h2>
        <p className="text-muted-foreground">
          CSM Niangon, Abidjan, Yopougon Niangon, Côte d'Ivoire, est responsable
          du traitement des données à caractère personnel décrites dans la
          présente politique. Pour toute question relative à vos données, vous
          pouvez nous contacter à l'adresse privacy@csm-niangon.com.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold text-foreground">
          2. Données que nous collectons
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
          <li>
            <strong>Données de compte</strong> : nom, prénoms, nom
            d'utilisateur, email, classe, matricule (facultatif), numéro de
            téléphone (facultatif), photo de profil.
          </li>
          <li>
            <strong>Contenu publié</strong> : publications, commentaires,
            réponses, likes, réactions.
          </li>
          <li>
            <strong>Statistiques de vues</strong> : un compteur de vues par
            publication est validé après au moins 10 secondes de lecture active.
            La durée est mesurée sans compter les périodes où l'onglet est
            inactif. Le comptage utilise votre identifiant de compte (si vous
            êtes connecté) ou votre adresse IP (sinon) afin d'éviter les doubles
            comptages.
          </li>
          <li>
            <strong>Mesure d'audience</strong> (uniquement avec votre
            consentement) : pages visitées, référent, type d'appareil, campagnes
            d'acquisition, durée de lecture, profondeur de défilement,
            recherches (sans le texte recherché), partages, interactions et
            indicateurs techniques de performance. Les événements sont associés
            à un identifiant de session anonyme.
          </li>
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold text-foreground">
          3. Cookies et traceurs
        </h2>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full min-w-125 border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase text-muted-foreground">
                <th className="py-2 pr-4">Nom</th>
                <th className="py-2 pr-4">Finalité</th>
                <th className="py-2">Soumis à consentement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-muted-foreground">
              <tr>
                <td className="py-2 pr-4">Cookies de session Supabase</td>
                <td className="py-2 pr-4">
                  Maintenir votre connexion à votre compte
                </td>
                <td className="py-2">Non (strictement nécessaire)</td>
              </tr>
              <tr>
                <td className="py-2 pr-4">csm_cookie_consent</td>
                <td className="py-2 pr-4">
                  Mémoriser votre choix concernant les cookies
                </td>
                <td className="py-2">Non (strictement nécessaire)</td>
              </tr>
              <tr>
                <td className="py-2 pr-4">csm_visit_sid</td>
                <td className="py-2 pr-4">
                  Identifiant de session anonyme, mesure d'audience interne et
                  événements d'engagement
                </td>
                <td className="py-2">Oui</td>
              </tr>
              <tr>
                <td className="py-2 pr-4">csm_analytics_utm</td>
                <td className="py-2 pr-4">
                  Conserver la source et la campagne d'acquisition pendant la
                  session
                </td>
                <td className="py-2">Oui</td>
              </tr>
              <tr>
                <td className="py-2 pr-4">Vercel Analytics</td>
                <td className="py-2 pr-4">
                  Statistiques de fréquentation agrégées
                </td>
                <td className="py-2">Oui</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-muted-foreground">
          Vous pouvez modifier votre choix à tout moment via le lien «{" "}
          <button
            type="button"
            onClick={openCookiePreferences}
            className="text-primary hover:underline"
          >
            Gérer les cookies
          </button>{" "}
          » en pied de page.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold text-foreground">
          4. Finalités et bases légales
        </h2>
        <p className="text-muted-foreground">
          Vos données sont traitées pour : la gestion de votre compte et de vos
          publications, la modération des contenus, l'affichage des statistiques
          de vues, la mesure d'audience (avec votre consentement), et la
          sécurité du service (par exemple, la vérification que votre mot de
          passe n'a pas déjà fait l'objet d'une fuite de données connue, avant
          la création de votre compte).
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold text-foreground">
          5. Destinataires des données
        </h2>
        <p className="text-muted-foreground">
          Vos données sont accessibles à l'équipe CSM Niangon habilitée
          (modérateurs, administrateurs) dans le cadre de leurs fonctions, ainsi
          qu'à nos sous-traitants techniques : Vercel Inc. (hébergement) et
          Supabase Inc. (authentification, base de données, stockage de
          fichiers). Vos données ne sont ni vendues, ni cédées à des fins
          commerciales à des tiers.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold text-foreground">
          6. Durée de conservation
        </h2>
        <p className="text-muted-foreground">
          Les données de compte sont conservées tant que votre compte est actif,
          puis supprimées à votre demande ou après clôture du compte. Les
          journaux de navigation utilisés pour la mesure d'audience sont
          conservés 13 mois maximum.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold text-foreground">
          7. Utilisateurs mineurs
        </h2>
        <p className="text-muted-foreground">
          Le site s'adresse à la communauté scolaire du CSM Niangon, susceptible
          d'inclure des élèves mineurs. Nous invitons les parents et tuteurs à
          accompagner leurs enfants dans l'utilisation du site et à nous
          contacter à privacy@csm-niangon.com pour toute demande relative aux
          données d'un mineur dont ils ont la responsabilité.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold text-foreground">
          8. Vos droits
        </h2>
        <p className="text-muted-foreground">
          Conformément à la loi ivoirienne n° 2013-450 du 19 juin 2013 relative
          à la protection des données à caractère personnel, vous disposez d'un
          droit d'accès, de rectification, d'effacement et d'opposition sur vos
          données. Vous pouvez exercer ces droits directement depuis votre{" "}
          <Link href="/profile" className="text-primary hover:underline">
            page de profil
          </Link>
          , ou en nous contactant à privacy@csm-niangon.com. En cas de réponse
          insuffisante, vous pouvez saisir l'Autorité de Régulation des
          Télécommunications/TIC de Côte d'Ivoire (ARTCI), autorité de
          protection des données personnelles en Côte d'Ivoire.
        </p>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold text-foreground">
          9. Modification de cette politique
        </h2>
        <p className="text-muted-foreground">
          Cette politique peut être mise à jour. La date de dernière mise à jour
          figure en haut de cette page.
        </p>
      </section>
    </LegalPageLayout>
  );
}
