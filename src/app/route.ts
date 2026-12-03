import { redirect } from "next/navigation";
import { currentAccount } from "@/modules/auth/server/viewer";

export async function GET() {
  redirect((await currentAccount()) ? "/overview" : "/sign-in");
}
