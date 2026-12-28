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

  // ------------------------------------------------------------ nouveaux HEC (chiffrés, visibles une fois connecté)
  var PRIVE = window.PRIVE || "";
  var NHEC = "nouveaux-hec";
  function codeMemorise() { try { return localStorage.getItem("code-prive") || sessionStorage.getItem("code-prive"); } catch (e) { return null; } }
  function connecte() { return !!(PRIVE && codeMemorise()); }
  function modeNouveaux() { return connecte() && lire("hec-version") !== "anciens"; }
  function urlNouveau(n) { return BASE + "prive/#/" + NHEC + (n ? "/" + n : ""); }
  function deb64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  // déchiffre le fichier de l'espace personnel ; renvoie { cle, donnees }
  function dechiffrer(code, env) {
    var enc = new TextEncoder(), cle;
    return crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveKey"])
      .then(function (base) {
        return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: deb64(env.sel), iterations: env.iterations }, base,
          { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
      })
      .then(function (k) { cle = k; return crypto.subtle.decrypt({ name: "AES-GCM", iv: deb64(env.iv) }, k, deb64(env.donnees)); })
      .then(function (b) { return { cle: cle, donnees: JSON.parse(new TextDecoder().decode(b)) }; });
  }
  if (modeNouveaux() && RECUEILS.hec) {
    // numéros des nouveaux HEC, mémorisés au dernier déchiffrement (sinon : on laisse l'espace perso vérifier)
    var nums = null;
    try { nums = JSON.parse(lire("nhec-numeros")); } catch (e) {}
    RECUEILS.hec.numeros = nums && nums.length ? nums : null;
  }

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
  function urlChant(slug, n) { return slug === "hec" && modeNouveaux() ? urlNouveau(n) : BASE + slug + "/" + n + "/"; }
  function allerA(form) {
    var champ = form.querySelector(".aller-numero");
    var msg = form.querySelector(".aller-message");
    var choix = form.querySelector('[name="recueil"]:checked') || form.querySelector('input[type="hidden"][name="recueil"]');
    var slug = choix ? choix.value : null;
    var n = parseInt((champ.value || "").replace(/\D/g, ""), 10);
    var info = RECUEILS[slug];
    if (!info) { msg.textContent = "Choisissez un recueil."; return false; }
    if (!n) { msg.textContent = "Tapez un numéro."; champ.focus(); return false; }
    if (info.numeros && info.numeros.indexOf(n) === -1) {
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
  function modeLecture() {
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

  if (PAGE === "chant") {
    var art = document.querySelector(".chant");
    stocker("recueil", art.dataset.recueil);
    modeLecture();
  }

  // ------------------------------------------------------------ accueil : anciens ou nouveaux HEC
  if (PAGE === "accueil") {
    var choixHec = document.querySelector(".hec-version");
    var boutonHec = document.querySelector(".gros-hec");
    var detailHec = boutonHec && boutonHec.querySelector(".gros-detail");
    var detailOrig = detailHec ? detailHec.textContent : "";
    var majHec = function () {
      if (!boutonHec) return;
      if (modeNouveaux()) {
        boutonHec.setAttribute("href", urlNouveau());
        var nb = RECUEILS.hec.numeros ? RECUEILS.hec.numeros.length : 0;
        detailHec.textContent = "Nouveaux (2022)" + (nb ? " · " + nb + " chants" : "");
      } else {
        boutonHec.setAttribute("href", BASE + "hec/");
        detailHec.textContent = detailOrig;
      }
    };
    if (choixHec && connecte()) {
      choixHec.hidden = false;
      var v = choixHec.querySelector('input[value="' + (lire("hec-version") === "anciens" ? "anciens" : "nouveaux") + '"]');
      if (v) v.checked = true;
      choixHec.addEventListener("change", function (e) {
        stocker("hec-version", e.target.value);
        location.reload();
      });
    }
    majHec();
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
        if (!modeNouveaux()) return data;
        // connecté : les HEC cherchés sont les nouveaux (déchiffrés ici, jamais envoyés ailleurs)
        return fetch(PRIVE).then(function (r) { return r.json(); })
          .then(function (env) { return dechiffrer(codeMemorise(), env); })
          .then(function (x) {
            var rec = x.donnees.recueils.filter(function (r) { return r.slug === NHEC; })[0];
            if (!rec) return data;
            return rec.chants.map(function (c) {
              return { r: "hec", n: c.numero, t: c.titre, l: (c.sections || []).reduce(function (a, s) { return a.concat(s.lignes); }, []) };
            }).concat(data.filter(function (c) { return c.r !== "hec"; }));
          })
          .catch(function () { return data; });
      })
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
          if (RECUEILS[slug].numeros && RECUEILS[slug].numeros.indexOf(n) === -1) return;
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

  // ------------------------------------------------------------ espace personnel (chants chiffrés)
  if (PAGE === "prive") {
    var boite = document.querySelector(".prive");
    var formCode = boite.querySelector(".prive-code");
    var contenu = boite.querySelector(".prive-contenu");
    var msgCode = formCode.querySelector(".aller-message");
    var retour = document.querySelector(".barre-retour");
    var titreBarre = document.querySelector(".barre-titre");
    var donnees = null;
    var cleAes = null;
    var urlsImages = [];
    var CLE = "code-prive";
    var bienvenue = false; // vrai juste après avoir tapé le code : on explique ce qui change

    function lireCode() { try { return localStorage.getItem(CLE) || sessionStorage.getItem(CLE); } catch (e) { return null; } }
    function oublierCode() { try { localStorage.removeItem(CLE); sessionStorage.removeItem(CLE); } catch (e) {} }

    function ouvrir(code, souvenir, silencieux) {
      if (!boite.dataset.prive) { msgCode.textContent = "L’espace personnel n’est pas encore créé."; return; }
      if (!window.crypto || !crypto.subtle) { msgCode.textContent = "Ce navigateur ne permet pas d’ouvrir l’espace personnel."; return; }
      msgCode.textContent = silencieux ? "" : "Vérification…";
      fetch(boite.dataset.prive)
        .then(function (r) { return r.json(); })
        .then(function (env) { return dechiffrer(code, env); })
        .then(function (x) {
          cleAes = x.cle;
          donnees = x.donnees;
          var nh = donnees.recueils.filter(function (r) { return r.slug === NHEC; })[0];
          if (nh) stocker("nhec-numeros", JSON.stringify(nh.chants.map(function (c) { return c.numero; })));
          try {
            if (souvenir) localStorage.setItem(CLE, code); else { localStorage.removeItem(CLE); sessionStorage.setItem(CLE, code); }
          } catch (e) {}
          formCode.hidden = true;
          contenu.hidden = false;
          bienvenue = !silencieux && !!nh;
          afficher();
        })
        .catch(function () {
          oublierCode();
          formCode.hidden = false;
          msgCode.textContent = silencieux ? "" : "Code incorrect.";
          var ch = formCode.querySelector(".prive-champ");
          ch.select();
        });
    }
    formCode.addEventListener("submit", function (e) {
      e.preventDefault();
      var code = formCode.querySelector(".prive-champ").value;
      if (!code) { msgCode.textContent = "Tapez le code."; return; }
      ouvrir(code, formCode.querySelector('[name="souvenir"]').checked, false);
    });
    contenu.addEventListener("click", function (e) {
      if (e.target.closest("[data-verrouiller]")) { oublierCode(); location.hash = ""; location.reload(); }
    });

    function h(s) { return echapper(String(s == null ? "" : s)).replace(/'/g, "&#39;"); }
    var ORNEMENT = '<div class="ornement" aria-hidden="true"><span></span></div>';
    function majBarre(texte, lien, titre) {
      if (retour) { retour.textContent = "‹ " + texte; retour.setAttribute("href", lien); }
      if (titreBarre) titreBarre.textContent = titre;
    }
    function sections(c) {
      return c.sections.map(function (s) {
        var etiquette = /^(Refrain|Pont|Pré-refrain)\s*(:|\(x\s*\d+\))?$/.test(s.lignes[0]);
        var lignes = s.lignes.map(function (l, i) {
          return '<span class="ligne' + (i === 0 && etiquette ? " etiquette" : "") + '">' + h(l) + "</span>";
        }).join("\n");
        var et = etiquette ? " etiquetee" : "";
        if (s.type === "refrain") return '<div class="section refrain' + et + '" role="group" aria-label="Refrain"><p>' + lignes + "</p></div>";
        if (s.type === "pont") return '<div class="section pont' + et + '" role="group" aria-label="Pont"><p>' + lignes + "</p></div>";
        var num = typeof s.numero === "number" ? '<span class="couplet-num" aria-label="Couplet ' + s.numero + '">' + s.numero + ".</span>" : "";
        return '<div class="section couplet' + (num ? " numerote" : "") + et + '">' + num + "<p>" + lignes + "</p></div>";
      }).join("\n");
    }
    // partition : images chiffrées (12 octets d'IV puis le chiffré), déchiffrées dans le navigateur
    function chargerPartition(boite, ids) {
      ids.forEach(function (id) {
        var img = document.createElement("img");
        img.alt = "Partition, page " + (boite.children.length + 1);
        img.className = "partition-page chargement";
        boite.appendChild(img);
        fetch(BASE + "prive/p/" + id + ".bin")
          .then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); })
          .then(function (buf) {
            var t = new Uint8Array(buf);
            return crypto.subtle.decrypt({ name: "AES-GCM", iv: t.slice(0, 12) }, cleAes, t.slice(12));
          })
          .then(function (png) {
            var u = URL.createObjectURL(new Blob([png], { type: "image/png" }));
            urlsImages.push(u);
            img.src = u;
            img.classList.remove("chargement");
          })
          .catch(function () { img.classList.remove("chargement"); img.alt = "Page indisponible (hors connexion ?)"; img.classList.add("erreur"); });
      });
    }
    function lireVue() { try { return localStorage.getItem("prive-vue") || "partition"; } catch (e) { return "partition"; } }
    contenu.addEventListener("change", function (e) {
      if (e.target.name === "vue") { try { localStorage.setItem("prive-vue", e.target.value); } catch (x) {} afficher(); }
    });
    // glisser le doigt de côté (vers la droite ou la gauche) : bascule Paroles ⇄ Partition
    var depart = null;
    contenu.addEventListener("touchstart", function (e) {
      depart = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null;
    }, { passive: true });
    contenu.addEventListener("touchmove", function (e) { if (e.touches.length > 1) depart = null; }, { passive: true });
    contenu.addEventListener("touchend", function (e) {
      if (!depart || e.changedTouches.length !== 1) return;
      var dx = e.changedTouches[0].clientX - depart.x, dy = e.changedTouches[0].clientY - depart.y;
      var zoome = window.visualViewport && window.visualViewport.scale > 1.05;
      var d = depart; depart = null;
      if (zoome || Date.now() - d.t > 800 || Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
      var autre = contenu.querySelector('input[name="vue"]:not(:checked):not(:disabled)');
      if (!autre) return;
      autre.checked = true;
      try { localStorage.setItem("prive-vue", autre.value); } catch (x) {}
      afficher();
    });

    function afficher() {
      if (!donnees) return;
      if (location.hash.length > 2) bienvenue = false;
      urlsImages.forEach(function (u) { URL.revokeObjectURL(u); });
      urlsImages = [];
      var m = location.hash.match(/^#\/([a-z0-9-]+)(?:\/(\d+))?$/);
      var rec = m && donnees.recueils.filter(function (r) { return r.slug === m[1]; })[0];
      var html;
      // les nouveaux HEC s'affichent comme le recueil HEC du site (et non comme un recueil de l'espace perso)
      var nouveaux = rec && rec.slug === NHEC;
      root.dataset.recueil = nouveaux ? "hec" : "neutre";
      var nomRec = nouveaux ? "Hymnes et Cantiques" : rec && rec.nom;
      if (!rec) {
        var mesRecueils = donnees.recueils.filter(function (r) { return r.slug !== NHEC; });
        majBarre("Accueil", BASE, "Mes chants");
        html = (bienvenue
          ? '<div class="prive-bienvenue" role="status"><p class="prive-bienvenue-titre">Vous êtes connecté.</p>' +
            "<p>Sur cet appareil, le recueil <strong>HEC</strong> affiche maintenant les <strong>nouveaux Hymnes et Cantiques (2022)</strong> " +
            "à la place des anciens : accueil, numéros, recherche. Chaque chant a ses paroles et sa partition (glissez le doigt de côté pour passer de l’un à l’autre).</p>" +
            "<p>Les numéros ne sont pas les mêmes que dans l’ancien recueil. Pour revenir aux anciens HEC, utilisez le choix « Anciens / Nouveaux » sur la page d’accueil.</p>" +
            '<p class="prive-bienvenue-actions"><a class="btn-principal" href="#/' + NHEC + '">Ouvrir les nouveaux HEC</a> ' +
            '<a class="btn-secondaire" href="' + BASE + '">Accueil</a></p></div>'
          : "") +
          '<h1 class="liste-titre">Mes chants</h1>' + ORNEMENT +
          (mesRecueils.length
            ? '<nav class="gros-boutons" aria-label="Mes recueils">' + mesRecueils.map(function (r) {
                return '<a class="gros-bouton" href="#/' + h(r.slug) + '"><span class="gros-nom">' + h(r.nom) + '</span><span class="gros-detail">' +
                  r.chants.length + " chant" + (r.chants.length > 1 ? "s" : "") + '</span><span class="gros-fleche" aria-hidden="true">›</span></a>';
              }).join("") + "</nav>"
            : '<p class="prive-vide">Votre espace est vide pour l’instant.</p>') +
          '<p class="pied"><button type="button" class="btn-secondaire" data-verrouiller>Verrouiller l’espace</button></p>';
        contenu.innerHTML = html;
        window.scrollTo(0, 0);
        return;
      }
      var i = m[2] ? rec.chants.map(function (c) { return c.numero; }).indexOf(parseInt(m[2], 10)) : -1;
      if (i === -1) {
        majBarre(nouveaux ? "Accueil" : "Retour", nouveaux ? BASE : "#/", nomRec);
        contenu.innerHTML = '<h1 class="liste-titre">Table des chants</h1>' + ORNEMENT + '<ol class="liste liste-prive">' +
          rec.chants.map(function (c) {
            return '<li id="p' + c.numero + '"><a href="#/' + h(rec.slug) + "/" + c.numero + '"><span class="num">' + c.numero +
              '</span><span class="titre">' + h(c.titre) + "</span></a></li>";
          }).join("") + "</ol>";
        var dernier = sessionStorage.getItem("prive-dernier");
        var cible = dernier && document.getElementById("p" + dernier);
        if (cible) cible.scrollIntoView({ block: "center" }); else window.scrollTo(0, 0);
        return;
      }
      var c = rec.chants[i], prec = rec.chants[i - 1], suiv = rec.chants[i + 1];
      try { sessionStorage.setItem("prive-dernier", c.numero); } catch (e) {}
      majBarre("Table", "#/" + rec.slug, nomRec);
      var aParoles = c.sections && c.sections.length > 0;
      var aPartition = c.partition && c.partition.length > 0;
      var vue = !aPartition ? "paroles" : !aParoles ? "partition" : lireVue();
      var bascule = aPartition
        ? '<div class="choix-recueil vue-choix" role="radiogroup" aria-label="Affichage">' +
          '<label class="choix"><input type="radio" name="vue" value="paroles"' + (vue === "paroles" ? " checked" : "") + (aParoles ? "" : " disabled") +
          '><span>Paroles</span></label><label class="choix"><input type="radio" name="vue" value="partition"' + (vue === "partition" ? " checked" : "") +
          "><span>Partition</span></label></div>" +
          (aParoles ? '<p class="vue-info vue-astuce">Glissez le doigt de côté pour passer de l’un à l’autre.</p>' : '<p class="vue-info">Paroles pas encore saisies pour ce chant.</p>')
        : "";
      contenu.innerHTML = '<article class="chant"><header class="chant-entete"><h1><span class="chant-num">' + c.numero +
        '</span> <span class="chant-titre">' + h(c.titre) + "</span></h1>" +
        (c.sous_titre ? '<p class="chant-sous-titre">' + h(c.sous_titre) + "</p>" : "") + ORNEMENT + bascule + "</header>" +
        (vue === "partition" ? '<div class="partition"></div>' : '<div class="paroles">' + sections(c) + "</div>") +
        (c.copyright ? '<p class="copyright">' + h(c.copyright) + "</p>" : "") + "</article>" +
        '<nav class="nav-chant" aria-label="Chant précédent ou suivant">' +
        (prec ? '<a class="nav-prec" href="#/' + h(rec.slug) + "/" + prec.numero + '" rel="prev" aria-label="Chant précédent : ' + prec.numero + '">‹ précédent</a>' : '<span class="nav-prec vide"></span>') +
        '<span class="nav-num" aria-hidden="true">— ' + c.numero + " —</span>" +
        (suiv ? '<a class="nav-suiv" href="#/' + h(rec.slug) + "/" + suiv.numero + '" rel="next" aria-label="Chant suivant : ' + suiv.numero + '">tournez la page ›</a>' : '<span class="nav-suiv vide"></span>') +
        "</nav>";
      if (vue === "partition") chargerPartition(contenu.querySelector(".partition"), c.partition);
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", afficher);
    modeLecture();
    var code = lireCode();
    if (code) { formCode.hidden = true; ouvrir(code, !!(function () { try { return localStorage.getItem(CLE); } catch (e) { return null; } })(), true); }
    else formCode.querySelector(".prive-champ").focus();
  }

  // ------------------------------------------------------------ hors ligne
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register(BASE + "sw.js", { scope: BASE }).catch(function () {});
    });
  }
})();
