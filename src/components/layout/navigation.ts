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
      "Use Shelf photos to upload or review photos and Product photos to find reference photos.",
    example: "Open Photo search to find products in a saved photo when analysis is available.",
    keywords: "photo search shelf photos product photos",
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
    label: "Browse products",
    href: "/search",
    icon: ArrowUpRight,
    purpose: "Search the public catalog by name, brand, or product code.",
    example: "Search for a product and sort the results by name or date added.",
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
