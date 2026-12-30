import plusJakartaLatinUrl from "@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2?url";
import ibmPlexSans400Url from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2?url";
import ibmPlexSans500Url from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-500-normal.woff2?url";
import ibmPlexSans600Url from "@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff2?url";
import ibmPlexMono400Url from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2?url";
import ibmPlexMono500Url from "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2?url";
import { HydrationScript } from "@solidjs/web";
import type { JSX } from "@solidjs/web";

const THEME_BOOT_SCRIPT = `(function(){try{var k=localStorage.getItem('mswiki-theme');var d=k==='dark'||(!k&&window.matchMedia('(prefers-color-scheme:dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

export default function Document(props: { children: JSX.Element }) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="preload" as="font" type="font/woff2" href={plusJakartaLatinUrl} crossorigin="" />
        <link rel="preload" as="font" type="font/woff2" href={ibmPlexSans400Url} crossorigin="" />
        <link rel="preload" as="font" type="font/woff2" href={ibmPlexSans500Url} crossorigin="" />
        <link rel="preload" as="font" type="font/woff2" href={ibmPlexSans600Url} crossorigin="" />
        <link rel="preload" as="font" type="font/woff2" href={ibmPlexMono400Url} crossorigin="" />
        <link rel="preload" as="font" type="font/woff2" href={ibmPlexMono500Url} crossorigin="" />
        <meta
          name="description"
          content="Unofficial Microsoft ecosystem knowledge graph wiki — multi-slice hierarchy projections, focus-relative ego-graph navigation, build-scoped claim provenance, and federated interwiki linking."
        />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="alternate" type="application/atom+xml" title="MSWiki UUID Map & Core Model Changes (Atom)" href="/feeds/uuid-map.atom" />
        <link rel="alternate" type="application/rss+xml" title="MSWiki Recent Changes & Core Model Feed (RSS)" href="/feeds/changes.rss" />
        <script>{THEME_BOOT_SCRIPT}</script>
        <HydrationScript />
      </head>
      <body>
        <div id="app">{props.children}</div>
      </body>
    </html>
  );
}
