import { useSessionContext } from "../../navigation/session-context";
import { List, Message, Row } from "../../ui/components";
import { ResourceView } from "../ResourceView";
import { useResource } from "../use-resource";
import { SHOPPING_EMPTY, SHOPPING_LOADING, shoppingRows } from "./view-model";

export function ShoppingScreen() {
  const { api } = useSessionContext();
  const { state, reload } = useResource(
    () => api.shopping.get(),
    SHOPPING_LOADING,
    (r) => `Shopping list loaded, ${r.items.length} ${r.items.length === 1 ? "item" : "items"}.`,
  );
  return (
    <ResourceView
      title="Shopping list"
      loadingText={SHOPPING_LOADING}
      state={state}
      onReload={reload}
    >
      {(result) => {
        const rows = shoppingRows(result);
        return rows.length === 0 ? (
          <Message kind="status">{SHOPPING_EMPTY}</Message>
        ) : (
          <List label={`Shopping list, ${rows.length} ${rows.length === 1 ? "item" : "items"}`}>
            {rows.map((r) => (
              <Row key={r.id} label={r.label} lines={r.lines} />
            ))}
          </List>
        );
      }}
    </ResourceView>
  );
}
