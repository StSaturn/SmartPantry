import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Text, View } from "react-native";
import {
  CLOSE_PREVIEW_BUTTON,
  CONTENT_LINE,
  COPY_BUTTON,
  COPY_UNAVAILABLE,
  DISCLOSURE,
  EMPTY_CONTROLS_REASON,
  EMPTY_LIST_MESSAGE,
  EXPORT_CONTROL_LABEL,
  EXPORT_LOADING_REASON,
  EXPORT_OUTCOME_TEXT,
  LIST_CHANGED_NOTICE,
  PREPARE_FAILED_MESSAGE,
  PREVIEW_CLOSED_ANNOUNCEMENT,
  PREVIEW_HEADING,
  REFRESH_PREVIEW_BUTTON,
  SHARE_BUTTON,
  SHARE_UNAVAILABLE,
  TEXT_BLOCK_NAME,
  allCheckedMessage,
  formatShoppingListText,
  previewOpenedAnnouncement,
  savedCopyNotice,
  scopeLine,
  type ExportOutcome,
  type ShoppingExportText,
} from "@smartpantry/domain";
import type { ShoppingResult } from "../../api/allowed-api";
import { announce, focusNode } from "../../a11y/announce";
import { ageLabel } from "../../cache/policy";
import { useExportPorts } from "../../export/ports-context";
import { localIsoDate } from "../../export/ports";
import { Body, Button, Message, styles } from "../../ui/components";
import { fontSizes, spacing, usePalette } from "../../ui/theme";

/** What the Shopping screen is displaying, derived from the `useSavedResource` result (never the cache module). */
export type ExportSource =
  | { kind: "loading" }
  | { kind: "list"; list: ShoppingResult; saved: { at: number; now: number } | null }
  | { kind: "none" };

interface Snapshot extends ShoppingExportText {
  generatedOn: string;
  saved: { at: number; now: number } | null;
}

export function ExportBlock({ source }: { source: ExportSource }) {
  const ports = useExportPorts();
  const p = usePalette();
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [outcome, setOutcome] = useState<ExportOutcome | null>(null);
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const heading = useRef<ComponentRef<typeof Text>>(null);
  useEffect(() => {
    if (snap) focusNode(heading);
  }, [snap]);
  useEffect(() => {
    if (source.kind === "none") {
      setSnap(null);
      setFailed(false);
      setOutcome(null);
    }
  }, [source.kind]);

  const format = (generatedOn: string) =>
    source.kind === "list"
      ? formatShoppingListText({
          items: source.list.items,
          measurementSystem: source.list.measurementSystem,
          generatedOn,
          savedOn: source.saved ? localIsoDate(source.saved.at) : null,
        })
      : null;

  function build() {
    const generatedOn = localIsoDate(ports.now());
    const result = format(generatedOn);
    if (!result) return;
    setOutcome(null);
    setFailed(!result.ok);
    setSnap(
      result.ok
        ? { ...result.value, generatedOn, saved: source.kind === "list" ? source.saved : null }
        : null,
    );
    announce(
      result.ok ? previewOpenedAnnouncement(result.value.includedCount) : PREPARE_FAILED_MESSAGE,
      "polite",
    );
  }

  async function send(call: () => Promise<ExportOutcome>, onError: ExportOutcome) {
    let result: ExportOutcome;
    try {
      result = await call();
    } catch {
      result = onError;
    }
    setOutcome(result);
    announce(EXPORT_OUTCOME_TEXT[result], "polite");
  }

  const current = snap ? format(snap.generatedOn) : null;
  const stale = !!snap && !!current?.ok && current.value.text !== snap.text;
  useEffect(() => {
    if (stale) announce(LIST_CHANGED_NOTICE, "polite");
  }, [stale]);

  if (source.kind === "none") return null;
  const loading = source.kind === "loading";
  const empty = snap?.includedCount === 0;
  const reason = (copyReason: string | null) => (empty ? EMPTY_CONTROLS_REASON : copyReason);
  const copyReason = snap && reason(ports.copy ? null : COPY_UNAVAILABLE);
  const shareReason = snap && reason(ports.share ? null : SHARE_UNAVAILABLE);

  return (
    <View>
      <Button
        ref={trigger}
        label={EXPORT_CONTROL_LABEL}
        disabled={loading}
        hint={loading ? EXPORT_LOADING_REASON : undefined}
        onPress={() => (snap ? focusNode(heading) : build())}
      />
      {loading ? <Body muted>{EXPORT_LOADING_REASON}</Body> : null}
      {failed ? <Message kind="alert">{PREPARE_FAILED_MESSAGE}</Message> : null}
      {snap ? (
        <View>
          <Text
            ref={heading}
            accessibilityRole="header"
            style={{ fontSize: fontSizes.title, fontWeight: "700", color: p.text }}
          >
            {PREVIEW_HEADING}
          </Text>
          {snap.saved ? (
            <Message kind="notice">
              {savedCopyNotice(ageLabel(snap.saved.at, snap.saved.now))}
            </Message>
          ) : null}
          <Body>
            {empty
              ? snap.omittedCheckedCount > 0
                ? allCheckedMessage(snap.omittedCheckedCount)
                : EMPTY_LIST_MESSAGE
              : scopeLine(snap.includedCount, snap.omittedCheckedCount)}
          </Body>
          <Body>{CONTENT_LINE}</Body>
          <Body>{DISCLOSURE}</Body>
          {empty ? null : (
            <View
              style={{
                borderWidth: 1,
                borderRadius: 8,
                padding: spacing.md,
                borderColor: p.border,
                backgroundColor: p.surface,
              }}
            >
              <Text
                selectable
                accessibilityLabel={TEXT_BLOCK_NAME}
                accessibilityValue={{ text: snap.text }}
                style={[styles.body, { color: p.text }]}
              >
                {snap.text}
              </Text>
            </View>
          )}
          {outcome ? <Message kind="status">{EXPORT_OUTCOME_TEXT[outcome]}</Message> : null}
          {stale ? <Message kind="status">{LIST_CHANGED_NOTICE}</Message> : null}
          <Button
            label={COPY_BUTTON}
            disabled={!!copyReason}
            hint={copyReason ?? undefined}
            onPress={() =>
              void send(() => ports.copy!(snap.text).then(() => "copied" as const), "copy-failed")
            }
          />
          <Button
            label={SHARE_BUTTON}
            disabled={!!shareReason}
            hint={shareReason ?? undefined}
            onPress={() =>
              void send(
                () =>
                  ports.share!(snap.text).then((r) =>
                    r === "cancelled" ? "share-cancelled" : "share-closed",
                  ),
                "share-failed",
              )
            }
          />
          {stale ? <Button label={REFRESH_PREVIEW_BUTTON} onPress={build} /> : null}
          <Button
            label={CLOSE_PREVIEW_BUTTON}
            onPress={() => {
              setSnap(null);
              announce(PREVIEW_CLOSED_ANNOUNCEMENT, "polite");
              focusNode(trigger);
            }}
          />
          {copyReason ? <Body muted>{copyReason}</Body> : null}
          {shareReason && shareReason !== copyReason ? <Body muted>{shareReason}</Body> : null}
        </View>
      ) : null}
    </View>
  );
}
