import { ArrowUpRight, Images, LayoutDashboard, Package, Settings, Users } from "lucide-react";
import { hasMinRole, type Role } from "@/modules/auth/permissions";

export const workspaceLabel = "Workspace";

export const appPurpose =
  "Find the right page for your task. Press Ctrl+K or Command+K to jump to a page or product.";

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
    purpose: "Check how many products are saved and which ones are ready for photo search.",
    example: "Review recently added items after a delivery.",
  },
  {
    label: "Products",
    href: "/products",
    icon: Package,
    minRole: "STAFF",
    purpose:
      "Find or add a product by name, brand, or code. Workspace admins can edit and remove products.",
    example: "Open a product to check its pack size, description, and reference photos.",
  },
  {
    label: "Photos",
    href: "/repository",
    icon: Images,
    minRole: "STAFF",
    purpose:
      "Save store shelf photos to scan, manage reference product photos, search by photo, or review recent search history.",
    example: "Upload a shelf photo, run a scan, or review saved match corrections.",
    keywords: "photo search shelf photos product photos reference photos lookup scan history",
  },
  {
    label: "Staff",
    href: "/users",
    icon: Users,
    minRole: "ADMIN",
    purpose: "Create staff accounts, assign access, and reset staff passwords.",
    example: "Give a teammate access so they can add products and upload shelf photos.",
  },
];

export const accountPages = [
  {
    label: "Browse Public Catalog",
    href: "/search",
    icon: ArrowUpRight,
    purpose: "Preview the public catalog by name, brand, or product code.",
    example: "See what signed-out visitors and browsing accounts see on the public catalog.",
  },
  {
    label: "Profile",
    href: "/profile",
    icon: Settings,
    purpose: "View and update the name and email address on your account.",
    example: "Update your email before your next sign-in.",
  },
];

export function visibleStorePages(role: string) {
  return storePages.filter((page) => hasMinRole(role, page.minRole));
}
