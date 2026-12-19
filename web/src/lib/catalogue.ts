import type { loadSnapshot } from './snapshot';

type Snapshot = ReturnType<typeof loadSnapshot>;

export function listTargets(products: Snapshot['products']) {
  return products.flatMap(view => view.channels.flatMap(channel =>
    channel.latest.map(entry => ({ product: view.product, channel: channel.id, entry }))));
}

export function catalogue(products: Snapshot['products']) {
  return listTargets(products).map(({ product, channel, entry }) => ({
    id: product.id,
    name: product.name,
    aliases: product.aliases ?? [],
    vendor: product.vendor.name,
    categories: product.categories ?? [],
    platform: entry.platform,
    channel,
  }));
}

export type SearchRow = ReturnType<typeof catalogue>[number];

export function matches(row: SearchRow, filters: FormData) {
  const term = String(filters.get('q') ?? '').trim().toLowerCase();
  const words = [row.name, row.id, ...row.aliases, row.vendor, ...row.categories, row.platform, row.channel];
  const category = filters.get('category');
  return words.some(word => word.toLowerCase().includes(term)) &&
    (!category || row.categories.includes(String(category))) &&
    (['vendor', 'platform', 'channel'] as const).every(key => !filters.get(key) || filters.get(key) === row[key]);
}
