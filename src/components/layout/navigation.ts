import { ArrowUpRight, Images, LayoutDashboard, Package, Settings, Users } from "lucide-react";
import { hasMinRole, type Role } from "@/modules/auth/permissions";

export const workspaceLabel = "Workspace";

export const appPurpose =
  "Lensistry keeps product details and photos together, so your team can find the right item and pack size without searching through separate lists.";

export type StorePage = {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  minRole: Role;
  purpose: string;
  example: string;
  keywords?: string;
};

export const storePages: StorePage[] = [
  {
    label: "Overview",
    href: "/dashboard",
    icon: LayoutDashboard,
    minRole: "ADMIN",
    purpose: "See product totals and recently added items.",
    example: "I check how many groceries are saved before adding a new delivery.",
  },
  {
    label: "Products",
    href: "/products",
    icon: Package,
    minRole: "STAFF",
    purpose: "Find and add products. Store managers can also edit or remove them.",
    example:
      "I add Isla Pantry Banana Ketchup 320 g with its brand and product code so staff can find the right pack.",
  },
  {
    label: "Photos",
    href: "/repository",
    icon: Images,
    minRole: "STAFF",
    purpose: "Save shelf photos, prepare product photos, and search for products by photo.",
    example: "I save a shelf photo, then use Photo search to look for products on the shelf.",
    keywords: "photo search shelf photos product photos",
  },
  {
    label: "Staff",
    href: "/users",
    icon: Users,
    minRole: "ADMIN",
    purpose: "Let a store manager add staff accounts or reset staff passwords.",
    example:
      "I create an account for a colleague so they can save shelf photos with their own sign-in.",
  },
];

export const accountPages = [
  {
    label: "Browse products",
    href: "/search",
    icon: ArrowUpRight,
    purpose: "Browse and search the grocery list without signing in.",
    example: "I search jasmine rice to check the available pack sizes.",
  },
  {
    label: "Profile",
    href: "/profile",
    icon: Settings,
    purpose: "View and save your name and email address.",
    example: "I update my email address so I can use it the next time I sign in.",
  },
];

export function visibleStorePages(role: string) {
  return storePages.filter((page) => hasMinRole(role, page.minRole));
}
