import type { ApiClient } from "./client";

/**
 * The only API surface screens see (AC9): exactly these four procedures, with inputs fixed to the
 * defaults of AC13 and AC15. The one write is the idempotent account provisioning.
 */
export interface AllowedApi {
  account: { bootstrap(): Promise<{ householdId: string }> };
  pantry: { list(): Promise<PantryList> };
  suggestions: { list(): Promise<SuggestionsResult> };
  shopping: { get(): Promise<ShoppingResult> };
}

export type PantryList = Awaited<ReturnType<ApiClient["pantry"]["list"]["query"]>>;
export type SuggestionsResult = Awaited<ReturnType<ApiClient["suggestions"]["list"]["query"]>>;
export type ShoppingResult = Awaited<ReturnType<ApiClient["shopping"]["get"]["query"]>>;

export function createAllowedApi(client: ApiClient): AllowedApi {
  return {
    account: { bootstrap: () => client.account.bootstrap.mutate() },
    pantry: { list: () => client.pantry.list.query({}) },
    suggestions: { list: () => client.suggestions.list.query({}) },
    shopping: { get: () => client.shopping.get.query() },
  };
}
