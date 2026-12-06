/* HEC Reflets — interactions (aucune dépendance, aucun traceur). */
(function () {
  "use strict";

  var BASE = document.body.dataset.base || "/";
  var PAGE = document.body.dataset.page;
  var RECUEILS = window.RECUEILS || {};
  var root = document.documentElement;
  // numéros existants, à partir des plages compactes fournies par la page
  Object.keys(RECUEILS).forEach(function (slug) {
    var nums = [];
    RECUEILS[slug].plages.forEach(function (p) { for (var n = p[0]; n <= p[1]; n++) nums.push(n); });
    RECUEILS[slug].numeros = nums;
  });

  function stocker(cle, val) { try { localStorage.setItem(cle, val); } catch (e) {} }
  function lire(cle) { try { return localStorage.getItem(cle); } catch (e) { return null; } }

  // ------------------------------------------------------------ thème clair / sombre
  function themeEffectif() {
    if (root.dataset.theme) return root.dataset.theme;
    return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "sombre" : "clair";
  }
  function majCouleurBarre() {
    var meta = document.querySelectorAll('meta[name="theme-color"]');
    var c = themeEffectif() === "sombre" ? "#1c1814" : "#f3ede1";
    meta.forEach(function (m) { m.setAttribute("content", c); m.removeAttribute("media"); });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-action]");
    if (!b) return;
    var a = b.dataset.action;
    if (a === "theme") {
      var t = themeEffectif() === "sombre" ? "clair" : "sombre";
      root.dataset.theme = t;
      stocker("theme", t);
      majCouleurBarre();
    } else if (a === "taille-plus") changerTaille(+1);
    else if (a === "taille-moins") changerTaille(-1);
    else if (a === "aller") ouvrirDialogue();
    else if (a === "fermer") fermerDialogue();
  });
  if (root.dataset.theme) majCouleurBarre();

  // menu « Aa » (taille, thème) : se ferme en touchant ailleurs ou avec Échap
  var reglages = document.querySelector(".reglages");
  if (reglages) {
    document.addEventListener("click", function (e) { if (reglages.open && !reglages.contains(e.target)) reglages.open = false; });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") reglages.open = false; });
  }

  // ------------------------------------------------------------ taille du texte
  var TAILLES = [0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.3];
  function changerTaille(sens) {
    var actuelle = parseFloat(getComputedStyle(root).getPropertyValue("--taille")) || 1;
    var i = 0;
    for (var k = 0; k < TAILLES.length; k++) if (Math.abs(TAILLES[k] - actuelle) < Math.abs(TAILLES[i] - actuelle)) i = k;
    i = Math.max(0, Math.min(TAILLES.length - 1, i + sens));
    root.style.setProperty("--taille", TAILLES[i]);
    stocker("taille", TAILLES[i]);
  }

  // ------------------------------------------------------------ aller au numéro
  function urlChant(slug, n) { return BASE + slug + "/" + n + "/"; }
  function allerA(form) {
    var champ = form.querySelector(".aller-numero");
    var msg = form.querySelector(".aller-message");
    var choix = form.querySelector('[name="recueil"]:checked') || form.querySelector('input[type="hidden"][name="recueil"]');
    var slug = choix ? choix.value : null;
    var n = parseInt((champ.value || "").replace(/\D/g, ""), 10);
    var info = RECUEILS[slug];
    if (!info) { msg.textContent = "Choisissez un recueil."; return false; }
    if (!n) { msg.textContent = "Tapez un numéro."; champ.focus(); return false; }
    if (info.numeros.indexOf(n) === -1) {
      var max = info.numeros[info.numeros.length - 1];
      msg.textContent = "Pas de chant n°" + n + " dans " + info.nom + " (1 à " + max + ").";
      champ.select();
      return false;
    }
    stocker("recueil", slug);
    location.href = urlChant(slug, n);
    return true;
  }
  document.querySelectorAll("form[data-aller-inline]").forEach(function (f) {
    var dernier = lire("recueil");
    if (dernier) {
      var r = f.querySelector('input[type="radio"][value="' + dernier + '"]');
      if (r) r.checked = true;
    }
    f.addEventListener("submit", function (e) { e.preventDefault(); allerA(f); });
    f.addEventListener("change", function () { f.querySelector(".aller-message").textContent = ""; });
  });

  var dialogue = document.getElementById("dialogue-numero");
  function ouvrirDialogue() {
    if (!dialogue) return;
    var f = dialogue.querySelector("form");
    if (!f.querySelector('[name="recueil"]:checked')) {
      var r = f.querySelector('input[value="' + (lire("recueil") || "hec") + '"]');
      if (r) r.checked = true;
    }
    f.querySelector(".aller-message").textContent = "";
    var champ = f.querySelector(".aller-numero");
    champ.value = "";
    if (dialogue.showModal) dialogue.showModal(); else dialogue.setAttribute("open", "");
    champ.focus();
  }
  function fermerDialogue() { if (dialogue) (dialogue.close ? dialogue.close() : dialogue.removeAttribute("open")); }
  if (dialogue) {
    var fd = dialogue.querySelector("form");
    fd.addEventListener("submit", function (e) { e.preventDefault(); if (allerA(fd)) fermerDialogue(); });
    dialogue.addEventListener("click", function (e) { if (e.target === dialogue) fermerDialogue(); });
  }

  // ------------------------------------------------------------ page d'un chant
  if (PAGE === "chant") {
    var art = document.querySelector(".chant");
    stocker("recueil", art.dataset.recueil);

    // flèches du clavier (ordinateur)
    document.addEventListener("keydown", function (e) {
      if (e.target.closest("input, dialog")) return;
      if (e.key === "ArrowLeft") { var p = document.querySelector("a[rel=prev]"); if (p) location.href = p.href; }
      if (e.key === "ArrowRight") { var s = document.querySelector("a[rel=next]"); if (s) location.href = s.href; }
    });

    // écran toujours allumé pendant la lecture (si le navigateur le permet)
    var verrou = null;
    function garderAllume() {
      if (!("wakeLock" in navigator) || document.visibilityState !== "visible" || verrou) return;
      navigator.wakeLock.request("screen").then(function (v) {
        verrou = v;
        v.addEventListener("release", function () { verrou = null; });
      }).catch(function () {});
    }
    garderAllume();
    document.addEventListener("visibilitychange", garderAllume);
    // certains navigateurs exigent un geste de l'utilisateur
    document.addEventListener("pointerdown", garderAllume, { passive: true });
  }

  // ------------------------------------------------------------ recherche
  function normaliser(s) {
    return s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/œ/g, "oe").replace(/Œ/g, "OE").replace(/æ/g, "ae").replace(/Æ/g, "AE")
      .replace(/[’'ʼ`]/g, " ")
      .replace(/[^\w\s-]/g, " ")
      .toLowerCase();
  }
  function echapper(s) {
    return s.replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  // surligne les mots trouvés dans le texte d'origine (en tenant compte des accents)
  function surligner(texte, mots) {
    var norm = "", carte = [];
    for (var i = 0; i < texte.length; i++) {
      var n = normaliser(texte[i]);
      for (var j = 0; j < n.length; j++) { norm += n[j]; carte.push(i); }
    }
    var marques = new Array(texte.length).fill(false);
    mots.forEach(function (m) {
      var p = norm.indexOf(m);
      while (p !== -1) {
        for (var k = p; k < p + m.length; k++) marques[carte[k]] = true;
        p = norm.indexOf(m, p + m.length);
      }
    });
    var out = "", dans = false;
    for (var q = 0; q < texte.length; q++) {
      if (marques[q] && !dans) { out += "<mark>"; dans = true; }
      if (!marques[q] && dans) { out += "</mark>"; dans = false; }
      out += echapper(texte[q]);
    }
    return out + (dans ? "</mark>" : "");
  }

  if (PAGE === "recherche") {
    var champ = document.getElementById("q");
    var etat = document.querySelector(".recherche-etat");
    var liste = document.querySelector(".resultats");
    var index = null;
    etat.textContent = "Chargement…";
    fetch("__INDEX_RECHERCHE__")
      .then(function (r) { return r.json(); })
      .then(function (data) {
        index = data.map(function (c) {
          return { c: c, t: normaliser(c.t), l: c.l.map(normaliser), tout: normaliser(c.t + " " + c.l.join(" ")) };
        });
        var q = new URLSearchParams(location.search).get("q");
        if (q) champ.value = q;
        chercher();
      })
      .catch(function () { etat.textContent = "Impossible de charger la recherche."; });

    var minuterie;
    champ.addEventListener("input", function () { clearTimeout(minuterie); minuterie = setTimeout(chercher, 120); });

    function chercher() {
      if (!index) return;
      var brut = champ.value.trim();
      var url = new URL(location.href);
      if (brut) url.searchParams.set("q", brut); else url.searchParams.delete("q");
      history.replaceState(null, "", url);
      liste.innerHTML = "";
      if (!brut) { etat.textContent = "Tapez un mot du titre ou des paroles."; return; }

      var html = "";
      // un numéro seul : accès direct dans chaque recueil
      if (/^\d{1,4}$/.test(brut)) {
        var n = parseInt(brut, 10);
        Object.keys(RECUEILS).forEach(function (slug) {
          if (RECUEILS[slug].numeros.indexOf(n) === -1) return;
          var e = index.find(function (x) { return x.c.r === slug && x.c.n === n; });
          html += '<li class="res-num-direct"><a href="' + urlChant(slug, n) + '"><span class="res-tete"><span class="badge badge-' + slug + '">' +
            RECUEILS[slug].nom + '</span><span class="res-num">' + n + '</span><span class="res-titre">' + echapper(e ? e.c.t : "") + "</span></span></a></li>";
        });
      }

      var mots = normaliser(brut).split(/\s+/).filter(Boolean);
      var res = [];
      if (mots.length) {
        index.forEach(function (x) {
          for (var i = 0; i < mots.length; i++) if (x.tout.indexOf(mots[i]) === -1) return;
          var score = 0;
          var phrase = mots.join(" ");
          if (x.t.indexOf(phrase) !== -1) score += 100;
          if (x.t.indexOf(phrase) === 0) score += 50;
          mots.forEach(function (m) { if (x.t.indexOf(m) !== -1) score += 10; });
          var ligne = -1;
          for (var k = 0; k < x.l.length; k++) {
            if (x.l[k].indexOf(phrase) !== -1) { ligne = k; score += 20; break; }
          }
          if (ligne === -1) for (var k2 = 0; k2 < x.l.length; k2++) if (x.l[k2].indexOf(mots[0]) !== -1) { ligne = k2; break; }
          res.push({ x: x, score: score, ligne: ligne });
        });
      }
      res.sort(function (a, b) { return b.score - a.score || (a.x.c.r < b.x.c.r ? -1 : a.x.c.r > b.x.c.r ? 1 : a.x.c.n - b.x.c.n); });
      var max = 100;
      res.slice(0, max).forEach(function (r) {
        var c = r.x.c;
        var extrait = r.ligne >= 0 ? c.l[r.ligne] : c.l[0] || "";
        html += '<li><a href="' + urlChant(c.r, c.n) + '"><span class="res-tete"><span class="badge badge-' + c.r + '">' + RECUEILS[c.r].nom +
          '</span><span class="res-num">' + c.n + '</span><span class="res-titre">' + surligner(c.t, mots) + '</span></span>' +
          '<span class="res-extrait">' + surligner(extrait, mots) + "</span></a></li>";
      });
      liste.innerHTML = html;
      etat.textContent = res.length === 0 && !html ? "Aucun chant trouvé." :
        res.length + " chant" + (res.length > 1 ? "s" : "") + " trouvé" + (res.length > 1 ? "s" : "") + (res.length > max ? " (" + max + " premiers affichés)" : "") + ".";
    }
  }

  // ------------------------------------------------------------ hors ligne
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register(BASE + "sw.js", { scope: BASE }).catch(function () {});
    });
  }
})();
