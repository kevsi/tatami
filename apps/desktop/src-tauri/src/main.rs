#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// Le code vit dans la bibliothèque (`src/lib.rs`) et non ici : c'est ce qui
// rend les tests de contrat de `tests/` possibles (ils doivent rejouer les
// réponses enregistrées du moteur contre le code Rust, pas seulement contre le
// schéma). Ce binaire ne fait que l'assemblage Tauri. Cf. `lib.rs` pour pourquoi.
use std::path::PathBuf;
use std::sync::Arc;

use tatami_desktop::supervisor::{dev_sidecar_paths, Supervisor};
use tauri::Manager;

// `generate_handler!` résout le chemin `commands::details` jusqu'au **dernier**
// segment, puis invoque le macro `__cmd__details` **au même chemin**. Ce macro
// est `#[macro_export]`é *et* réexporté (`pub use`) par le module qui porte la
// commande : c'est le réexport qui rend la résolution possible depuis un autre
// crate. Vérifié dans tauri-macros 2.7.1 (`command/wrapper.rs`, ligne 345 :
// « allow the macro to be resolved with the same path as the command function »).
// L'import de `commands` ci-dessous n'est donc pas cosmétique : sans lui, le
// chemin de `generate_handler!` ne se résout pas.
use tatami_desktop::pagecache::PageRef;
use tatami_desktop::{
    backup, challenge, commands, custom_source, download, journal, library, maj, metacache, moteur,
    pagecache, recherche, scheduler, shelf, store, tray,
};

fn not_found() -> tauri::http::Response<Vec<u8>> {
    tauri::http::Response::builder()
        .status(404)
        .body(Vec::new())
        .unwrap_or_else(|_| tauri::http::Response::new(Vec::new()))
}

/// Candidats `(java, classpath)` du moteur, testés dans l'ordre : le
/// **premier dont le `java` existe** gagne.
///
/// `CARGO_MANIFEST_DIR` (dans `supervisor::dev_sidecar_paths`) n'existe
/// qu'à la compilation : dans une app installée, ce chemin ne mène nulle part
/// et l'app ne démarre aucune source. D'où le second emplacement :
///
/// - **dev** — `engine/dist/tatami-engine` à la racine du dépôt, via
///   `dev_sidecar_paths()`. C'est ce que `cargo tauri dev` utilise : inchangé,
///   c'est le premier candidat et il existe en local.
/// - **production** — la ressource empaquetée déclarée dans
///   `src-tauri/tauri.conf.json` (`bundle.resources`) : le dossier
///   `engine/tatami-engine` à côté de l'exécutable, soit
///   `resource_dir()/engine/tatami-engine`. C'est là que vit le moteur dans
///   une app installée (Windows : `C:\Program Files\Tatami\engine\tatami-engine`).
fn sidecar_candidates(resource_dir: Option<&std::path::Path>) -> Vec<(PathBuf, String)> {
    // Tâche 5.1 : le moteur **installé** passe en tête, devant la ressource
    // embarquée. C'est tout l'intérêt d'une mise à jour : si la ressource
    // embarquée passait en premier, un moteur mis à jour ne serait jamais
    // utilisé, et la fonction semblerait marcher sans jamais rien changer.
    let mut candidats: Vec<(PathBuf, String)> = vec![];
    if let Some((java, cp)) = moteur::installe() {
        candidats.push((java, cp));
    }
    candidats.push(dev_sidecar_paths());
    if let Some(dir) = resource_dir {
        let dist = dir.join("engine").join("tatami-engine");
        candidats.push((
            dist.join("runtime").join("bin").join("java.exe"),
            format!(r"{}\lib\*", dist.display()),
        ));
    }
    candidats
}

/// (java, classpath) retenus. Si aucun candidat n'existe, on rend le chemin de
/// dev : le superviseur échouera en nommant l'emplacement attendu.
fn sidecar_paths(resource_dir: Option<&std::path::Path>) -> (PathBuf, String) {
    let candidats = sidecar_candidates(resource_dir);
    for (java, cp) in &candidats {
        if java.is_file() {
            return (java.clone(), cp.clone());
        }
    }
    candidats.into_iter().next().unwrap_or_else(|| {
        let java = PathBuf::from("java.exe");
        (java.clone(), java.display().to_string())
    })
}

