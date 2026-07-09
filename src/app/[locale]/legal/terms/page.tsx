import { setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    title:
      locale === "fr"
        ? "CGU – TokRouter"
        : "Terms of Use – TokRouter",
  };
}

export default async function TermsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const isFr = locale === "fr";

  return (
    <div className="min-h-screen max-w-3xl mx-auto px-6 py-16">
      <h1 className="text-3xl font-black mb-2">
        {isFr
          ? "Conditions Générales d'Utilisation"
          : "Terms of Use"}
      </h1>
      <p className="text-sm text-muted font-medium mb-10">
        {isFr
          ? "Dernière mise à jour : 15 juillet 2025"
          : "Last updated: July 15, 2025"}
      </p>

      {/* 1. Scope */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-yellow px-2 inline-block border-2 border-ink rounded-md">
          {isFr ? "1. Objet et champ d'application" : "1. Scope"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              Les présentes Conditions Générales d&apos;Utilisation (ci-après « CGU ») ont
              pour objet de définir les modalités d&apos;accès et d&apos;utilisation de la
              plateforme TokRouter, projet de passionnés par l&apos;IA détenu et édité par
              PinStudio, basé en Suisse (ci-après « TokRouter » ou « le Service »).
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              L&apos;accès et l&apos;utilisation du Service sont soumis à l&apos;acceptation
              sans réserve et au respect des présentes CGU. En créant un compte
              ou en utilisant le Service, l&apos;utilisateur (ci-après « l&apos;Utilisateur »
              ou « vous ») reconnaît avoir pris connaissance des CGU et les
              accepter intégralement.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter se réserve le droit de modifier les présentes CGU à tout
              moment. Les modifications entrent en vigueur dès leur publication
              sur le Site. Il est conseillé à l&apos;Utilisateur de consulter
              régulièrement cette page.
            </p>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              These Terms of Use (hereinafter &quot;TOU&quot;) govern access to and use of
              the TokRouter platform, a project created by AI enthusiasts owned and published by
              PinStudio, based in Switzerland (hereinafter &quot;TokRouter&quot; or &quot;the Service&quot;).
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Access to and use of the Service are subject to unconditional
              acceptance of and compliance with these TOU. By creating an account
              or using the Service, the user (hereinafter &quot;the User&quot; or &quot;you&quot;)
              acknowledges having read and fully accepted the TOU.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter reserves the right to amend these TOU at any time.
              Amendments take effect upon publication on the Site. Users are
              advised to consult this page regularly.
            </p>
          </>
        )}
      </section>

      {/* 2. Account Creation */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-blue px-2 inline-block border-2 border-ink rounded-md">
          {isFr ? "2. Création de compte" : "2. Account Creation"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              Pour accéder aux fonctionnalités du Service, l&apos;Utilisateur doit
              créer un compte en fournissant une adresse e-mail valide et un mot
              de passe sécurisé. Les informations fournies lors de
              l&apos;inscription doivent être exactes, complètes et tenues à jour.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              L&apos;Utilisateur est seul responsable de la confidentialité de ses
              identifiants de connexion. Toute activité effectuée via son compte
              est réputée avoir été réalisée par l&apos;Utilisateur lui-même. En cas
              d&apos;utilisation non autorisée de son compte, l&apos;Utilisateur s&apos;engage
              à en informer TokRouter sans délai.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter se réserve le droit de refuser ou de suspendre
              l&apos;inscription d&apos;un Utilisateur en cas de non-respect des présentes
              CGU ou de fourniture d&apos;informations manifestement inexactes.
            </p>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              To access the Service&apos;s features, the User must create an account
              by providing a valid email address and a secure password. The
              information provided during registration must be accurate, complete,
              and kept up to date.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              The User is solely responsible for maintaining the confidentiality
              of their login credentials. Any activity carried out through their
              account is deemed to have been performed by the User themselves. In
              the event of unauthorized use of their account, the User undertakes
              to notify TokRouter without delay.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter reserves the right to refuse or suspend a User&apos;s
              registration in the event of non-compliance with these TOU or the
              provision of manifestly inaccurate information.
            </p>
          </>
        )}
      </section>

      {/* 3. User Obligations */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-pink px-2 inline-block border-2 border-ink rounded-md">
          {isFr ? "3. Obligations de l'Utilisateur" : "3. User Obligations"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              L&apos;Utilisateur s&apos;engage à utiliser le Service conformément aux lois
              et règlements en vigueur, et notamment à ne pas :
            </p>
            <ul className="list-disc pl-6 mb-3 font-medium leading-relaxed space-y-1">
              <li>
                Utiliser le Service à des fins frauduleuses, illicites ou
                contraires à l&apos;ordre public et aux bonnes mœurs ;
              </li>
              <li>
                Porter atteinte aux droits de propriété intellectuelle de
                TokRouter ou de tiers ;
              </li>
              <li>
                Tenter d&apos;accéder à des zones non autorisées du Service ou de
                contourner les mesures de sécurité mises en place ;
              </li>
              <li>
                Utiliser le Service pour transmettre des virus, chevaux de Troie
                ou tout autre code malveillant.
              </li>
            </ul>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              The User undertakes to use the Service in compliance with
              applicable laws and regulations, and in particular not to:
            </p>
            <ul className="list-disc pl-6 mb-3 font-medium leading-relaxed space-y-1">
              <li>
                Use the Service for fraudulent, unlawful, or public-order and
                decency-violating purposes;
              </li>
              <li>
                Infringe the intellectual property rights of TokRouter or third
                parties;
              </li>
              <li>
                Attempt to access unauthorized areas of the Service or circumvent
                implemented security measures;
              </li>
              <li>
                Use the Service to transmit viruses, Trojan horses, or any other
                malicious code.
              </li>
            </ul>
          </>
        )}
      </section>

      {/* 4. Prohibited Uses */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-green px-2 inline-block border-2 border-ink rounded-md">
          {isFr ? "4. Utilisations interdites" : "4. Prohibited Uses"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              Dans le cadre de l&apos;utilisation des modèles d&apos;intelligence
              artificielle accessibles via le Service, il est strictement
              interdit de :
            </p>
            <ul className="list-disc pl-6 mb-3 font-medium leading-relaxed space-y-1">
              <li>
                Générer du contenu à caractère illégal, haineux, discriminatoire,
                violent, pornographique ou constitutif de harcèlement ;
              </li>
              <li>
                Générer du contenu visant à tromper ou à usurper l&apos;identité
                d&apos;un tiers (deepfakes, désinformation) ;
              </li>
              <li>
                Utiliser le Service pour développer des systèmes d&apos;armes
                autonomes, des outils de surveillance de masse ou toute
                application portant atteinte aux droits fondamentaux ;
              </li>
              <li>
                Exploiter le Service pour du reverse engineering des modèles
                sous-jacents ou pour entraîner des modèles concurrents ;
              </li>
              <li>
                Dépasser les limites de débit (rate limits) raisonnables ou
                tenter de saturer les infrastructures de TokRouter ou de ses
                fournisseurs.
              </li>
            </ul>
            <div className="nb-card p-4 bg-yellow mt-4">
              <p className="font-bold text-sm">
                {isFr
                  ? "TokRouter se réserve le droit de suspendre ou de résilier immédiatement tout compte ne respectant pas ces interdictions, sans préavis ni remboursement."
                  : "TokRouter reserves the right to immediately suspend or terminate any account that fails to comply with these prohibitions, without notice or refund."}
              </p>
            </div>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              When using the artificial intelligence models accessible via the
              Service, it is strictly prohibited to:
            </p>
            <ul className="list-disc pl-6 mb-3 font-medium leading-relaxed space-y-1">
              <li>
                Generate illegal, hateful, discriminatory, violent, pornographic,
                or harassing content;
              </li>
              <li>
                Generate content intended to deceive or impersonate a third party
                (deepfakes, disinformation);
              </li>
              <li>
                Use the Service to develop autonomous weapon systems, mass
                surveillance tools, or any application infringing fundamental
                rights;
              </li>
              <li>
                Exploit the Service for reverse engineering of underlying models
                or for training competing models;
              </li>
              <li>
                Exceed reasonable rate limits or attempt to saturate the
                infrastructure of TokRouter or its providers.
              </li>
            </ul>
            <div className="nb-card p-4 bg-yellow mt-4">
              <p className="font-bold text-sm">
                {isFr
                  ? "TokRouter se réserve le droit de suspendre ou de résilier immédiatement tout compte ne respectant pas ces interdictions, sans préavis ni remboursement."
                  : "TokRouter reserves the right to immediately suspend or terminate any account that fails to comply with these prohibitions, without notice or refund."}
              </p>
            </div>
          </>
        )}
      </section>

      {/* 5. Intellectual Property */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-blue px-2 inline-block border-2 border-ink rounded-md">
          {isFr ? "5. Propriété intellectuelle" : "5. Intellectual Property"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter est propriétaire exclusif des droits de propriété
              intellectuelle portant sur le Site, le Service, son code source,
              ses éléments graphiques, sa charte visuelle, ses textes et sa base
              de données. Toute reproduction, représentation, adaptation ou
              exploitation non autorisée est interdite.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Les contenus générés par l&apos;Utilisateur via les modèles d&apos;IA
              (ci-après « Contenus Générés ») demeurent la propriété de
              l&apos;Utilisateur. Toutefois, l&apos;Utilisateur concède à TokRouter une
              licence non exclusive, gratuite et mondiale d&apos;utilisation de ces
              Contenus Générés aux seules fins de fourniture et d&apos;amélioration
              du Service.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Les marques, logos et dénominations sociales de TokRouter sont des
              marques protégées. Toute utilisation sans autorisation préalable
              écrite est interdite.
            </p>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter is the exclusive owner of intellectual property rights
              relating to the Site, the Service, its source code, graphic
              elements, visual identity, texts, and database. Any unauthorized
              reproduction, representation, adaptation, or exploitation is
              prohibited.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Content generated by the User via the AI models (hereinafter
              &quot;Generated Content&quot;) remains the property of the User. However, the
              User grants TokRouter a non-exclusive, royalty-free, worldwide
              license to use such Generated Content solely for the purposes of
              providing and improving the Service.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter&apos;s trademarks, logos, and trade names are protected marks.
              Any use without prior written authorization is prohibited.
            </p>
          </>
        )}
      </section>

      {/* 6. Service Availability */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-pink px-2 inline-block border-2 border-ink rounded-md">
          {isFr ? "6. Disponibilité du Service" : "6. Service Availability"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter s&apos;efforce de maintenir le Service accessible 24 heures
              sur 24 et 7 jours sur 7, mais ne saurait être tenue responsable
              des interruptions temporaires dues à des opérations de maintenance,
              des pannes techniques, des cas de force majeure ou des défaillances
              de ses fournisseurs tiers (notamment OpenRouter et les fournisseurs
              d&apos;infrastructure cloud).
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter se réserve le droit d&apos;interrompre le Service pour des
              opérations de maintenance programmée, dans la mesure du possible
              avec un préavis raisonnable aux Utilisateurs.
            </p>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter endeavors to keep the Service accessible 24 hours a day,
              7 days a week, but cannot be held liable for temporary
              interruptions due to maintenance operations, technical failures,
              force majeure events, or failures of its third-party providers
              (including OpenRouter and cloud infrastructure providers).
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter reserves the right to interrupt the Service for scheduled
              maintenance operations, wherever possible with reasonable prior
              notice to Users.
            </p>
          </>
        )}
      </section>

      {/* 7. Limitation of Liability (CRUCIAL) */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-yellow px-2 inline-block border-2 border-ink rounded-md">
          {isFr
            ? "7. Limitation de responsabilité"
            : "7. Limitation of Liability"}
        </h2>
        <div className="nb-card p-5 bg-yellow mb-4">
          <p className="font-bold text-sm uppercase tracking-wide">
            {isFr ? "Important" : "Important"}
          </p>
        </div>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              Dans toute la mesure permise par la loi applicable, TokRouter ne
              saurait être tenue responsable :
            </p>
            <ul className="list-disc pl-6 mb-3 font-medium leading-relaxed space-y-2">
              <li>
                <strong>Des contenus générés par l&apos;IA :</strong> les modèles
                d&apos;intelligence artificielle sont fournis par des tiers
                (OpenRouter, Anthropic, OpenAI, Google, Meta, etc.). TokRouter
                n&apos;exerce aucun contrôle sur le contenu, l&apos;exactitude, la
                pertinence ou la légalité des réponses générées. L&apos;Utilisateur
                est seul responsable de l&apos;utilisation qu&apos;il fait des Contenus
                Générés ;
              </li>
              <li>
                <strong>Des dommages indirects :</strong> perte de données, perte
                de chiffre d&apos;affaires, perte de clientèle, atteinte à la
                réputation, manque à gagner, ou tout autre préjudice indirect
                résultant de l&apos;utilisation ou de l&apos;impossibilité d&apos;utilisation
                du Service ;
              </li>
              <li>
                <strong>Des interruptions de service :</strong> qu&apos;elles soient
                dues à des pannes techniques, des opérations de maintenance, des
                cyberattaques, ou à l&apos;indisponibilité des API tierces
                (OpenRouter, Stripe, etc.) ;
              </li>
              <li>
                <strong>De la perte de crédits :</strong> en cas de suppression
                de compte, de résiliation d&apos;abonnement ou de défaillance
                technique, les crédits non utilisés ne donneront lieu à aucun
                remboursement, sauf disposition légale contraire.
              </li>
            </ul>
            <p className="mb-3 font-medium leading-relaxed">
              En tout état de cause, la responsabilité de TokRouter est limitée,
              pour l&apos;ensemble des préjudices confondus, au montant total des
              sommes versées par l&apos;Utilisateur au cours des douze (12) mois
              précédant le fait générateur de responsabilité.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Rien dans les présentes CGU n&apos;a pour effet d&apos;exclure ou de limiter
              la responsabilité de TokRouter en cas de fraude, de dol, de
              blessure corporelle ou de décès résultant d&apos;une négligence, ou
              dans toute autre mesure où la loi applicable l&apos;interdit.
            </p>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              To the fullest extent permitted by applicable law, TokRouter shall
              not be held liable for:
            </p>
            <ul className="list-disc pl-6 mb-3 font-medium leading-relaxed space-y-2">
              <li>
                <strong>AI-generated content:</strong> the artificial intelligence
                models are provided by third parties (OpenRouter, Anthropic,
                OpenAI, Google, Meta, etc.). TokRouter exercises no control over
                the content, accuracy, relevance, or legality of generated
                responses. The User is solely responsible for their use of
                Generated Content;
              </li>
              <li>
                <strong>Indirect damages:</strong> data loss, loss of revenue,
                loss of clientele, reputational harm, lost profits, or any other
                indirect prejudice resulting from the use or inability to use the
                Service;
              </li>
              <li>
                <strong>Service interruptions:</strong> whether due to technical
                failures, maintenance operations, cyberattacks, or the
                unavailability of third-party APIs (OpenRouter, Stripe, etc.);
              </li>
              <li>
                <strong>Loss of credits:</strong> in the event of account
                deletion, subscription termination, or technical failure, unused
                credits shall not give rise to any refund, unless otherwise
                required by law.
              </li>
            </ul>
            <p className="mb-3 font-medium leading-relaxed">
              In any event, TokRouter&apos;s liability is limited, for all combined
              damages, to the total amount paid by the User during the twelve
              (12) months preceding the event giving rise to liability.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Nothing in these TOU shall have the effect of excluding or limiting
              TokRouter&apos;s liability in the event of fraud, willful misconduct,
              personal injury or death resulting from negligence, or to any other
              extent prohibited by applicable law.
            </p>
          </>
        )}
      </section>

      {/* 8. Third-Party Services */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-green px-2 inline-block border-2 border-ink rounded-md">
          {isFr ? "8. Services tiers" : "8. Third-Party Services"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              Le Service TokRouter s&apos;appuie sur des services tiers, notamment :
            </p>
            <ul className="list-disc pl-6 mb-3 font-medium leading-relaxed space-y-1">
              <li>
                <strong>OpenRouter :</strong> plateforme d&apos;agrégation de modèles
                d&apos;IA. Les requêtes API et les conversations de chat transitent
                par l&apos;infrastructure d&apos;OpenRouter. L&apos;utilisation du Service
                implique l&apos;acceptation des conditions d&apos;utilisation
                d&apos;OpenRouter ;
              </li>
              <li>
                <strong>Stripe :</strong> prestataire de services de paiement.
                Les transactions financières sont traitées exclusivement par
                Stripe. TokRouter ne stocke pas les données bancaires complètes ;
              </li>
              <li>
                <strong>Hébergeur :</strong> le Service est hébergé par un
                fournisseur d&apos;infrastructure cloud. TokRouter ne garantit pas
                l&apos;absence de défaillance de cet hébergeur.
              </li>
            </ul>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter décline toute responsabilité quant aux contenus,
              pratiques ou disponibilité des services tiers. L&apos;Utilisateur est
              invité à consulter les conditions générales et politiques de
              confidentialité de ces services.
            </p>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              The TokRouter Service relies on third-party services, including:
            </p>
            <ul className="list-disc pl-6 mb-3 font-medium leading-relaxed space-y-1">
              <li>
                <strong>OpenRouter:</strong> an AI model aggregation platform. API
                requests and chat conversations pass through OpenRouter&apos;s
                infrastructure. Use of the Service implies acceptance of
                OpenRouter&apos;s terms of service;
              </li>
              <li>
                <strong>Stripe:</strong> payment service provider. Financial
                transactions are processed exclusively by Stripe. TokRouter does
                not store full banking data;
              </li>
              <li>
                <strong>Hosting provider:</strong> the Service is hosted by a
                cloud infrastructure provider. TokRouter does not guarantee the
                absence of failures by this host.
              </li>
            </ul>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter disclaims all liability regarding the content, practices,
              or availability of third-party services. Users are encouraged to
              review the terms and privacy policies of these services.
            </p>
          </>
        )}
      </section>

      {/* 9. Termination */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-blue px-2 inline-block border-2 border-ink rounded-md">
          {isFr ? "9. Résiliation" : "9. Termination"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              L&apos;Utilisateur peut résilier son compte à tout moment depuis son
              espace personnel ou en contactant le support. La résiliation prend
              effet immédiatement ; les crédits restants sont perdus.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter peut résilier ou suspendre le compte d&apos;un Utilisateur
              sans préavis en cas de manquement grave aux présentes CGU,
              notamment en cas d&apos;utilisation illicite du Service ou de
              non-paiement. La résiliation ne donne droit à aucun remboursement
              des sommes déjà versées.
            </p>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              The User may terminate their account at any time from their account
              settings or by contacting support. Termination takes effect
              immediately; remaining credits are forfeited.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter may terminate or suspend a User&apos;s account without notice
              in the event of a serious breach of these TOU, in particular in the
              case of unlawful use of the Service or non-payment. Termination
              does not entitle the User to any refund of amounts already paid.
            </p>
          </>
        )}
      </section>

      {/* 10. Applicable Law */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-pink px-2 inline-block border-2 border-ink rounded-md">
          {isFr ? "10. Droit applicable" : "10. Applicable Law"}
        </h2>
        {isFr ? (
          <p className="mb-3 font-medium leading-relaxed">
            Les présentes CGU sont soumises au droit suisse. En cas de litige
            relatif à l&apos;interprétation, l&apos;exécution ou la validité des présentes,
            les tribunaux suisses seront seuls compétents.
          </p>
        ) : (
          <p className="mb-3 font-medium leading-relaxed">
            These TOU are governed by Swiss law. In the event of a dispute
            relating to the interpretation, performance, or validity of these
            terms, the Swiss courts shall have exclusive jurisdiction.
          </p>
        )}
      </section>

      {/* 11. Dispute Resolution */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-yellow px-2 inline-block border-2 border-ink rounded-md">
          {isFr
            ? "11. Règlement des litiges"
            : "11. Dispute Resolution"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              En cas de litige, l&apos;Utilisateur est invité à contacter
              préalablement TokRouter à l&apos;adresse indiquée à l&apos;article 12 afin
              de rechercher une solution amiable.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Conformément au Règlement (UE) n° 524/2013, la Commission
              européenne met à disposition une plateforme de règlement en ligne
              des litiges accessible à l&apos;adresse suivante :{" "}
              <a
                href="https://ec.europa.eu/consumers/odr/"
                className="underline font-bold hover:bg-yellow"
                target="_blank"
                rel="noopener noreferrer"
              >
                https://ec.europa.eu/consumers/odr/
              </a>
              .
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              L&apos;Utilisateur consommateur résidant en France peut également
              recourir gratuitement à un médiateur de la consommation dans un
              délai d&apos;un an à compter de la réclamation écrite adressée à
              TokRouter.
            </p>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              In the event of a dispute, the User is invited to first contact
              TokRouter at the address indicated in Article 12 in order to seek
              an amicable resolution.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              In accordance with Regulation (EU) No. 524/2013, the European
              Commission provides an online dispute resolution platform
              accessible at:{" "}
              <a
                href="https://ec.europa.eu/consumers/odr/"
                className="underline font-bold hover:bg-yellow"
                target="_blank"
                rel="noopener noreferrer"
              >
                https://ec.europa.eu/consumers/odr/
              </a>
              .
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Consumer Users residing in France may also have free recourse to a
              consumer ombudsman within one year of the written complaint
              addressed to TokRouter.
            </p>
          </>
        )}
      </section>

      {/* 12. Contact */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-green px-2 inline-block border-2 border-ink rounded-md">
          {isFr ? "12. Contact" : "12. Contact"}
        </h2>
        {isFr ? (
          <div className="nb-card p-5 bg-card">
            <p className="font-medium leading-relaxed mb-2">
              Pour toute question relative aux présentes CGU ou au Service, vous
              pouvez nous contacter :
            </p>
            <ul className="font-medium leading-relaxed space-y-1">
              <li>
                <strong>Email :</strong>{" "}
                <a
                  href="mailto:contact@mattok.ch"
                  className="underline hover:bg-yellow"
                >
                  contact@mattok.ch
                </a>
              </li>
              <li>
                <strong>Adresse postale :</strong> PinStudio, Route de la Crête Blanche 28A Granges 3977, Suisse
              </li>
            </ul>
          </div>
        ) : (
          <div className="nb-card p-5 bg-card">
            <p className="font-medium leading-relaxed mb-2">
              For any questions regarding these TOU or the Service, you may
              contact us:
            </p>
            <ul className="font-medium leading-relaxed space-y-1">
              <li>
                <strong>Email:</strong>{" "}
                <a
                  href="mailto:contact@mattok.ch"
                  className="underline hover:bg-yellow"
                >
                  contact@mattok.ch
                </a>
              </li>
              <li>
                <strong>Postal address:</strong> PinStudio, Route de la Crête Blanche 28A Granges 3977, Switzerland
              </li>
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
