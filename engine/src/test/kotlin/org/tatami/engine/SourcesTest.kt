package org.tatami.engine

// Accès aux sources pour les tests, par le même chemin que la production :
// `MangaLoaderContext.parsers`. Depuis la restructuration amont du
// 2026-11-13, l'enum `MangaParserSource` compilée avec l'application est
// réservée au paquet de départ et son usage direct est une erreur de
// compilation (`@DirectParsersAccess`) : les tests lisaient donc cette copie
// au lieu du paquet en service, ce qui n'est pas non plus ce qu'ils veulent
// éprouver.
import org.koitharu.kotatsu.parsers.ParsersBundle
import org.koitharu.kotatsu.parsers.model.ParserMangaSource

private val paquetDeTest: ParsersBundle by lazy { EngineContext().parsers }

/** Une source du paquet en service, par son nom. */
fun sourceDe(nom: String): ParserMangaSource =
    requireNotNull(paquetDeTest.findSource(nom)) { "source inconnue : $nom" }

/** Toutes les sources du paquet en service, dans l'ordre du paquet. */
val sourcesTest: List<ParserMangaSource>
    get() = paquetDeTest.sources
