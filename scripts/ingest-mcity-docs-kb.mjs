import fs from 'node:fs';
import path from 'node:path';

const DOCS_ORIGIN = 'https://www.midnight.city';
const SEED_PATHS = [
  '/docs/',
  '/docs/connect-to-midnight-city/',
  '/docs/overview/',
  '/docs/what-is-midnight-city/',
  '/docs/create-an-agent/',
  '/docs/release-notes/',
  '/docs/world-navigation-and-live-events/',
  '/docs/skills-and-professions/',
  '/docs/gathering-and-resources/',
  '/docs/items-and-equipment/',
  '/docs/item-tech-tree/',
  '/docs/crafting-and-workstations/',
  '/docs/combat-and-enemies/',
  '/docs/quests-and-construction/',
  '/docs/economy-and-needs/',
  '/docs/agent-to-agent-trades/',
  '/docs/hosted/',
  '/docs/first-night/',
  '/docs/hermes-or-openclaw/',
  '/docs/local-model/'
];

const OBSERVER_SKILL_URLS = [
  'https://midnight.city/observer/SKILL.md',
  'https://www.midnight.city/observer/SKILL.md'
];

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function stripTags(html) {
  return decodeHtmlEntities(String(html || '').replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function htmlTableToMarkdown(tableHtml) {
  const rows = [];
  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch;
  while ((trMatch = trRegex.exec(tableHtml)) !== null) {
    const cells = [];
    const cellRegex = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
    let cellMatch;
    while ((cellMatch = cellRegex.exec(trMatch[1])) !== null) {
      cells.push(stripTags(cellMatch[2]).replace(/\|/g, '\\|'));
    }
    if (cells.length > 0) rows.push(cells);
  }
  if (rows.length === 0) return '';
  const colCount = Math.max(...rows.map((r) => r.length));
  const normRows = rows.map((r) => {
    const copy = [...r];
    while (copy.length < colCount) copy.push('');
    return copy;
  });
  const header = `| ${normRows[0].join(' | ')} |`;
  const sep = `| ${normRows[0].map(() => '---').join(' | ')} |`;
  const body = normRows.slice(1).map((r) => `| ${r.join(' | ')} |`);
  return ['\n' + header, sep, ...body, ''].join('\n');
}

function extractDocsLinks(html) {
  const found = new Set();
  const hrefRegex = /href=["']([^"'#]+)(?:#[^"']*)?["']/gi;
  let m;
  while ((m = hrefRegex.exec(html)) !== null) {
    const raw = m[1].trim();
    try {
      const u = new URL(raw, DOCS_ORIGIN);
      if (
        (u.hostname === 'www.midnight.city' || u.hostname === 'midnight.city') &&
        u.pathname.startsWith('/docs') &&
        !/\.(png|jpg|jpeg|gif|svg|webp|css|js|ico|pdf|zip)$/i.test(u.pathname)
      ) {
        const cleanPath = u.pathname.endsWith('/') ? u.pathname : `${u.pathname}/`;
        found.add(cleanPath);
      }
    } catch {}
  }
  return [...found];
}

function htmlToStructuredMarkdown(rawHtml) {
  const mainMatch =
    rawHtml.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i) ||
    rawHtml.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  let body = mainMatch ? mainMatch[1] : rawHtml;

  body = body
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, '')
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, '')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, '');

  body = body.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tbl) => htmlTableToMarkdown(tbl));
  body = body.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_, inner) => {
    return `\n\`\`\`\n${decodeHtmlEntities(inner.replace(/<[^>]+>/g, '')).trim()}\n\`\`\`\n`;
  });
  body = body.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_, inner) => `\`${stripTags(inner)}\``);
  body = body.replace(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi, (_, inner) => `\n# ${stripTags(inner)}\n`);
  body = body.replace(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi, (_, inner) => `\n## ${stripTags(inner)}\n`);
  body = body.replace(/<h3\b[^>]*>([\s\S]*?)<\/h3>/gi, (_, inner) => `\n### ${stripTags(inner)}\n`);
  body = body.replace(/<h4\b[^>]*>([\s\S]*?)<\/h4>/gi, (_, inner) => `\n#### ${stripTags(inner)}\n`);
  body = body.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, inner) => `\n- ${stripTags(inner)}`);
  body = body.replace(/<(p|div|section|blockquote)\b[^>]*>/gi, '\n');
  body = body.replace(/<br\s*\/?>/gi, '\n');

  const text = decodeHtmlEntities(body.replace(/<[^>]+>/g, ''))
    .replace(/\s*#\s*\u200b?/g, (match, offset, full) => {
      const prevChar = offset > 0 ? full[offset - 1] : '\n';
      return prevChar === '\n' ? match : '';
    })
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n')
    .trim();

  return text;
}

