import { AppNav } from "@/components/app-nav";
import { ShoppingListScreen } from "@/components/shopping-list-screen";
import { requireSession } from "@/lib/auth/require-session";

export const dynamic = "force-dynamic";

export default async function ShoppingPage() {
  await requireSession();
  return (
    <>
      <AppNav current="shopping" />
      <h1>Shopping list</h1>
      <ShoppingListScreen />
    </>
  );
}
