import { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  DEFAULT_SYSTEM_PROMPT,
  GekkoHarness,
  createFinancialSnapshotCapability,
  type GekkoEvent,
} from "@gekko/core";

import { deviceFinancialSnapshotSource } from "./src/finance/device-snapshot.ts";
import { AppleFoundationModelAdapter } from "./src/model/apple-foundation-model.ts";

const INK = "#F4F2EA";
const MUTED = "#8B908C";
const GREEN = "#85F5A0";
const PANEL = "#141716";
const BORDER = "#262B28";

const SUGGESTIONS = [
  "What needs my attention?",
  "Stress test my finances",
  "Where is my biggest risk?",
];

const SYSTEM_PROMPT = `${DEFAULT_SYSTEM_PROMPT}
You are the user's financial chief of staff, not a trading bot.
Be direct, numerate, skeptical, and concise.
Use financial_snapshot before making any claim about the user's current balances, net worth, cash flow, investments, or debt.
If accounts are not connected, say so plainly and distinguish general analysis from personal analysis.
Do not expose model names, token counts, chains, wallets, swaps, or inference plumbing unless the user explicitly asks.`;

export default function App() {
  const model = useMemo(() => new AppleFoundationModelAdapter(), []);
  const availability = useMemo(() => model.availability(), [model]);
  const harness = useMemo(
    () =>
      new GekkoHarness({
        model,
        systemPrompt: SYSTEM_PROMPT,
        capabilities: [createFinancialSnapshotCapability(deviceFinancialSnapshotSource)],
      }),
    [model],
  );

  const historyRef = useRef<readonly GekkoEvent[]>([]);
  const [events, setEvents] = useState<readonly GekkoEvent[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async (text = input) => {
    const prompt = text.trim();
    if (!prompt || busy || !availability.available) return;

    setInput("");
    setBusy(true);
    setEvents([...historyRef.current, { kind: "user", content: prompt }]);

    try {
      const result = await harness.run({ prompt, history: historyRef.current });
      historyRef.current = result.events;
      setEvents(result.events);
    } catch {
      const failedEvents: GekkoEvent[] = [
        ...historyRef.current,
        { kind: "user", content: prompt },
        {
          kind: "assistant",
          content: "I couldn't reach on-device intelligence. Nothing was sent to the cloud.",
          toolCalls: [],
        },
      ];
      historyRef.current = failedEvents;
      setEvents(failedEvents);
    } finally {
      setBusy(false);
    }
  };

  const messages = events.filter(
    (event): event is Extract<GekkoEvent, { kind: "user" | "assistant" }> =>
      event.kind === "user" || (event.kind === "assistant" && Boolean(event.content)),
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.container}
      >
        <View style={styles.header}>
          <Text style={styles.wordmark}>Gekko</Text>
          <View style={styles.privacyPill}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: availability.available ? GREEN : "#E7B86B" },
              ]}
            />
            <Text style={styles.privacyText}>
              {availability.available ? "Private · On device" : "Local model unavailable"}
            </Text>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.conversation}
          keyboardShouldPersistTaps="handled"
        >
          {messages.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.eyebrow}>{greeting()}</Text>
              <Text style={styles.hero}>What should we figure out?</Text>
              <Text style={styles.subhead}>
                Your finances, decisions, research and risk — one conversation.
              </Text>

              {!availability.available ? (
                <View style={styles.notice}>
                  <Text style={styles.noticeTitle}>On-device intelligence isn't ready here.</Text>
                  <Text style={styles.noticeBody}>
                    Use a compatible Apple Intelligence device and a development build. Gekko will not silently fall back to the cloud.
                  </Text>
                </View>
              ) : null}

              <View style={styles.suggestions}>
                {SUGGESTIONS.map((suggestion) => (
                  <Pressable
                    disabled={!availability.available}
                    key={suggestion}
                    onPress={() => void send(suggestion)}
                    style={({ pressed }) => [
                      styles.suggestion,
                      pressed && styles.suggestionPressed,
                      !availability.available && styles.suggestionDisabled,
                    ]}
                  >
                    <Text style={styles.suggestionText}>{suggestion}</Text>
                    <Text style={styles.arrow}>↗</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : (
            <View style={styles.messageList}>
              {messages.map((message, index) => (
                <View
                  key={`${message.kind}-${index}`}
                  style={message.kind === "user" ? styles.userMessage : styles.gekkoMessage}
                >
                  {message.kind === "assistant" ? (
                    <Text style={styles.messageLabel}>GEKKO</Text>
                  ) : null}
                  <Text
                    style={message.kind === "user" ? styles.userMessageText : styles.gekkoMessageText}
                  >
                    {message.content}
                  </Text>
                </View>
              ))}
              {busy ? (
                <View style={styles.thinking}>
                  <ActivityIndicator color={GREEN} size="small" />
                  <Text style={styles.thinkingText}>Thinking locally</Text>
                </View>
              ) : null}
            </View>
          )}
        </ScrollView>

        <View style={styles.composerWrap}>
          <View style={styles.composer}>
            <TextInput
              editable={availability.available && !busy}
              multiline
              onChangeText={setInput}
              onSubmitEditing={() => void send()}
              placeholder={availability.available ? "Ask Gekko anything" : "On-device model required"}
              placeholderTextColor="#6E746F"
              returnKeyType="send"
              style={styles.input}
              value={input}
            />
            <Pressable
              disabled={!input.trim() || busy || !availability.available}
              onPress={() => void send()}
              style={({ pressed }) => [
                styles.sendButton,
                (!input.trim() || busy || !availability.available) && styles.sendButtonDisabled,
                pressed && styles.sendButtonPressed,
              ]}
            >
              <Text style={styles.sendGlyph}>↑</Text>
            </Pressable>
          </View>
          <Text style={styles.footer}>Your financial context stays on this device by default.</Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "GOOD MORNING";
  if (hour < 18) return "GOOD AFTERNOON";
  return "GOOD EVENING";
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#090B0A" },
  container: { flex: 1, backgroundColor: "#090B0A" },
  header: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 12,
  },
  wordmark: { color: INK, fontSize: 24, fontWeight: "700", letterSpacing: -0.8 },
  privacyPill: {
    alignItems: "center",
    borderColor: BORDER,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  statusDot: { borderRadius: 99, height: 7, width: 7 },
  privacyText: { color: "#B9BDBA", fontSize: 11, fontWeight: "600" },
  conversation: { flexGrow: 1, paddingHorizontal: 22, paddingBottom: 28 },
  emptyState: { flex: 1, justifyContent: "center", paddingTop: 62 },
  eyebrow: { color: GREEN, fontSize: 11, fontWeight: "700", letterSpacing: 1.8 },
  hero: {
    color: INK,
    fontSize: 42,
    fontWeight: "600",
    letterSpacing: -1.7,
    lineHeight: 46,
    marginTop: 12,
    maxWidth: 330,
  },
  subhead: { color: MUTED, fontSize: 16, lineHeight: 23, marginTop: 15, maxWidth: 335 },
  notice: {
    backgroundColor: "#17140F",
    borderColor: "#3B3020",
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 24,
    padding: 16,
  },
  noticeTitle: { color: "#E9D1A3", fontSize: 14, fontWeight: "700" },
  noticeBody: { color: "#A79B86", fontSize: 13, lineHeight: 19, marginTop: 6 },
  suggestions: { gap: 9, marginTop: 32 },
  suggestion: {
    alignItems: "center",
    backgroundColor: PANEL,
    borderColor: BORDER,
    borderRadius: 15,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  suggestionPressed: { backgroundColor: "#1B1F1D" },
  suggestionDisabled: { opacity: 0.45 },
  suggestionText: { color: "#D9DDD9", fontSize: 14, fontWeight: "500" },
  arrow: { color: GREEN, fontSize: 17 },
  messageList: { gap: 24, paddingTop: 28 },
  userMessage: {
    alignSelf: "flex-end",
    backgroundColor: "#1B1F1D",
    borderRadius: 18,
    maxWidth: "86%",
    paddingHorizontal: 15,
    paddingVertical: 12,
  },
  userMessageText: { color: "#E8EAE7", fontSize: 15, lineHeight: 21 },
  gekkoMessage: { alignSelf: "stretch", maxWidth: "94%" },
  messageLabel: { color: GREEN, fontSize: 10, fontWeight: "800", letterSpacing: 1.5, marginBottom: 7 },
  gekkoMessageText: { color: INK, fontSize: 17, lineHeight: 25 },
  thinking: { alignItems: "center", flexDirection: "row", gap: 9, paddingVertical: 4 },
  thinkingText: { color: MUTED, fontSize: 12, fontWeight: "600" },
  composerWrap: { paddingHorizontal: 16, paddingBottom: Platform.OS === "ios" ? 5 : 12 },
  composer: {
    alignItems: "flex-end",
    backgroundColor: PANEL,
    borderColor: BORDER,
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: "row",
    minHeight: 56,
    paddingBottom: 7,
    paddingLeft: 16,
    paddingRight: 7,
    paddingTop: 7,
  },
  input: { color: INK, flex: 1, fontSize: 15, lineHeight: 21, maxHeight: 120, minHeight: 40, paddingTop: 10 },
  sendButton: {
    alignItems: "center",
    backgroundColor: GREEN,
    borderRadius: 18,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  sendButtonDisabled: { backgroundColor: "#343A36" },
  sendButtonPressed: { opacity: 0.8 },
  sendGlyph: { color: "#071009", fontSize: 21, fontWeight: "800", marginTop: -2 },
  footer: { color: "#5F6561", fontSize: 10, marginTop: 8, textAlign: "center" },
});