fn main() {
    // Tâche 5.5 : le journal part **sur disque**. Avant, tout partait sur stdout,
    // et une application installée sur Windows n'a pas de console : il n'y avait
    // donc aucun journal du tout en usage normal.
    //
    // `stdout` est **conservé** en parallèle : c'est là que regarde un
    // `pnpm tauri dev`, et la redirection de `tracing` vers un seul writer ferait
    // perdre la console du développeur.
    let fichier_journal = journal::VersFichier::nouveau(journal::chemin_journal());
    tracing_subscriber::fmt()
        .with_max_level(tracing::Level::INFO)
        .with_writer(fichier_journal)
        .init();

    let context = tauri::generate_context!();
    let resource_dir =
        tauri::utils::platform::resource_dir(context.package_info(), &tauri::utils::Env::default())
            .ok()
            .map(|p| {
                // `resource_dir()` peut renvoyer un chemin préfixé `\\?\` (forme longue
                // Windows). Le JVM n'interprète pas ce préfixe dans un classpath :
                // `\\?\…\lib\*` ne charge aucune classe (`ClassNotFoundException`).
                // On retire le préfixe ici, une fois pour toutes, pour que le moteur
                // embarqué démarre sur une machine où le chemin de dev n'existe pas.
                let s = p.to_string_lossy();
                if let Some(rest) = s.strip_prefix(r"\\?\") {
                    PathBuf::from(rest)
                } else {
                    p
                }
            });

    // Tâche 5.1 — sonde de démarrage, **avant** le choix du moteur.
    //
    // L'ordre est la chose qui compte, et il n'est pas négociable : `sidecar_paths`
    // lit le pointeur `actif.json`. Si la sonde revenait en arrière **après**, le
    // superviseur garderait les chemins du moteur cassé, et toute l'opération
    // n'aurait servi à rien — l'application redémarrerait en boucle sur un moteur
    // mort. Donc : sonder, puis choisir.
    //
    // Un runtime rien que pour ça : `tauri::async_runtime` n'existe pas encore
    // avant le premier `Builder::run`, et la sonde est précisément avant.
    match tokio::runtime::Runtime::new() {
        Ok(rt) => {
            if let Err(e) = rt.block_on(moteur::verifier_actif_au_demarrage()) {
                tracing::warn!("{e}");
            }
        }
        Err(e) => tracing::warn!(
            "runtime de la sonde indisponible ({e}) : le moteur installé ne sera pas vérifié"
        ),
    }

    let (java, classpath) = sidecar_paths(resource_dir.as_deref());
    tracing::info!("sidecar java={}", java.display());
    let sup: Arc<Supervisor> = Supervisor::new(java, classpath);
    let cache_dir = pagecache::dossier_cache();
    // Cache d'images (pagecache) et cache de métadonnées (listes) vivent sous le
    // même dossier : le second est un sous-dossier parce que ses fichiers se
    // purgent par âge/plafond, indépendamment des images.
    let meta = metacache::MetaCache::new(cache_dir.join("meta"));
    let cache = pagecache::PageCache::new(cache_dir);

    // Base de données de l'utilisateur (favoris, historique, reprise). Si le
    // fichier est inaccessible (dossier verrouillé, disque plein, droits),
    // on bascule sur une base en mémoire : l'application démarre quand même,
    // seuls les favoris et l'historique ne survivront pas à la fermeture.
    let data_dir = std::env::var("APPDATA")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|_| std::path::PathBuf::from("."))
        .join("Tatami");
    let db_path = data_dir.join("tatami.db");
    let store = match store::Store::open(db_path.clone()) {
        Ok(s) => {
            tracing::info!("base ouverte : {}", db_path.display());
            s
        }
        Err(e) => {
            tracing::error!("base de donnees indisponible ({e}), repli en memoire");
            store::Store::open_in_memory().expect("la base en memoire ne peut pas echouer")
        }
    };

    // Le dossier de téléchargements est un réglage en base : on le lit UNE fois
    // ici, avant toute commande, et `downloads_root()` s'en sert ensuite.
    // Sans cela, la bibliothèque et les téléchargements repartiraient du dossier
    // par défaut alors que l'utilisateur en a choisi un autre.
    let racine = match store.get_setting("dossier_telechargements") {
        Ok(Some(c)) if !c.trim().is_empty() => std::path::PathBuf::from(c),
        _ => download::downloads_root_par_defaut(),
    };
    let racine = download::verifier_dossier_ecriture(&racine).unwrap_or_else(|e| {
        tracing::warn!("dossier de telechargements inutilisable ({e}), retour au defaut");
        download::downloads_root_par_defaut()
    });
    tracing::info!("telechargements : {}", racine.display());
    download::definir_racine_telechargements(racine.clone());

    // Sources livrées avec l'application. **Avant `Builder::run`**, donc avant
    // que le superviseur ne lance le moteur : le `ScriptedSourceLoader` scanne
    // le dossier des sources à son démarrage, et un fichier copié après ne
    // serait vu qu'au prochain lancement. Les règles (fichier modifié jamais
    // écrasé, suppression définitive, `scan-manga` désactivée par défaut) sont
    // dans `semer_sources_embarquees`.
    match custom_source::semer_sources_embarquees(&store, resource_dir.as_deref()) {
        Ok(n) => tracing::info!("sources embarquées : {n} fichier(s) écrit(s)"),
        Err(e) => tracing::warn!("sources embarquées : semis impossible : {e}"),
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        // Tâche 3.3. L'enregistrement est indispensable même si l'envoi part de
        // l'interface : `sendNotification` est un IPC vers la commande Rust du
        // plugin, et sans `init()` cette commande n'existe pas. Une capability
        // déclarée ne suffit donc pas — elle autorise une commande absente.
        .plugin(tauri_plugin_notification::init())
        // Tâche 3.4 : démarrage automatique. Optionnel par construction — le
        // plugin ne fait rien tant que l'interface ne l'a pas demandé.
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        // Mise à jour automatique (ADR 0020). Enregistré côté cœur : l'interface
        // ne parle jamais à l'API JS du plugin, elle appellera nos commandes.
        //
        // **`plugins.updater` est obligatoire même vide.** Mesuré le 2026-10-20 :
        // sans cette section, le plugin reçoit `null` et l'application meurt au
        // démarrage (`invalid type: null, expected struct Config`), parce que
        // `pubkey` n'a pas de valeur par défaut. La section existe donc dans
        // `tauri.conf.json` avec `pubkey: ""` et `endpoints: []` : aucun réseau
        // n'est tenté, et la vérification rend `EmptyEndpoints`, classé
        // `inconnu` (ce n'est pas une panne réseau). M6 y mettra les valeurs de
        // production.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(sup.clone())
        .manage(Arc::new(store))
        .manage(cache.clone())
        .manage(meta.clone())
        // Recherche globale : l'état d'annulation doit survivre d'un appel de
        // commande à l'autre — une commande Tauri est sans état, donc la passe
        // en cours vit ici (cf. `recherche::PasseEnCours`).
        .manage(Arc::new(recherche::PasseEnCours::default()))
        // Mise à jour de l'application (ADR 0020) : le disponible et l'horodatage
        // survivent d'un appel de commande à l'autre, sinon `etat_maj` oublierait
        // qu'une version a été trouvée. Aucun objet `Update` n'y est conservé.
        .manage(maj::EtatPartage::default())
        .register_asynchronous_uri_scheme_protocol("tatami", move |ctx, request, responder| {
            // La poignée de l'application, lue sur le contexte du gestionnaire
            // de protocole (`UriSchemeContext::app_handle`, vérifié dans la
            // source de tauri 2.11.5). Elle est nécessaire pour demander une
            // fenêtre de vérification quand une **image** est bloquée : le
            // lecteur est la seule voie qui passe par ce gestionnaire, et
            // sans elle aucun signal ne peut remonter à l'interface.
            let app = ctx.app_handle().clone();
            let sup = sup.clone();
            let cache = cache.clone();
            tauri::async_runtime::spawn(async move {
                // Deux préfixes, deux natures : `page/` (lecteur) et `cover/`
                // (vignettes). Les deux passent par le moteur — la webview ne
                // contacte jamais un site de manga elle-même.
                let path = request.uri().path().trim_start_matches('/');
                let item = path
                    .strip_prefix("page/")
                    .map(|t| (t, "page"))
                    .or_else(|| path.strip_prefix("cover/").map(|t| (t, "cover")));
                let Some((token, _genre)) = item else {
                    responder.respond(not_found());
                    return;
                };
                let Some(pages) = cache.resolve(token) else {
                    responder.respond(not_found());
                    return;
                };
                match pagecache::serve_page(&sup, &cache, &pages, token).await {
                    Ok((bytes, ct)) => responder.respond(
                        tauri::http::Response::builder()
                            .header("Content-Type", ct)
                            .body(bytes)
                            .unwrap_or_else(|_| not_found()),
                    ),
                    Err(e) => {
                        tracing::warn!("tatami serve error: {e}");
                        // Une image bloquée par une vérification anti-robot doit
                        // pouvoir demander sa fenêtre, sinon elle reste
                        // simplement une page cassée (voir
                        // `challenge::signaler_challenge_lecture`).
                        if let PageRef::Moteur { source, page_url } = &pages {
                            challenge::signaler_challenge_lecture(&app, source, page_url, &e);
                        }
                        responder.respond(not_found());
                    }
                }
            });
        })
        .invoke_handler(tauri::generate_handler![
            scheduler::reglages_planificateur,
            scheduler::set_reglages_planificateur,
            commands::details,
            commands::chapters,
            commands::pages,
            commands::list_sources,
            commands::scripts_refuses,
            commands::latest,
            commands::filter_options,
            recherche::recherche_globale,
            commands::est_base_en_memoire,
            download::download_chapter,
            download::missing_chapters,
            download::clean_partials,
            download::local_chapter_pages,
            download::local_file_pages,
            library::list_library,
            library::import_webtoon,
            library::remove_download,
            library::remove_chapters,
            shelf::list_favorites,
            shelf::set_favorite,
            shelf::list_read_chapters,
            shelf::set_chapter_read,
            shelf::mark_chapters_read,
            shelf::note_chapters_total,
            shelf::save_progress,
            shelf::note_content_rating,
            shelf::list_recent,
            shelf::derniere_lecture,
            shelf::list_disabled_sources,
            shelf::set_source_enabled,
            shelf::enable_all_sources,
            shelf::add_bookmark,
            shelf::remove_bookmark,
            shelf::list_bookmarks,
            shelf::list_categories,
            shelf::add_category,
            shelf::rename_category,
            shelf::delete_category,
            shelf::reorder_categories,
            shelf::set_favorite_category,
            shelf::forget_history,
            shelf::clear_history,
            shelf::get_downloads_dir,
            shelf::set_downloads_dir,
            shelf::reset_downloads_dir,
            // `shelf::forget_history` et `shelf::add_bookmark` étaient enregistrés
            // DEUX fois (ici et juste en dessous). Le test
            // `aucune_commande_tauri_nest_morte` ne le voyait pas : il fait
            // `sort_unstable()` puis `dedup()` (`main.rs:364-365`), donc deux
            // entrées identiques fusionnent. Sans effet fonctionnel — le premier
            // bras gagne — mais c'est une duplication invisible, et un `dedup`
            // qui masque un doublon est un `dedup` qui masquera le prochain.
            tray::set_libelles,
            journal::exporter_rapport,
            journal::purger_journal,
            challenge::open_challenge,
            challenge::solve_challenge,
            challenge::cancel_challenge,
            challenge::webview_lire,
            custom_source::importer_source,
            custom_source::enregistrer_exemple_source,
            custom_source::lister_sources_custom,
            custom_source::supprimer_source_custom,
            maj::etat_maj,
            maj::verifier_maj,
            maj::installer_maj,
            backup::exporter_sauvegarde,
            backup::importer_sauvegarde,
        ])
        .manage(download::DownloadState::default())
        .setup(|app| {
            let handle = app.state::<Arc<Supervisor>>().inner().clone();
            // Clone AVANT le `move` ci-dessous : le planificateur a besoin du
            // même superviseur, et `async move` consomme la variable.
            let pour_planificateur = handle.clone();
            // Et un second clone : l'auto-téléchargement des nouveautés passe
            // par le même superviseur, en tâche de fond.
            let pour_auto_telechargement = handle.clone();
            tauri::async_runtime::spawn(async move { handle.run().await });

            // Tâche 3.1 : le planificateur tourne en tâche de fond, à côté du
            // superviseur. Il interroge le moteur par la même voie que
            // l'interface (jamais directement) et n'annonce ses résultats que
            // par l'évènement `maj://nouveaux-chapitres` — l'affichage est
            // l'affaire de la tâche 3.2, pas d'ici.
            let arret = scheduler::nouvel_arret();
            let base = app.state::<Arc<store::Store>>().inner().clone();
            tauri::async_runtime::spawn(scheduler::demarrer(
                scheduler::moteur(pour_planificateur),
                base,
                app.handle().clone(),
                pour_auto_telechargement,
                arret,
            ));

            // Tâche 3.4 : l'icône de zone est créée **ici**, dans `setup()`, et
            // non par l'interface — sinon « fermer » pourrait masquer la
            // fenêtre alors qu'aucune icône n'existe, et l'application deviendrait
            // injoignable. Rust la crée avant que la première requête ne parte.
            tray::construire(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            tray::sur_evenement_fenetre(window, event);
        })
        .build(context)
        .expect("tauri build")
        .run(|handle, event| {
            // Arrêt propre : tuer le sidecar avant de quitter, sinon le java reste orphelin.
            if let tauri::RunEvent::ExitRequested { api, .. } = event {
                // **Le drapeau casse la boucle.** `h.exit(0)` déclenche un nouveau
                // `ExitRequested`, donc sans cette garde on prévient, on relance une
                // tâche dont le `shutdown()` est un no-op, et rien n'interrompt la
                // boucle. `doit_prevenir_exit` porte la règle et ses tests.
                //
                // `QUITTER` existait déjà mais n'était lu que par
                // `sur_evenement_fenetre` — pas ici. C'est pourquoi une sortie par
                // le menu pouvait ne jamais aboutir.
                if !tray::doit_prevenir_exit(tray::en_cours_de_quitter(), true) {
                    // Déjà en cours d'extinction : on laisse la sortie se faire.
                    return;
                }
                api.prevent_exit();
                let h = handle.clone();
                tauri::async_runtime::spawn(async move {
                    h.state::<Arc<Supervisor>>().shutdown().await;
                    // On marque AVANT de sortir : c'est ce que la garde lit.
                    tray::marquer_quitter();
                    h.exit(0);
                });
            }
        });
}

#[cfg(test)]
mod tests {
    /// Toute commande enregistrée doit être réellement appelée par l'interface.
    ///
    /// Mesuré le 2026-10-04 : `commands::search` et `library::existing_chapters`
    /// étaient enregistrées depuis la phase 0 et n'étaient plus appelées depuis
    /// la 0.9 — du code qui compile, se teste vert, et ne sert à rien. Pire,
    /// `search` portait une sémantique de classification opposée à `latest` pour
    /// le même réglage. Une commande morte n'échoue jamais ; il faut donc une
    /// porte qui la fasse échouer.
    ///
    /// La recherche est volontairement grossière : elle cherche le nom de la
    /// commande dans le code de l'interface, sans distinguer la forme de l'appel.
    /// Une commande citée dans un commentaire ne poserait pas de problème ici — le
    /// but est d'attraper l'oubli, pas de prouver l'absence.
    ///
    /// **Elle lit TOUS les modules de `app/`, pas seulement `page.tsx`.** Mesuré
    /// le 2026-10-05 : `exporter_rapport` et `purger_journal` (tâche 5.5) sont
    /// appelées depuis `app/diagnostic.ts`, et la porte les déclarait morts
    /// parce qu'elle ne lisait que `page.tsx`. C'est exactement l'angle mort que
    /// `check-i18n.mjs` avait déjà eu, et que la règle « une porte qui ne peut
    /// pas crier est indiscernable d'une porte verte »-coverait.
    #[test]
    fn aucune_commande_tauri_nest_morte() {
        let racine = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        let main = std::fs::read_to_string(racine.join("src/main.rs")).expect("src/main.rs");
        let interface = tout_le_code_de_linterface(racine.join("../app"));

        let debut = main
            .find("generate_handler![")
            .expect("generate_handler! introuvable");
        let fin = main[debut..]
            .find("])")
            .map(|i| debut + i)
            .expect("fin du handler introuvable");
        let bloc = &main[debut..fin];

        let mut enregistrees: Vec<&str> = bloc
            .split("::")
            .skip(1)
            .filter_map(|mot| {
                mot.trim()
                    .trim_end_matches(',')
                    .split(|c: char| !(c.is_alphanumeric() || c == '_'))
                    .find(|s| !s.is_empty())
            })
            .collect();
        enregistrees.sort_unstable();
        enregistrees.dedup();
        assert!(
            !enregistrees.is_empty(),
            "aucune commande extraite : le parseur du handler a régressé"
        );

        // Commandes enregistrées mais dont l'interface n'a pas encore été
        // implémentée. La liste est **vide** depuis la suppression du
        // sous-système vision (traduction, packs de modèles) : ce qui en faisait
        // partie n'existe plus. Une commande qui sort de la liste doit l'être
        // parce qu'on l'appelle, pas parce qu'on a oublié — donc la liste
        // recommence à zéro plutôt que de swiper.
        let liste_blanche_preexistante: &[&str] = &[];

        let mortes: Vec<&&str> = enregistrees
            .iter()
            .filter(|c| !interface.contains(**c) && !liste_blanche_preexistante.contains(*c))
            .collect();
        assert!(
            mortes.is_empty(),
            "commandes enregistrées mais jamais appelées par l'interface : {:?}. \
             Une commande morte ne casse rien : supprimez-la, ou appelez-la.",
            mortes
        );
    }

    /// Concatène tous les modules de l'interface, pour que la porte les voie
    /// tous.
    ///
    /// Le dictionnaire i18n est **exclu** : y trouver le nom d'une commande ne
    /// prouverait pas qu'elle est appelée. L'exclure coûte le risque de rater un
    /// appel écrit dans un dictionnaire — qui n'est pas un appel.
    fn tout_le_code_de_linterface(dossier: std::path::PathBuf) -> String {
        let mut fichiers: Vec<std::path::PathBuf> = Vec::new();
        let mut pile = vec![dossier];
        while let Some(d) = pile.pop() {
            let Ok(entrees) = std::fs::read_dir(&d) else {
                continue;
            };
            for e in entrees.flatten() {
                let p = e.path();
                if p.is_dir() {
                    pile.push(p);
                } else if matches!(
                    p.extension().and_then(|x| x.to_str()),
                    Some("ts") | Some("tsx")
                ) && p.file_name().and_then(|x| x.to_str()) != Some("i18n.ts")
                {
                    fichiers.push(p);
                }
            }
        }
        // Ordre stable : le message d'échec doit être le même d'un run à l'autre.
        fichiers.sort();

        let mut texte = String::new();
        for f in fichiers {
            if let Ok(t) = std::fs::read_to_string(&f) {
                texte.push_str(&t);
                texte.push('\n');
            }
        }
        assert!(
            texte.contains("invoke("),
            "aucun appel invoke() lu : le balayage de app/ a regresse"
        );
        texte
    }
}
