import Link from "next/link";

export function AppNav({
  current,
}: {
  current: "pantry" | "recipes" | "cook" | "shopping" | "preferences";
}) {
  return (
    <nav aria-label="Main" className="row" style={{ marginBottom: "1rem" }}>
      <Link href="/pantry" aria-current={current === "pantry" ? "page" : undefined}>
        Pantry
      </Link>
      <Link href="/cook" aria-current={current === "cook" ? "page" : undefined}>
        Cook tonight
      </Link>
      <Link href="/recipes" aria-current={current === "recipes" ? "page" : undefined}>
        Recipes
      </Link>
      <Link href="/shopping" aria-current={current === "shopping" ? "page" : undefined}>
        Shopping
      </Link>
      <Link href="/preferences" aria-current={current === "preferences" ? "page" : undefined}>
        Preferences
      </Link>
    </nav>
  );
}
