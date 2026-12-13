/**
 * Worth — Worth AI Chat Screen (app/ai.tsx)
 *
 * Phase B. The flagship feature: a chat with an AI that knows the user's
 * actual financial situation and speaks their language (Arabic or English).
 *
 * Everything smart happens server-side in the askAI Cloud Function — this
 * screen just handles the conversation UI and sends messages.
 *
 * Chat history is in-memory only (resets when the screen closes), which is
 * what SPEC.md calls for in the MVP.
 */

import { useRouter } from 'expo-router';
import { ArrowLeft, Send, Sparkles } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeColors } from '../constants/colors';
import { fontSize, fontWeight, radius, spacing } from '../constants/theme';
import { useTheme } from '../contexts/ThemeContext';
import {
  askWorthAI,
  ChatMessage,
  DailyLimitError,
  STARTER_PROMPTS,
} from '../services/aiService';

export default function WorthAI() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<{ used: number; limit: number } | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  async function send(text: string) {
    const question = text.trim();
    if (!question || thinking) return;

    setError(null);
    setInput('');

    // Show the user's message immediately (optimistic UI).
    const nextHistory: ChatMessage[] = [...messages, { role: 'user', content: question }];
    setMessages(nextHistory);
    setThinking(true);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);

    try {
      // Send the history BEFORE this question — the function appends it.
      const res = await askWorthAI(question, messages);
      setMessages([...nextHistory, { role: 'assistant', content: res.text }]);
      setUsage({ used: res.used, limit: res.limit });
    } catch (e: any) {
      setError(
        e instanceof DailyLimitError
          ? e.message
          : e?.message ?? 'Something went wrong.',
      );
    } finally {
      setThinking(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    }
  }

  const isEmpty = messages.length === 0;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={0}
    >
      {/* ── Header ── */}
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>
        <View style={styles.headerTitle}>
          <Sparkles size={18} color={colors.gold} />
          <Text style={styles.headerText}>Worth AI</Text>
        </View>
        {usage ? (
          <Text style={styles.usage}>{usage.limit - usage.used} left</Text>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      {/* ── Messages ── */}
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.messages}
        keyboardShouldPersistTaps="handled"
      >
        {isEmpty && (
          <View style={styles.welcome}>
            <View style={styles.welcomeBadge}>
              <Sparkles size={26} color={colors.gold} />
            </View>
            <Text style={styles.welcomeTitle}>Ask me about your money</Text>
            <Text style={styles.welcomeBody}>
              I can see your assets and net worth. Ask in English or Arabic.
            </Text>

            <View style={styles.chips}>
              {STARTER_PROMPTS.map((p) => (
                <Pressable key={p} style={styles.chip} onPress={() => send(p)}>
                  <Text style={styles.chipText}>{p}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {messages.map((m, i) => (
          <View
            key={i}
            style={[styles.bubble, m.role === 'user' ? styles.userBubble : styles.aiBubble]}
          >
            <Text style={m.role === 'user' ? styles.userText : styles.aiText}>
              {m.content}
            </Text>
          </View>
        ))}

        {thinking && (
          <View style={[styles.bubble, styles.aiBubble, styles.thinking]}>
            <ActivityIndicator size="small" color={colors.gold} />
            <Text style={styles.thinkingText}>Worth AI is thinking…</Text>
          </View>
        )}

        {error && <Text style={styles.error}>{error}</Text>}
      </ScrollView>

      {/* ── Input bar ── */}
      <View style={[styles.inputBar, { paddingBottom: insets.bottom + spacing.sm }]}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder="Ask anything about your money…"
          placeholderTextColor={colors.textDim}
          multiline
          onSubmitEditing={() => send(input)}
        />
        <Pressable
          style={[styles.sendBtn, (!input.trim() || thinking) && styles.sendBtnDisabled]}
          onPress={() => send(input)}
          disabled={!input.trim() || thinking}
        >
          <Send size={18} color={colors.bg} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: c.divider,
    },
    iconBtn: {
      width: 40, height: 40, borderRadius: radius.full,
      backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center',
    },
    headerTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    headerText: { color: c.text, fontSize: fontSize.subtitle, fontWeight: fontWeight.bold },
    usage: { color: c.textMuted, fontSize: fontSize.eyebrow, width: 40, textAlign: 'right' },

    messages: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },

    // Empty state
    welcome: { alignItems: 'center', paddingTop: spacing.xl, gap: spacing.sm },
    welcomeBadge: {
      width: 64, height: 64, borderRadius: radius.full,
      backgroundColor: c.goldGlow, alignItems: 'center', justifyContent: 'center',
      marginBottom: spacing.sm,
    },
    welcomeTitle: { color: c.text, fontSize: fontSize.title, fontWeight: fontWeight.bold },
    welcomeBody: {
      color: c.textMuted, fontSize: fontSize.caption,
      textAlign: 'center', marginBottom: spacing.lg,
    },
    chips: { gap: spacing.sm, width: '100%' },
    chip: {
      backgroundColor: c.surface, borderWidth: 1, borderColor: c.divider,
      borderRadius: radius.full, paddingVertical: spacing.md, paddingHorizontal: spacing.md,
    },
    chipText: { color: c.gold, fontSize: fontSize.caption, textAlign: 'center' },

    // Bubbles
    bubble: {
      maxWidth: '85%', paddingVertical: spacing.md, paddingHorizontal: spacing.md,
      borderRadius: radius.lg,
    },
    userBubble: { alignSelf: 'flex-end', backgroundColor: c.gold, borderTopRightRadius: 4 },
    aiBubble: {
      alignSelf: 'flex-start', backgroundColor: c.surface,
      borderTopLeftRadius: 4, borderWidth: 1, borderColor: c.divider,
    },
    userText: { color: c.bg, fontSize: fontSize.body, fontWeight: fontWeight.medium },
    aiText: { color: c.text, fontSize: fontSize.body, lineHeight: 22 },

    thinking: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    thinkingText: { color: c.textMuted, fontSize: fontSize.caption },

    error: {
      color: c.loss, fontSize: fontSize.caption,
      textAlign: 'center', paddingHorizontal: spacing.lg,
    },

    // Input
    inputBar: {
      flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm,
      paddingHorizontal: spacing.lg, paddingTop: spacing.sm,
      borderTopWidth: 1, borderTopColor: c.divider,
    },
    input: {
      flex: 1, backgroundColor: c.surface, borderRadius: radius.xl,
      paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.md,
      color: c.text, fontSize: fontSize.body, maxHeight: 120,
      borderWidth: 1, borderColor: c.divider,
    },
    sendBtn: {
      width: 44, height: 44, borderRadius: radius.full, backgroundColor: c.gold,
      alignItems: 'center', justifyContent: 'center',
    },
    sendBtnDisabled: { opacity: 0.4 },
  });
}
