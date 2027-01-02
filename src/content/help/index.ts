import { gettingStarted } from "./getting-started";
import { administration } from "./administration";
import { catalogs } from "./catalogs";
import { products } from "./products";
import { compositions } from "./compositions";
import { inventory } from "./inventory";

export const articles = { ...gettingStarted, ...administration, ...catalogs, ...products, ...compositions, ...inventory };
export type Topic = keyof typeof articles;
export type Hint = { [K in Topic]: readonly [K, keyof typeof articles[K]["sections"]] }[Topic];

export function isTopic(key: string): key is Topic {
  return Object.hasOwn(articles, key);
}

export function explanation([topic, field]: Hint) {
  const sections: Record<string, string> = articles[topic].sections;
  return sections[field];
}

const normalize = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const topics = Object.keys(articles).filter(isTopic);
const index = topics.map(topic => {
  const a = articles[topic];
  return { topic, title: normalize(a.title), keywords: normalize(a.keywords),
    body: normalize([a.group, a.summary, ...Object.entries(a.sections).flat()].join(" ")) };
});

export function searchHelp(query: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return index.flatMap(({ topic, title, keywords, body }) => {
    let score = 0;
    for (const word of words) {
      if (title.includes(word)) score += 4;
      else if (keywords.includes(word)) score += 2;
      else if (body.includes(word)) score++;
      else return [];
    }
    return [{ topic, score }];
  }).sort((a, b) => b.score - a.score).map(item => item.topic);
}
