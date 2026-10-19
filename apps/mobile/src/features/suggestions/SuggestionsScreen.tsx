import { useSessionContext, useSessionState } from "../../navigation/session-context";
import { Body, List, Message, Row } from "../../ui/components";
import { ResourceView } from "../ResourceView";
import { useResource } from "../use-resource";
import { SUGGESTIONS_LOADING, suggestionsViewModel } from "./view-model";

export function SuggestionsScreen() {
  const { api } = useSessionContext();
  const session = useSessionState();
  const savedOnly = session.tag !== "ready";
  const { controller } = useSessionContext();
  const { state, reload } = useResource(
    () => api.suggestions.list(),
    SUGGESTIONS_LOADING,
    (r) =>
      `Suggestions loaded, ${r.suggestions.length} ${r.suggestions.length === 1 ? "recipe" : "recipes"}.`,
    // Never cached (T013-S3): at offline launch it makes no call and shows its No connection state.
    { enabled: !savedOnly },
  );
  return (
    <ResourceView
      title="Suggestions"
      loadingText={SUGGESTIONS_LOADING}
      state={state}
      onReload={reload}
      savedOnly={savedOnly}
      onReconnect={() => controller.dispatch({ type: "RETRY_LAUNCH" })}
    >
      {(result) => {
        const vm = suggestionsViewModel(result);
        return (
          <>
            <Body muted>{vm.intro}</Body>
            <Body muted>{vm.equipmentNote}</Body>
            {vm.emptyPantryBanner ? <Message kind="notice">{vm.emptyPantryBanner}</Message> : null}
            {vm.exclusion ? (
              <>
                <Message kind="notice">{vm.exclusion.note}</Message>
                <Body>{vm.exclusion.hiddenLine}</Body>
              </>
            ) : null}
            {vm.equipmentHiddenLine ? <Body>{vm.equipmentHiddenLine}</Body> : null}
            {vm.empty ? <Message kind="status">{vm.empty}</Message> : null}
            {vm.rows.length > 0 ? (
              <List label={`Recipes, ${vm.rows.length}`}>
                {vm.rows.map((r) => (
                  <Row key={r.id} label={r.label} lines={r.lines} />
                ))}
              </List>
            ) : null}
          </>
        );
      }}
    </ResourceView>
  );
}
