import { redirect } from "next/navigation";
import { getSessionState } from "@/lib/auth/server";
import { AppNav } from "@/components/app-nav";
import { EquipmentSection } from "@/components/equipment-section";
import { PreferencesScreen } from "@/components/preferences-screen";

export const dynamic = "force-dynamic";

export default async function PreferencesPage() {
  const session = await getSessionState();
  if (session.status === "signed-out") redirect("/sign-in?reason=signed-out");
  if (session.status === "expired") redirect("/sign-in?reason=expired");
  return (
    <>
      <AppNav current="preferences" />
      <h1>Preferences</h1>
      <PreferencesScreen />
      <EquipmentSection />
      <form action="/auth/sign-out" method="post">
        <button type="submit">Sign out</button>
      </form>
    </>
  );
}
