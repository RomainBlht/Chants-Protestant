#!/usr/bin/env node
// Petit serveur local pour tester le site généré (dist/) : npm run dev
// Puis ouvrir http://localhost:8080 (ou l'adresse affichée).
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const DIST = join(fileURLToPath(new URL("..", import.meta.url)), "dist");
const PORT = Number(process.env.PORT) || 8080;
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png",
};

createServer(async (req, res) => {
  let chemin = decodeURIComponent(new URL(req.url, "http://x").pathname);
  chemin = normalize(chemin).replace(/^(\.\.[/\\])+/, "");
  let fichier = join(DIST, chemin);
  try {
    const s = await stat(fichier);
    if (s.isDirectory()) {
      if (!chemin.endsWith("/")) { res.writeHead(301, { Location: chemin + "/" }); return res.end(); }
      fichier = join(fichier, "index.html");
    }
    const contenu = await readFile(fichier);
    res.writeHead(200, { "Content-Type": TYPES[extname(fichier)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(contenu);
  } catch {
    res.writeHead(404, { "Content-Type": TYPES[".html"] });
    res.end(await readFile(join(DIST, "404.html")).catch(() => "Introuvable"));
  }
}).listen(PORT, () => console.log(`Site local : http://localhost:${PORT}  (Ctrl+C pour arrêter)`));
