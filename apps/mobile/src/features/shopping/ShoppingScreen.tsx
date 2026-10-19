import { SAVED_SHOPPING_EMPTY } from "../../cache/policy";
import { useSessionContext } from "../../navigation/session-context";
import { List, Message, Row } from "../../ui/components";
import { ResourceView } from "../ResourceView";
import { useSavedResource } from "../use-saved-resource";
import { SHOPPING_EMPTY, SHOPPING_LOADING, shoppingRows } from "./view-model";

export function ShoppingScreen() {
  const { api } = useSessionContext();
  const r = useSavedResource(
    "shopping",
    () => api.shopping.get(),
    SHOPPING_LOADING,
    (res) =>
      `Shopping list loaded, ${res.items.length} ${res.items.length === 1 ? "item" : "items"}.`,
    shoppingRows,
  );
  return (
    <ResourceView
      title="Shopping list"
      loadingText={SHOPPING_LOADING}
      state={r.state}
      saved={r.saved}
      savedOnly={r.savedOnly}
      onReload={r.reload}
      onReconnect={r.reconnect}
    >
      {(result, isSaved) => {
        const rows = shoppingRows(result);
        return rows.length === 0 ? (
          <Message kind="status">{isSaved ? SAVED_SHOPPING_EMPTY : SHOPPING_EMPTY}</Message>
        ) : (
          <List label={`Shopping list, ${rows.length} ${rows.length === 1 ? "item" : "items"}`}>
            {rows.map((row) => (
              <Row key={row.id} label={row.label} lines={row.lines} />
            ))}
          </List>
        );
      }}
    </ResourceView>
  );
}
