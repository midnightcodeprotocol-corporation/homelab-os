/** Resolve the catalog's named icons through the local backend cache.
 *
 * Service records historically store names such as `mdi-notebook` or
 * `proxmox`, not browser-ready URLs. Keeping the resolver local avoids
 * leaking every icon request to a third-party CDN and preserves the existing
 * catalog values.
 */
export function resolveCatalogIcon(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^(https?:\/\/|\/)/i.test(trimmed)) return trimmed;
  if (!/^[A-Za-z0-9._#-]{1,80}$/.test(trimmed)) return null;
  return `/api/v1/dashboard/icons/${encodeURIComponent(trimmed)}`;
}
