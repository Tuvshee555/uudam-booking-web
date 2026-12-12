import { DEFAULT_PHONES, phonesFrom, type ContactPhones } from "@/lib/contact";
import { getSiteSettings } from "@/server/siteSettings";

/**
 * The phone numbers saved in admin Settings, or the defaults (lib/contact.ts phonesFrom). The
 * settings row is kept until a save expires it (server/siteSettings.ts), so a new number shows on
 * every page as soon as it is saved. A database hiccup never blanks the numbers.
 */
export async function getContactPhones(): Promise<ContactPhones> {
  try {
    return phonesFrom(await getSiteSettings());
  } catch {
    return DEFAULT_PHONES;
  }
}
