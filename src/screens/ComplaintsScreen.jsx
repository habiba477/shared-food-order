import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AppButton from '../components/AppButton';
import FormMessage from '../components/FormMessage';
import ScreenContainer from '../components/ScreenContainer';
import ScreenHeader from '../components/ScreenHeader';
import TextField from '../components/TextField';
import { colors, radius, spacing, typography } from '../theme/theme';
import useComplaintViewModel from '../viewmodels/useComplaintViewModel';

export default function ComplaintsScreen({ user, onBack }) {
  const { state, actions } = useComplaintViewModel({ user });
  return (
    <ScreenContainer className="flex-1 bg-akeela-background">
      <ScreenHeader title="Complaints and feedback" onBack={onBack} />
      <ScrollView className="flex-1" contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text className="text-sm text-akeela-muted">Tell us what happened. We will send your complaint directly to the Akeela support team.</Text>
        <View style={styles.card}>
          <TextField label="Subject" value={state.subject} onChangeText={actions.setSubject} error={state.errors.subject} placeholder="What is the issue about?" maxLength={80} />
          <TextField label="Complaint details" value={state.message} onChangeText={actions.setMessage} error={state.errors.message} placeholder="Describe the issue and include any useful details." multiline numberOfLines={6} textAlignVertical="top" maxLength={2000} />
          <TouchableOpacity style={styles.attachButton} onPress={actions.chooseImage} disabled={state.isPickingImage}>
            <Text style={styles.attachText}>{state.isPickingImage ? 'Opening photos…' : state.imageAttachments.length ? 'Add more photos' : 'Attach photos from your gallery'}</Text>
          </TouchableOpacity>
          <Text style={styles.fileHint}>JPG, PNG or WEBP · Up to 5 images · 5 MB each</Text>
          {state.imageAttachments.length > 0 ? (
            <View style={styles.photoList}>
              {state.imageAttachments.map((image) => (
                <View key={image.uri} style={styles.photoRow}>
                  <Image source={{ uri: image.uri }} style={styles.photo} />
                  <View style={styles.fileInfo}>
                    <Text style={styles.fileName} numberOfLines={2}>{image.fileName}</Text>
                    <TouchableOpacity onPress={() => actions.removeImage(image.uri)}><Text style={styles.remove}>Remove image</Text></TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          <FormMessage message={state.formError} />
          <FormMessage message={state.successMessage} />
          <Text style={styles.counter}>{state.message.length}/2000 characters</Text>
        </View>
        <AppButton title={state.isSubmitting ? 'Sending...' : 'Send complaint'} onPress={actions.send} disabled={state.isSubmitting} />
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, gap: spacing.md },
  attachButton: { borderWidth: 1, borderColor: colors.primary, borderRadius: radius.md, padding: spacing.md, alignItems: 'center' },
  attachText: { ...typography.label, color: colors.primary },
  fileHint: { ...typography.label, color: colors.textMuted, marginTop: -spacing.sm },
  photoList: { gap: spacing.sm },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  photo: { width: 76, height: 76, borderRadius: radius.sm },
  fileInfo: { flex: 1, gap: spacing.xs },
  fileName: { ...typography.label, color: colors.text },
  remove: { ...typography.label, color: colors.danger },
  counter: { ...typography.label, color: colors.textMuted, textAlign: 'right' },
});
