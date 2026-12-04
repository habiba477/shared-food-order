import { ScrollView, StyleSheet, Text, View } from 'react-native';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';
import EmptyState from '../components/EmptyState';
import { colors, radius, spacing, typography } from '../theme/theme';
import useNotificationsViewModel from '../viewmodels/useNotificationsViewModel';

export default function NotificationsScreen({ onBack, orders = [], groups = [] }) {
  const { state } = useNotificationsViewModel({ orders, groups });
  return (
    <ScreenContainer className="flex-1">
      <ScreenHeader title="Activity" onBack={onBack} />
      <ScrollView className="flex-1" contentContainerStyle={styles.content}>
        <Text style={styles.subtitle}>Recent order and group activity from your account.</Text>
        {!state.hasItems ? (
          <EmptyState title="No activity yet" message="Order and group updates will appear here when they are saved to your account." />
        ) : state.items.map((item) => (
          <View key={item.id} style={styles.card}>
            <View style={styles.type}><Text style={styles.typeText}>{item.type === 'order' ? 'ORDER' : 'GROUP'}</Text></View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.message}>{item.message}</Text>
            <Text style={styles.date}>{new Date(item.createdAt).toLocaleString()}</Text>
          </View>
        ))}
        <Text style={styles.note}>These are in-app activity records. The coursework labs do not implement remote push notifications, so no push delivery is claimed.</Text>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  subtitle: { ...typography.body, color: colors.textMuted },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md },
  type: { alignSelf: 'flex-start', backgroundColor: colors.primaryTint, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 4, marginBottom: spacing.sm },
  typeText: { ...typography.label, fontSize: 10, color: colors.primary },
  title: { ...typography.heading, color: colors.text },
  message: { ...typography.body, color: colors.textMuted, marginTop: spacing.xs },
  date: { ...typography.label, color: colors.textMuted, marginTop: spacing.sm },
  note: { ...typography.label, color: colors.textMuted, lineHeight: 18 },
});
