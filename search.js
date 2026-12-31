/* UniVet Assistant – client-side search (no AI calls, no DOM access).
   Works in the browser and under Node for automated tests. */
(function (global) {
    'use strict';

    var MAP = { 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ö': 'o', 'ő': 'o', 'ú': 'u', 'ü': 'u', 'ű': 'u' };

    function fold(s) {
        if (s === null || s === undefined) return '';
        return String(s).toLowerCase().replace(/[áéíóöőúüű]/g, function (c) { return MAP[c] || c; });
    }

    /* Small English -> Hungarian keyword expansion for the bilingual pilot. */
    var EN2HU = {
        department: ['tanszek'],
        institute: ['intezet'],
        clinic: ['klinika'],
        rector: ['rektor'],
        dean: ['dekan'],
        library: ['konyvtar'],
        research: ['kutato'],
        professor: ['professzor']
    };

    function tokenize(query) {
        var out = [];
        String(query || '').split(/[\s,;]+/).forEach(function (w) {
            var t = fold(w);
            if (!t) return;
            out.push([t].concat(EN2HU[t] || []));
        });
        return out;
    }

    function buildIndex(records) {
        return (records || []).map(function (r) {
            return {
                rec: r,
                name: fold(r.name),
                org: fold(r.org),
                role: fold(r.role),
                degrees: fold(r.degrees),
                phones: fold((r.phones || []).join(' ')),
                exts: fold((r.extensions || []).join(' ')),
                slug: fold(r.slug)
            };
        });
    }

    /* Best (lowest) field rank for any variant of the token; null if no match. */
    function tokenRank(e, variants) {
        var best = null;
        for (var v = 0; v < variants.length; v++) {
            var t = variants[v];
            var r = null;
            if (e.name.indexOf(t) === 0) r = 0;
            else if (e.name.indexOf(t) > 0) r = 1;
            else if (e.org && e.org.indexOf(t) === 0) r = 2;
            else if (e.org && e.org.indexOf(t) > 0) r = 3;
            else if (e.role && e.role.indexOf(t) >= 0) r = 4;
            else if (e.degrees && e.degrees.indexOf(t) >= 0) r = 5;
            else if (e.exts && e.exts.indexOf(t) >= 0) r = 6;
            else if (e.phones && e.phones.indexOf(t) >= 0) r = 7;
            else if (e.slug && e.slug.indexOf(t) >= 0) r = 8;
            if (r !== null && (best === null || r < best)) best = r;
        }
        return best;
    }

    /* Combinable filters with AND semantics; only provided options filter.
       opts: { query, name, org, role, ext } – each may be empty/undefined.
       Quick-query tokens may match in different fields (existing behavior);
       name/org/role filters match each token inside the given field;
       ext filter is a folded substring match on the extension strings. */
    function searchAdvanced(index, opts) {
        opts = opts || {};
        var toks = tokenize(opts.query);
        var nameToks = tokenize(opts.name);
        var orgToks = tokenize(opts.org);
        var roleToks = tokenize(opts.role);
        var extVal = fold(opts.ext).trim();
        var hasQuick = toks.length > 0;
        var hasName = nameToks.length > 0;
        var hasOrg = orgToks.length > 0;
        var hasRole = roleToks.length > 0;
        var hasExt = extVal !== '';

        function passTokens(e, toksList, field) {
            for (var i = 0; i < toksList.length; i++) {
                if (!field || field.indexOf(toksList[i]) < 0) return false;
            }
            return true;
        }

        var hits = [];
        for (var k = 0; k < index.length; k++) {
            var e = index[k];
            var score = 0;
            var ok = true;
            if (hasQuick) {
                for (var j = 0; j < toks.length; j++) {
                    var r = tokenRank(e, toks[j]);
                    if (r === null) { ok = false; break; }
                    score += r;
                }
            }
            if (ok && hasName && !passTokens(e, nameToks, e.name)) ok = false;
            if (ok && hasOrg && !passTokens(e, orgToks, e.org)) ok = false;
            if (ok && hasRole && !passTokens(e, roleToks, e.role)) ok = false;
            if (ok && hasExt && e.exts.indexOf(extVal) < 0) ok = false;
            if (ok) hits.push({ rec: e.rec, score: score });
        }
        hits.sort(function (a, b) {
            if (a.score !== b.score) return a.score - b.score;
            return a.rec.name.localeCompare(b.rec.name, 'hu');
        });
        return hits;
    }

    function search(index, query) {
        if (!tokenize(query).length) return [];
        return searchAdvanced(index, { query: query });
    }

    global.UniVetSearch = { fold: fold, buildIndex: buildIndex, search: search, searchAdvanced: searchAdvanced };
})(typeof window !== 'undefined' ? window : globalThis);
