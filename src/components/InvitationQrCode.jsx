import { StyleSheet, View } from 'react-native';
import { radius, spacing } from '../theme/theme';

// A QR code must be dark on light with a clear border (the "quiet zone"), so
// these colors are fixed and do not follow the app theme.
const DARK = '#000000';
const LIGHT = '#FFFFFF';
const QUIET_ZONE_MODULES = 4;
const TARGET_SIZE = 200;

// Presentation only: `qr` is { size, rows } from the ViewModel, where each row is
// a list of { dark, length } runs.
export default function InvitationQrCode({ qr, label }) {
  if (!qr?.rows?.length) return null;

  // Whole pixels per module keep the edges sharp, which helps scanners.
  const moduleSize = Math.max(1, Math.floor(TARGET_SIZE / (qr.size + QUIET_ZONE_MODULES * 2)));
  const quiet = moduleSize * QUIET_ZONE_MODULES;

  return (
    <View
      style={styles.wrapper}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`QR code for invitation code ${label}`}
    >
      <View style={[styles.code, { padding: quiet }]}>
        {qr.rows.map((runs, rowIndex) => (
          <View key={rowIndex} style={styles.row}>
            {runs.map((run, runIndex) => (
              <View
                key={runIndex}
                style={{
                  width: run.length * moduleSize,
                  height: moduleSize,
                  backgroundColor: run.dark ? DARK : LIGHT,
                }}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    marginVertical: spacing.sm,
  },
  code: {
    backgroundColor: LIGHT,
    borderRadius: radius.sm,
  },
  row: {
    flexDirection: 'row',
  },
});
