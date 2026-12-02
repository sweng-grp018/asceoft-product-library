"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { api, type Match } from "@/lib/api";
import { auth } from "@/modules/auth/server/session";
import { can, type Permission } from "@/modules/auth/permissions";
import { actionError, type ActionResult } from "@/lib/action-result";

async function requireShelfPermission(permission: Permission, message: string) {
  const user = (await auth())?.user;
  if (!can(user?.role, permission)) throw new Error(message);
}

export async function correctMatch(
  searchId: string,
  matchId: string,
  data: FormData,
): Promise<ActionResult & { match?: Match }> {
  try {
    await requireShelfPermission("matches:correct", "Only workspace admins can correct matches");
    const input = String(data.get("productId") ?? "");
    const productId = input ? z.uuid().parse(input) : null;
    const response = await api<{ match: Match }>(
      `/repository/searches/${z.uuid().parse(searchId)}/matches/${z.uuid().parse(matchId)}`,
      { method: "PATCH", data: { productId } },
    );
    revalidatePath("/repository");
    return { message: "Product choice saved.", match: response.match };
  } catch (error) {
    return actionError(error);
  }
}

type ShelfSearchState = ActionResult & {
  searchId?: string;
  imageId?: string;
  imageUrl?: string | null;
  width?: number;
  height?: number;
  matches?: Match[];
};

export async function analyzeSelectedShelf(
  _previous: ShelfSearchState,
  data: FormData,
): Promise<ShelfSearchState> {
  try {
    await requireShelfPermission("repository:analyze", "Staff access required");
    const imageId = z.uuid().parse(data.get("imageId"));
    const response = await api<{
      searchId: string;
      imageUrl?: string | null;
      width?: number;
      height?: number;
      matches: Match[];
    }>(`/repository/${imageId}/analyze`, {
      method: "POST",
      timeout: 125000,
    });
    revalidatePath("/repository");
    return { imageId, ...response };
  } catch (error) {
    return actionError(error);
  }
}
