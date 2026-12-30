/** Web addresses of names, such as alice.example.com, on a site that has a domain for them. */

const domain = () => import.meta.env.VITE_NAME_DOMAIN || null;

/** What stands before the domain for names, or null on the site itself. */
export function labelAt(host: string): string | null {
  const ending = `.${domain()}`;
  return domain() && host.endsWith(ending) ? host.slice(0, -ending.length) : null;
}

/** Where everybody can see a name. */
export const addressOf = (name: string) =>
  domain() ? `${location.protocol}//${name}.${domain()}` : `${location.origin}/${name}`;

/** The site itself, seen from the address of a name. */
export const siteUrl = (path = "") => `${location.protocol}//${domain()}${path}`;

/** An address as people read it. */
export const hostText = (url: string) => url.replace(/^https?:\/\//, "");
