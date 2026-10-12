import Link from "next/link";

export function AppNav({ current }: { current: "pantry" | "preferences" }) {
  return (
    <nav aria-label="Main" className="row" style={{ marginBottom: "1rem" }}>
      <Link href="/pantry" aria-current={current === "pantry" ? "page" : undefined}>
        Pantry
      </Link>
      <Link href="/preferences" aria-current={current === "preferences" ? "page" : undefined}>
        Preferences
      </Link>
    </nav>
  );
}
