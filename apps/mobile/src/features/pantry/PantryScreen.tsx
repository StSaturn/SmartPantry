import { SAVED_PANTRY_EMPTY } from "../../cache/policy";
import { useSessionContext } from "../../navigation/session-context";
import { List, Message, Row } from "../../ui/components";
import { ResourceView } from "../ResourceView";
import { useSavedResource } from "../use-saved-resource";
import { PANTRY_EMPTY, PANTRY_LOADING, pantryRows } from "./view-model";

export function PantryScreen() {
  const { api } = useSessionContext();
  const r = useSavedResource(
    "pantry",
    () => api.pantry.list(),
    PANTRY_LOADING,
    (items) => `Pantry loaded, ${items.length} ${items.length === 1 ? "item" : "items"}.`,
    pantryRows,
  );
  return (
    <ResourceView
      title="Pantry"
      loadingText={PANTRY_LOADING}
      state={r.state}
      saved={r.saved}
      savedOnly={r.savedOnly}
      onReload={r.reload}
      onReconnect={r.reconnect}
    >
      {(items, isSaved) => {
        const rows = pantryRows(items);
        return rows.length === 0 ? (
          <Message kind="status">{isSaved ? SAVED_PANTRY_EMPTY : PANTRY_EMPTY}</Message>
        ) : (
          <List label={`Pantry, ${rows.length} ${rows.length === 1 ? "item" : "items"}`}>
            {rows.map((row) => (
              <Row key={row.id} label={row.label} lines={row.lines} />
            ))}
          </List>
        );
      }}
    </ResourceView>
  );
}