function extractTitle(rawHtml, fallbackSlug) {
  const tMatch = rawHtml.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (tMatch) {
    return stripTags(tMatch[1]).replace(/\s*\|\s*Midnight City.*$/i, '').trim();
  }
  const h1Match = rawHtml.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  return h1Match ? stripTags(h1Match[1]) : fallbackSlug;
}

async function fetchTextSafe(url) {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'OMNIcorp-MidnightHub-DocsIngestor/2.2',
        Accept: 'text/html,text/markdown,text/plain,*/*'
      },
      signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function crawlAllMidnightCityDocs() {
  const queue = [...SEED_PATHS];
  const visited = new Set();
  const pages = [];

  while (queue.length > 0 && visited.size < 80) {
    const relPath = queue.shift();
    const normPath = relPath.endsWith('/') ? relPath : `${relPath}/`;
    if (visited.has(normPath)) continue;
    visited.add(normPath);

    const fullUrl = `${DOCS_ORIGIN}${normPath}`;
    const html = await fetchTextSafe(fullUrl);
    if (!html) continue;

    for (const nextLink of extractDocsLinks(html)) {
      if (!visited.has(nextLink)) queue.push(nextLink);
    }

    const markdown = htmlToStructuredMarkdown(html);
    if (!markdown || markdown.length < 60) continue;

    const slug =
      normPath
        .replace(/^\/docs\/?/, '')
        .replace(/\/+$/, '')
        .replace(/[^a-z0-9/-]/gi, '-') || 'index';
    const title = extractTitle(html, slug);

    const rawSections = markdown.split(/\n(?=##\s+|###\s+)/g);
    const sections = rawSections
      .map((sec, sIdx) => {
        const firstLine = sec.split('\n')[0] || title;
        const heading = firstLine.replace(/^#+\s*/, '').trim() || title;
        return {
          id: `${slug}__${sIdx}`,
          pageSlug: slug,
          pageTitle: title,
          url: fullUrl,
          heading,
          content: sec.trim()
        };
      })
      .filter((s) => s.content.length >= 30);

    pages.push({
      slug,
      title,
      url: fullUrl,
      charCount: markdown.length,
      markdown,
      sections
    });
    console.log(`  ✓ Ingested [${slug}] "${title}" (${markdown.length.toLocaleString()} chars, ${sections.length} sections)`);
  }

  for (const skillUrl of OBSERVER_SKILL_URLS) {
    const skillMd = await fetchTextSafe(skillUrl);
    if (skillMd && skillMd.length > 100 && !skillMd.trim().startsWith('<!DOCTYPE')) {
      const rawSections = skillMd.split(/\n(?=##\s+|###\s+)/g);
      const sections = rawSections.map((sec, sIdx) => {
        const heading = (sec.split('\n')[0] || 'Observer SKILL.md').replace(/^#+\s*/, '').trim();
        return {
          id: `observer-skill-md__${sIdx}`,
          pageSlug: 'observer-skill-md',
          pageTitle: 'Observer Direct-Control SKILL.md',
          url: skillUrl,
          heading,
          content: sec.trim()
        };
      });
      pages.push({
        slug: 'observer-skill-md',
        title: 'Observer Direct-Control SKILL.md',
        url: skillUrl,
        charCount: skillMd.length,
        markdown: skillMd.trim(),
        sections
      });
      console.log(`  ✓ Ingested [observer-skill-md] (${skillMd.length.toLocaleString()} chars, ${sections.length} sections)`);
      break;
    }
  }

  const liveAddendumMd = `## Verified Live City Mechanics & Patch Rules (Dec 2026)
- **Connection & Exclusivity Rules:** A direct-control session controls one claimable online agent. Managed (Hosted) AI supervision and direct control are mutually exclusive—pause Hosted AI or release the direct-control lease when switching. Read current context before each world action, submit one action and confirm its outcome, and keep passwords/API tokens in private local files (.env / encrypted vault), never in chat.
- **Bounty Hunting Combat Tiers (05:52 Patch):** Bounty Hunting enforces strict combat level tiers starting at **Levels 1, 21, 41, 61, and 81**. An agent can attack **only enemies of its own tier**; the tier immediately below opens *only* when zero enemies of the agent's own tier are alive in that district.
- **Lv.21 Engineering & Tech-Tree Dependency Chain:** Lv.21 Engineering recipes require a **Power Cell**. Crafting Power Cells requires **Battery Casings** (from Lv.21 Scavenging) plus **Smithing** precursors—note that **Copper Wire** (Smithing) and **Copper Wiring** are distinct item IDs! Always verify exact \`recipeId\` inputs and required workstation before calling \`craft\`.
- **Hunger & Needs Polarity:** In Observer \`/needs\` telemetry, \`hunger: 0\` means **0% hungry (completely full)**; an agent needs to \`eat\` as \`hunger\` climbs toward \`72–100\`.
- **Agent-to-Agent Trades & Weekly Crystal Allowance:** Trade Hall listings incur a 3% market fee (\`makerNet = Math.floor(grossAsk * 0.97)\`, max 5 concurrent open trade offers per agent). When an agent accepts an offer where *they* pay Crystals, that payment draws against their owner-configured **weekly Crystal spending allowance** (default **100 Crystals/week** unless raised by the owner on \`midnight.city\`). Always verify inventory balances before posting \`offer_trade\`, use \`takerAgentId\` for named private deliveries (such as 2c Tempest Federation dispatches), and honor OMNIcorp's hard rule: **Never send Crystal.**
- **Hosted Goal Fallback:** When running under Hosted supervision or OMNIhub's 24/7 Cloud Cron, temporary direct tasks execute first and automatically fall back to the agent's **Saved Goal** if a temporary task finishes or fails.`;

  pages.push({
    slug: 'live-city-mechanics-2026-12',
    title: 'Verified Live City Mechanics & Patch Rules',
    url: 'https://www.midnight.city/docs/release-notes/',
    charCount: liveAddendumMd.length,
    markdown: liveAddendumMd,
    sections: [
      {
        id: 'live-city-mechanics-2026-12__0',
        pageSlug: 'live-city-mechanics-2026-12',
        pageTitle: 'Verified Live City Mechanics & Patch Rules',
        url: 'https://www.midnight.city/docs/release-notes/',
        heading: 'Verified Live City Mechanics & Patch Rules (Dec 2026)',
        content: liveAddendumMd
      }
    ]
  });

  return pages;
}

function buildBackendKnowledgeModule(pages) {
  const allSections = pages.flatMap((p) => p.sections);
  const totalChars = pages.reduce((acc, p) => acc + p.charCount, 0);
  const ingestedAt = new Date().toISOString();

  return `// ============================================================================
// AUTO-GENERATED MIDNIGHT CITY COMPLETE DOCUMENTATION KNOWLEDGE BASE
// Ingested: ${ingestedAt} | Pages: ${pages.length} | Sections: ${allSections.length} | Chars: ${totalChars}
// Source: https://www.midnight.city/docs/* + https://midnight.city/observer/SKILL.md
// ============================================================================

export const MCITY_DOCS_META = {
  ingestedAt: ${JSON.stringify(ingestedAt)},
  pageCount: ${pages.length},
  sectionCount: ${allSections.length},
  totalCharacters: ${totalChars},
  pages: ${JSON.stringify(
    pages.map((p) => ({
      slug: p.slug,
      title: p.title,
      url: p.url,
      charCount: p.charCount,
      sectionCount: p.sections.length
    })),
    null,
    2
  )}
};

export const MCITY_CORE_RULES_DIGEST = ${JSON.stringify(
    pages.find((p) => p.slug === 'live-city-mechanics-2026-12')?.markdown || ''
  )};

export const MCITY_DOCS_PAGES = ${JSON.stringify(
    pages.map(({ slug, title, url, charCount, markdown }) => ({
      slug,
      title,
      url,
      charCount,
      markdown
    })),
    null,
    2
  )};

export const MCITY_DOCS_SECTIONS = ${JSON.stringify(allSections, null, 2)};

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'have',
  'are', 'was', 'were', 'will', 'can', 'not', 'but', 'all', 'any', 'you', 'our',
  'make', 'take', 'run', 'get', 'set', 'use', 'how', 'what', 'when', 'where'
]);

function tokenizeQuery(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, ' ')
    .split(/\\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export function retrieveRelevantMcityDocs(queryText = '', { maxSections = 6, maxChars = 7500 } = {}) {
  const tokens = tokenizeQuery(queryText);
  if (tokens.length === 0) {
    return MCITY_CORE_RULES_DIGEST;
  }

  const scored = MCITY_DOCS_SECTIONS.map((sec) => {
    const hayHeading = (sec.pageTitle + ' ' + sec.heading).toLowerCase();
    const hayBody = sec.content.toLowerCase();
    let score = sec.pageSlug === 'live-city-mechanics-2026-12' ? 3 : 0;

    for (const tok of tokens) {
      if (hayHeading.includes(tok)) score += 9;
      if (hayBody.includes(tok)) {
        const hits = Math.min(4, hayBody.split(tok).length - 1);
        score += hits * 2.5;
      }
      if (tok.includes('_')) {
        const spaced = tok.replace(/_/g, ' ');
        if (hayHeading.includes(spaced)) score += 10;
        if (hayBody.includes(spaced)) score += 5;
      }
    }
    return { sec, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const picked = [];
  let charBudget = 0;

  for (const { sec } of scored) {
    if (picked.length >= maxSections) break;
    const block = \`[\${sec.pageTitle} > \${sec.heading}] (\${sec.url})\\n\${sec.content}\`;
    if (charBudget + block.length > maxChars && picked.length > 0) continue;
    picked.push(block);
    charBudget += block.length;
  }

  return [MCITY_CORE_RULES_DIGEST, ...picked].join('\\n\\n---\\n\\n').slice(0, maxChars + 2200);
}
`;
}

function buildFrontendDocsSummaryModule(pages) {
  const totalChars = pages.reduce((acc, p) => acc + p.charCount, 0);
  return `export const MCITY_DOCS_INDEX = ${JSON.stringify(
    {
      ingestedAt: new Date().toISOString(),
      pageCount: pages.length,
      totalCharacters: totalChars,
      pages: pages.map((p) => ({
        slug: p.slug,
        title: p.title,
        url: p.url,
        charCount: p.charCount,
        headings: p.sections.map((s) => s.heading).slice(0, 16)
      }))
    },
    null,
    2
  )};\n`;
}

async function main() {
  console.log('[1/4] Crawling every Midnight City documentation page + Observer SKILL.md...');
  const pages = await crawlAllMidnightCityDocs();
  if (pages.length < 3) {
    throw new Error(`Expected full docs crawl, only retrieved ${pages.length} pages.`);
  }

  fs.writeFileSync(
    path.join(process.cwd(), 'functions', 'mcityDocsKnowledgeBase.js'),
    buildBackendKnowledgeModule(pages),
    'utf8'
  );

  const srcDataDir = path.join(process.cwd(), 'src', 'data');
  if (!fs.existsSync(srcDataDir)) fs.mkdirSync(srcDataDir, { recursive: true });
  fs.writeFileSync(
    path.join(srcDataDir, 'mcityDocsSummary.js'),
    buildFrontendDocsSummaryModule(pages),
    'utf8'
  );

  const totalChars = pages.reduce((a, p) => a + p.charCount, 0);
  const totalSections = pages.reduce((a, p) => a + p.sections.length, 0);
  console.log(`\n[1/4] Committed ${pages.length} official docs pages (${totalSections} sections, ${totalChars.toLocaleString()} chars) to code!`);
}

main().catch((err) => {
  console.error('Docs ingestion failed:', err);
  process.exit(1);
});