import { useSessionContext } from "../../navigation/session-context";
import { List, Message, Row } from "../../ui/components";
import { ResourceView } from "../ResourceView";
import { useResource } from "../use-resource";
import { PANTRY_EMPTY, PANTRY_LOADING, pantryRows } from "./view-model";

export function PantryScreen() {
  const { api } = useSessionContext();
  const { state, reload } = useResource(
    () => api.pantry.list(),
    PANTRY_LOADING,
    (items) => `Pantry loaded, ${items.length} ${items.length === 1 ? "item" : "items"}.`,
  );
  return (
    <ResourceView title="Pantry" loadingText={PANTRY_LOADING} state={state} onReload={reload}>
      {(items) => {
        const rows = pantryRows(items);
        return rows.length === 0 ? (
          <Message kind="status">{PANTRY_EMPTY}</Message>
        ) : (
          <List label={`Pantry, ${rows.length} ${rows.length === 1 ? "item" : "items"}`}>
            {rows.map((r) => (
              <Row key={r.id} label={r.label} lines={r.lines} />
            ))}
          </List>
        );
      }}
    </ResourceView>
  );
}
