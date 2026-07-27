import { Stack } from 'expo-router';
import { Text } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { AppCard } from '@/components/AppCard';
import { Screen } from '@/components/Screen';

/**
 * User guides / help. Short topic cards covering the core app flows; expand
 * or link out to hosted docs later if the list grows past a quick reference.
 */
const TOPICS: { title: string; body: string }[] = [
  {
    title: 'Connecting to your tank',
    body: 'Find the IP address on the controller’s display, then enter it with your pairing token on the Connect screen.',
  },
  {
    title: 'Reading the dashboard',
    body: 'The dashboard shows live water temperature, each channel’s ON/OFF state, and any active alerts, updating in real time.',
  },
  {
    title: 'Setting schedules',
    body: 'Open Schedules from the tab bar and tap a channel to edit it. Each channel supports multiple on/off time windows, and a window can be inverted to define an OFF period instead of an ON one.',
  },
];

export default function HelpScreen() {
  return (
    <Screen>
      <Stack.Screen options={{ headerShown: true, title: 'User guides' }} />
      <Text style={styles.intro}>Quick help for getting the most out of f-tank.</Text>
      {TOPICS.map((t) => (
        <AppCard key={t.title} title={t.title}>
          <Text style={styles.body}>{t.body}</Text>
        </AppCard>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create((theme) => ({
  intro: {
    fontSize: theme.fontSize.md,
    color: theme.colors.textMuted,
  },
  body: {
    fontSize: theme.fontSize.md,
    color: theme.colors.text,
    lineHeight: 22,
  },
}));
