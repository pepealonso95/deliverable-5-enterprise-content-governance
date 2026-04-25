import type { AdaptedContent } from "./types";

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function formatContentFile(
  adapted: AdaptedContent,
  meta: { date: string; type: string; brandScore: number }
): string {
  const tweetBlock = adapted.channels.twitter_thread.join("\n\n");

  return `# ${adapted.topic}

> Generated: ${meta.date} | Type: ${meta.type} | Brand score: ${meta.brandScore}/10

---

## Blog post

${adapted.channels.blog}

---

## Twitter thread

${tweetBlock}

---

## LinkedIn

${adapted.channels.linkedin}

---

## Newsletter blurb

${adapted.channels.developer_newsletter}
`;
}
