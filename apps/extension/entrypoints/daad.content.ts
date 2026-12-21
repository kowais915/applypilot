/**
 * DAAD International Programmes: an "Add to ApplyPilot" button on every programme, on result lists
 * and detail pages. Adding reads the programme's detail page (same site, the user's own browser)
 * and saves it to the Tracker, with its deadline, fees, requirements and whether it has an NC.
 * Nothing is sent anywhere else.
 */
import { daadDetailUrl, daadIdFromUrl, type DaadPage } from "@applypilot/core";

type Admission = "open" | "nc" | "unknown";
type AddResult = { ok: true; status: "added" | "updated"; admission: Admission; deadline?: string } | { ok: false; error: string };

export default defineContentScript({
  matches: ["https://www2.daad.de/deutschland/studienangebote/international-programmes/*"],
  runAt: "document_idle",
  main() {
    if (window.top !== window) return;
    // DAAD's maintenance page (503) and other non-programme pages: stay out of the way
    if (/wartungsarbeiten|maintenance/i.test(document.title)) return;
    const lang = /\/international-programmes\/de\//.test(location.pathname) ? "de" : "en";
    const T =
      lang === "de"
        ? { add: "Zu ApplyPilot hinzufügen", adding: "Wird hinzugefügt…", added: "In ApplyPilot", noNc: "Kein NC", nc: "NC", ncUnknown: "NC nicht angegeben", failed: "Ging nicht – nochmal", setup: "ApplyPilot erst einrichten", all: (n: number) => `Alle ${n} hinzufügen`, skipNc: "NC überspringen" }
        : { add: "Add to ApplyPilot", adding: "Adding…", added: "In ApplyPilot", noNc: "No NC", nc: "NC", ncUnknown: "NC not stated", failed: "Didn't work, try again", setup: "Set up ApplyPilot first", all: (n: number) => `Add all ${n}`, skipNc: "Skip NC" };

    const CSS = `
      :host{all:initial}
      .w{display:inline-flex;align-items:center;gap:6px;margin:10px 0 2px;white-space:nowrap;font:600 13px/1 system-ui,-apple-system,Segoe UI,sans-serif}
      button{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:8px 13px;background:#ffd400;color:#15171c;font:inherit}
      button:hover{background:#f0c800} button:focus-visible{outline:2px solid #15171c;outline-offset:2px}
      button[disabled]{cursor:default}
      button.done{background:#15171c;color:#fff}
      .dot{width:18px;height:18px;border-radius:5px;background:#15171c;color:#ffd400;display:grid;place-items:center;font:800 9px system-ui}
      button.done .dot{background:#ffd400;color:#15171c}
      .b{border-radius:999px;padding:5px 9px;font:700 11.5px system-ui,-apple-system,Segoe UI,sans-serif}
      .open{background:#dcf5e3;color:#0d5a26} .nc{background:#fde1df;color:#8a1c12} .unknown{background:#ecebe6;color:#55534c}
    `;

    /* ── talking to ApplyPilot ── */
    const send = <R>(msg: object) => chrome.runtime.sendMessage(msg) as Promise<R>;
    let known: Record<string, Admission> = {};
    const refreshKnown = async (ids: string[]) => {
      if (!ids.length) return;
      const r = await send<{ known?: Record<string, Admission> }>({ type: "ap:daad-known", ids }).catch(() => ({}) as { known?: Record<string, Admission> });
      known = { ...known, ...(r.known ?? {}) };
    };

    /* ── reading a detail page ── */
    const txt = (e: Element | null | undefined) => (e?.textContent ?? "").replace(/\s+/g, " ").trim();
    function readDetail(doc: Document, id: string, url: string, fallback?: Partial<DaadPage>): DaadPage {
      const pairs: DaadPage["pairs"] = [];
      for (const dt of Array.from(doc.querySelectorAll("dt"))) {
        let dd = dt.nextElementSibling;
        while (dd && dd.tagName !== "DD" && dd.tagName !== "DT") dd = dd.nextElementSibling;
        if (!dd || dd.tagName !== "DD") continue;
        // keep line structure for application periods ("For the winter semester: …")
        const clone = dd.cloneNode(true) as HTMLElement;
        clone.querySelectorAll("br,p,li,div").forEach((n) => n.append(" "));
        pairs.push({
          label: txt(dt),
          text: txt(clone),
          links: Array.from(dd.querySelectorAll("a[href]")).map((a) => (a as HTMLAnchorElement).href),
        });
      }
      // the contact box (right column) has "Course website" / "Email" links outside the facts list
      const site = Array.from(doc.querySelectorAll<HTMLAnchorElement>("a[href^='http']")).find((a) => /^(course|programme|study programme) website$|^website$|^webseite/i.test(txt(a)) && !/daad\.de/.test(a.href));
      if (site) pairs.push({ label: "Course website", text: txt(site), links: [site.href] });
      const mail = doc.querySelector<HTMLAnchorElement>("a[href^='mailto:']");
      if (mail) pairs.push({ label: "Contact", text: txt(mail), links: [mail.href] });
      return {
        id,
        url,
        title: txt(doc.querySelector(".c-detail-header__title, h2[class*=detail-header__title], main h1, main h2")) || fallback?.title,
        subtitle: txt(doc.querySelector(".c-detail-header__subtitle, h3[class*=detail-header__subtitle]")) || fallback?.subtitle,
        degreeLine: fallback?.degreeLine,
        pairs: pairs.length ? pairs : (fallback?.pairs ?? []),
      };
    }

    /** What the result card itself shows (used if the detail page can't be read). */
    function readCard(card: Element, link: HTMLAnchorElement): Partial<DaadPage> {
      const spans = Array.from(link.querySelectorAll(":scope > span")).map((s) => txt(s));
      const [degreeLine, title, university, city] = spans.length >= 3 ? spans : txt(link).split(/\s*•\s*/);
      const pairs: DaadPage["pairs"] = [];
      const LABELS = /^(Language|Languages|Beginning|Duration|Tuition fees per semester|Application deadline|Sprache|Studienbeginn|Dauer|Studiengebühren pro Semester|Bewerbungsschluss)$/i;
      for (const el of Array.from(card.querySelectorAll("*"))) {
        if (el.children.length || !LABELS.test(txt(el))) continue;
        const val = txt(el.nextElementSibling) || txt(el.parentElement).replace(txt(el), "").trim();
        if (val) pairs.push({ label: txt(el), text: val, links: [] });
      }
      return { degreeLine, title, subtitle: [university, city].filter(Boolean).join(" • "), pairs };
    }

    async function addProgramme(id: string, fromCard?: { card: Element; link: HTMLAnchorElement }): Promise<AddResult> {
      let page: DaadPage;
      const onThisPage = daadIdFromUrl(location.href) === id;
      const fallback = fromCard ? readCard(fromCard.card, fromCard.link) : undefined;
      if (onThisPage) {
        page = readDetail(document, id, location.href.split("#")[0]!, fallback);
      } else {
        const url = daadDetailUrl(id, lang);
        try {
          const res = await fetch(url, { credentials: "include" });
          if (!res.ok) throw new Error(String(res.status));
          page = readDetail(new DOMParser().parseFromString(await res.text(), "text/html"), id, url, fallback);
        } catch {
          if (!fallback) return { ok: false, error: "fetch" };
          page = { id, url, ...fallback, pairs: fallback.pairs ?? [] };
        }
      }
      if (!page.title || /wartungsarbeiten|maintenance/i.test(page.title)) return { ok: false, error: "empty" };
      const r = await send<AddResult>({ type: "ap:daad-add", page }).catch(() => ({ ok: false, error: "extension" }) as AddResult);
      if (r.ok) known[id] = r.admission;
      return r;
    }

    /* ── one button ── */
    const buttons = new Map<string, { set: (state: "idle" | "busy" | "failed" | "setup" | Admission) => void; run: () => Promise<AddResult> }>();

    function makeButton(id: string, at: Element, where: InsertPosition, fromCard?: { card: Element; link: HTMLAnchorElement }) {
      const host = document.createElement("span");
      host.dataset.applypilot = id;
      host.style.cssText = "display:block";
      const root = host.attachShadow({ mode: "closed" });
      root.innerHTML = `<style>${CSS}</style><span class="w"><button type="button"><span class="dot">AP</span><span class="l"></span></button><span class="b" hidden></span></span>`;
      const btn = root.querySelector("button")!;
      const label = root.querySelector(".l")!;
      const badge = root.querySelector(".b") as HTMLElement;
      const set = (state: "idle" | "busy" | "failed" | "setup" | Admission) => {
        btn.className = "";
        btn.disabled = state === "busy";
        badge.hidden = true;
        if (state === "idle") label.textContent = `+ ${T.add}`;
        else if (state === "busy") label.textContent = T.adding;
        else if (state === "failed") label.textContent = T.failed;
        else if (state === "setup") label.textContent = T.setup;
        else {
          btn.className = "done";
          label.textContent = `✓ ${T.added}`;
          badge.hidden = false;
          badge.className = `b ${state}`;
          badge.textContent = state === "open" ? T.noNc : state === "nc" ? T.nc : T.ncUnknown;
          badge.title = state === "unknown" ? "The DAAD listing doesn't say whether admission is restricted. Check the university's page." : "";
        }
      };
      const run = async () => {
        set("busy");
        const r = await addProgramme(id, fromCard);
        set(r.ok ? r.admission : r.error === "locked" ? "setup" : "failed");
        return r;
      };
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        void run();
      });
      set(known[id] ?? "idle");
      at.insertAdjacentElement(where, host);
      buttons.set(id, { set, run });
    }

    /* ── result lists: find each programme card ── */
    const detailLinks = () =>
      Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="/detail/"]')).filter((a) => daadIdFromUrl(a.href) && !a.closest("[data-applypilot]"));

    function cardFor(link: HTMLAnchorElement, id: string): Element {
      // the largest ancestor whose detail links all point at this one programme
      let el: Element = link;
      while (el.parentElement && el.parentElement !== document.body) {
        const ids = new Set(Array.from(el.parentElement.querySelectorAll<HTMLAnchorElement>('a[href*="/detail/"]')).map((a) => daadIdFromUrl(a.href)).filter(Boolean));
        if (ids.size > 1 || (ids.size === 1 && !ids.has(id))) break;
        el = el.parentElement;
      }
      return el;
    }

    let bar: { update: (n: number) => void } | null = null;
    async function scanList() {
      const byId = new Map<string, HTMLAnchorElement>();
      for (const a of detailLinks()) {
        const id = daadIdFromUrl(a.href)!;
        if (!byId.has(id) && !buttons.has(id)) byId.set(id, a);
      }
      if (!byId.size) return;
      await refreshKnown([...byId.keys()]);
      for (const [id, link] of byId) {
        const card = cardFor(link, id);
        if (card === link || card.querySelector("[data-applypilot]")) continue;
        // below the title row: step out of flex/grid rows (DAAD puts bookmark icons beside the title)
        let at: Element = link.closest("h1,h2,h3,h4") ?? link;
        while (at.parentElement && at.parentElement !== card && /flex|grid/.test(getComputedStyle(at.parentElement).display)) at = at.parentElement;
        makeButton(id, at, "afterend", { card, link });
      }
      if (onResults) (bar ??= makeBar()).update(buttons.size);
    }

    /* ── "Add all" bar on result pages ── */
    function makeBar() {
      const host = document.createElement("div");
      host.dataset.applypilot = "bar";
      host.style.cssText = "position:fixed;right:20px;bottom:20px;z-index:2147483646";
      const root = host.attachShadow({ mode: "closed" });
      root.innerHTML = `<style>${CSS}
        .bar{display:flex;align-items:center;gap:10px;background:#15171c;color:#fff;border-radius:999px;padding:6px 6px 6px 10px;font:500 13px system-ui,-apple-system,Segoe UI,sans-serif;box-shadow:0 12px 32px -10px rgba(0,0,0,.5)}
        .dot{background:#ffd400;color:#15171c;width:24px;height:24px;border-radius:7px;font-size:11px}
        label{display:flex;align-items:center;gap:5px;cursor:pointer;opacity:.85} input{accent-color:#ffd400;margin:0}
        .x{background:none;color:#fff;opacity:.6;padding:6px 8px} .x:hover{opacity:1;background:none}
      </style>
      <div class="bar" role="status" aria-live="polite"><span class="dot">AP</span><span class="m"></span>
        <label><input type="checkbox" checked> ${T.skipNc}</label>
        <button type="button" class="go"></button><button type="button" class="x" aria-label="Close">×</button></div>`;
      const m = root.querySelector(".m")!;
      const go = root.querySelector(".go") as HTMLButtonElement;
      const skip = root.querySelector("input") as HTMLInputElement;
      let busy = false;
      let summary = "";
      root.querySelector(".x")!.addEventListener("click", () => host.remove());
      go.addEventListener("click", async () => {
        if (busy) return;
        busy = true;
        go.disabled = true;
        let added = 0, skipped = 0, failed = 0, n = 0;
        const todo = [...buttons.entries()].filter(([id]) => !known[id]);
        for (const [, b] of todo) {
          m.textContent = `${T.adding} ${++n}/${todo.length}`;
          const r = await b.run();
          if (!r.ok) failed++;
          else if (skip.checked && r.admission === "nc") {
            // added to read the page; NC ones are taken out again when "Skip NC" is on
            const id = [...buttons.entries()].find(([, x]) => x === b)![0];
            await send({ type: "ap:daad-remove", id });
            delete known[id];
            b.set("idle");
            skipped++;
          } else added++;
          await new Promise((res) => setTimeout(res, 400)); // gentle on DAAD's servers
        }
        summary = lang === "de" ? `${added} hinzugefügt${skipped ? ` · ${skipped} mit NC übersprungen` : ""}${failed ? ` · ${failed} fehlgeschlagen` : ""}` : `Added ${added}${skipped ? ` · skipped ${skipped} with NC` : ""}${failed ? ` · ${failed} failed` : ""}`;
        busy = false;
        update(buttons.size);
      });
      const update = (count: number) => {
        const left = [...buttons.keys()].filter((id) => !known[id]).length;
        if (!busy) {
          m.textContent = summary || "ApplyPilot";
          go.textContent = left ? T.all(left) : `✓ ${T.added}`;
          go.disabled = !left;
          go.className = left ? "go" : "go done";
        }
        host.style.display = count ? "" : "none";
      };
      document.documentElement.append(host);
      return { update };
    }

    /* ── detail page: one button under the title ── */
    const onResults = /\/international-programmes\/(?:en|de)\/result\//.test(location.pathname);
    const detailId = daadIdFromUrl(location.href);
    if (detailId) {
      void refreshKnown([detailId]).then(() => {
        const title = document.querySelector(".c-detail-header__title, h2[class*=detail-header__title], main h1") ?? document.querySelector("main h2");
        // only on a real programme page: it has the facts list or DAAD's detail header
        const isProgramme = document.querySelector(".c-detail-header__title, h2[class*=detail-header__title]") || document.querySelectorAll("dt").length >= 3;
        if (title && isProgramme && !buttons.has(detailId)) makeButton(detailId, document.querySelector(".c-detail-header__subtitle") ?? title, "afterend");
      });
    }

    // result lists render after load and change with filters/paging
    void scanList();
    let t: ReturnType<typeof setTimeout> | undefined;
    new MutationObserver(() => {
      clearTimeout(t);
      t = setTimeout(() => {
        for (const [id] of buttons) if (!document.querySelector(`[data-applypilot="${CSS_ESC(id)}"]`)) buttons.delete(id);
        void scanList();
      }, 300);
    }).observe(document.body, { childList: true, subtree: true });

    // reflect adds/removals made elsewhere (side panel, other tabs) when the user comes back
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      const ids = [...buttons.keys()];
      known = {};
      void refreshKnown(ids).then(() => {
        for (const [id, b] of buttons) b.set(known[id] ?? "idle");
        bar?.update(buttons.size);
      });
    });
  },
});

const CSS_ESC = (s: string) => s.replace(/"/g, '\\"');
